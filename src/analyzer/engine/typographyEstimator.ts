/**
 * Typography estimation from pixels alone. There is no OCR here: the engine
 * finds "ink" (pixels far from the background), drops wide runs that are fills
 * rather than glyphs, projects the remaining ink onto rows to find text lines,
 * and clusters line heights into type levels. Font family cannot be read from
 * a screenshot; the appearance estimate is a weak stroke-shape heuristic and
 * says so.
 */
import type { PaletteAnalysis, RasterImage, TextLine, TypeLevel, TypeLevelLabel, TypographyAnalysis, WeightEstimate } from '../types/analyzer.types'
import { combineConfidence, ramp } from '../utils/confidenceCalculator'
import { binIndexOf, hexToOklab, makeBinClassifier } from './colorCluster'

/** OKLab distance from every background/surface colour above which a pixel is ink */
export const INK_DISTANCE = 0.25
/**
 * A mixed-case Latin line's ink box spans ≈ 0.75 em when it has no descenders
 * and ≈ 0.95 em when it has (Inter, Roboto, SF, Helvetica all land there).
 * 0.9 em is the compromise, so fontSizePx = inkHeight / 0.9. Expect ±15%.
 */
export const INK_BOX_EM = 0.9
/** Line heights within this fraction of a level's mean join the level */
export const LEVEL_TOLERANCE = 0.12
/** Lines with more ink than this are inverted (light text on a dark fill) and are excluded from stroke analysis */
export const INVERTED_DENSITY = 0.45

export const fontSizeFromHeight = (heightPx: number) => Math.max(1, Math.round(heightPx / INK_BOX_EM))

interface RasterLine { y0: number; y1: number; x0: number; x1: number; ink: number }

const median = (values: number[]) => {
  if (!values.length) return 0
  const s = values.slice().sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function emptyTypography(reason: string, scale: number): TypographyAnalysis {
  return {
    lines: [],
    levels: [],
    bodySizePx: null,
    appearance: { family: 'unknown', confidence: 0, reason: 'No text lines were found, so stroke shapes could not be examined' },
    confidence: combineConfidence([{ score: 0, reason }, { score: scale < 0.5 ? ramp(scale, 0.2, 0.5) : 1, reason: `Analysis scale ${scale.toFixed(2)}` }]),
  }
}

/**
 * Estimate text lines and type levels. Heuristics and their limits:
 * - ink = pixels > 0.25 OKLab from every background/surface colour; text
 *   drawn in a low-contrast colour, or on a coloured button, is missed;
 * - horizontal ink runs wider than 3% of the width, and vertical runs taller
 *   than max(48px, 8% of height), are fills or borders and are removed;
 * - rows with ink ≥ 0.4% of the width are text rows; consecutive rows (1-row
 *   gaps allowed) form a line; lines < 4 raster px or > 15% of the height are
 *   dropped, as are lines narrower than they are tall;
 * - icons, logos and thin rules that survive the filters are counted as text.
 */
export function estimateTypography(raster: RasterImage, palette: PaletteAnalysis, scale: number): TypographyAnalysis {
  const { width: W, height: H, data } = raster
  if (!palette.background || W < 2 || H < 2) return emptyTypography('No background colour to measure ink against', scale)

  const refHexes = new Set<string>([palette.background])
  if (palette.surface) refHexes.add(palette.surface)
  for (const c of palette.colors) if (c.groups.includes('background') || c.groups.includes('surface')) refHexes.add(c.hex)
  const classify = makeBinClassifier([...refHexes].map(hexToOklab), INK_DISTANCE)

  const ink = new Uint8Array(W * H)
  for (let p = 0, o = 0; p < W * H; p++, o += 4) {
    if (data[o + 3] < 128) continue
    if (classify(binIndexOf(data[o], data[o + 1], data[o + 2])) === -1) ink[p] = 1
  }

  // Remove wide horizontal runs (fills, bars, rules)
  const maxRun = Math.max(3, Math.round(W * 0.03))
  for (let y = 0; y < H; y++) {
    const row = y * W
    let x = 0
    while (x < W) {
      if (!ink[row + x]) { x++; continue }
      let end = x
      while (end < W && ink[row + end]) end++
      if (end - x > maxRun) ink.fill(0, row + x, row + end)
      x = end
    }
  }
  // Remove tall vertical runs (card and input borders, dividers)
  const maxVRun = Math.max(48, Math.round(H * 0.08))
  for (let x = 0; x < W; x++) {
    let y = 0
    while (y < H) {
      if (!ink[y * W + x]) { y++; continue }
      let end = y
      while (end < H && ink[end * W + x]) end++
      if (end - y > maxVRun) for (let k = y; k < end; k++) ink[k * W + x] = 0
      y = end
    }
  }

  const rowInk = new Uint32Array(H)
  for (let y = 0; y < H; y++) { let n = 0; const row = y * W; for (let x = 0; x < W; x++) n += ink[row + x]; rowInk[y] = n }
  const rowThreshold = Math.max(1, Math.round(W * 0.004))

  const rasterLines: RasterLine[] = []
  let cur: { y0: number; y1: number } | null = null
  let gap = 0
  const close = () => {
    if (!cur) return
    const band = cur
    cur = null
    gap = 0
    const bandH = band.y1 - band.y0 + 1
    if (bandH < 4 || bandH > H * 0.15) return
    // Column profile of the band; split where empty columns run ≥ 1.5× the band height
    const col = new Uint16Array(W)
    for (let y = band.y0; y <= band.y1; y++) { const row = y * W; for (let x = 0; x < W; x++) col[x] += ink[row + x] }
    const splitGap = Math.max(8, Math.round(bandH * 1.5))
    let x = 0
    while (x < W) {
      if (!col[x]) { x++; continue }
      let end = x, lastInk = x
      while (end < W && (col[end] || end - lastInk < splitGap)) { if (col[end]) lastInk = end; end++ }
      pushSegment(band.y0, band.y1, x, lastInk)
      x = end
    }
  }
  const pushSegment = (by0: number, by1: number, x0: number, x1: number) => {
    let y0 = by1 + 1, y1 = by0 - 1, count = 0
    for (let y = by0; y <= by1; y++) {
      const row = y * W
      for (let x = x0; x <= x1; x++) if (ink[row + x]) { count++; if (y < y0) y0 = y; if (y > y1) y1 = y }
    }
    const height = y1 - y0 + 1, width = x1 - x0 + 1
    if (count && height >= 4 && height <= H * 0.15 && width >= height) rasterLines.push({ y0, y1, x0, x1, ink: count })
  }
  for (let y = 0; y < H; y++) {
    const isText = rowInk[y] >= rowThreshold
    if (isText) {
      if (cur) cur.y1 = y
      else cur = { y0: y, y1: y }
      gap = 0
    } else if (cur) {
      if (gap === 0 && y + 1 < H && rowInk[y + 1] >= rowThreshold) gap = 1
      else close()
    }
  }
  close()
  rasterLines.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)

  const lines: TextLine[] = rasterLines.map((l) => {
    const w = l.x1 - l.x0 + 1, h = l.y1 - l.y0 + 1
    return {
      x: Math.round(l.x0 / scale),
      y: Math.round(l.y0 / scale),
      width: Math.round(w / scale),
      height: Math.round(h / scale),
      inkDensity: Math.round((l.ink / (w * h)) * 1000) / 1000,
    }
  })
  if (!lines.length) return emptyTypography('No text-like rows survived the filters', scale)

  const { levels, bodySizePx } = buildLevels(lines)
  const body = levels.find((l) => l.label === 'body')
  const appearance = estimateAppearance(rasterLines, ink, W)
  const confidence = combineConfidence([
    { score: ramp(lines.length, 3, 40), reason: `${lines.length} text line${lines.length === 1 ? '' : 's'} found` },
    { score: body ? ramp(body.count / lines.length, 0.3, 0.7) : 0, reason: body ? `Body level holds ${Math.round((body.count / lines.length) * 100)}% of the lines` : 'No body level' },
    { score: scale < 0.5 ? ramp(scale, 0.2, 0.5) : 1, reason: scale < 0.5 ? `Analysis scale ${scale.toFixed(2)}: small text is unreliable below half size` : 'Analysis scale is at least half size' },
  ])
  return { lines, levels, bodySizePx, appearance, confidence }
}

/**
 * Cluster line heights (greedy 1-D, ±12%) into levels. The level with the
 * most lines is body; larger levels become h3 → h2 → h1 → display, pushed up
 * by their size ratio to body (≥ 1.45 h2, ≥ 2 h1, ≥ 2.8 display) and merged
 * into display beyond four; every smaller level merges into one caption level.
 * Weight comes from ink density relative to body (> 1.35× bold, > 1.12×
 * medium, < 0.8× light). Line height is the median pitch of consecutive,
 * horizontally overlapping lines of a level within 2.2× the font size.
 */
export function buildLevels(lines: TextLine[]): { levels: TypeLevel[]; bodySizePx: number | null } {
  if (!lines.length) return { levels: [], bodySizePx: null }
  const sorted = lines.slice().sort((a, b) => b.height - a.height || a.y - b.y || a.x - b.x)
  const clusters: Array<{ lines: TextLine[]; mean: number }> = []
  for (const line of sorted) {
    const c = clusters.find((k) => Math.abs(line.height - k.mean) <= LEVEL_TOLERANCE * k.mean)
    if (c) { c.lines.push(line); c.mean = c.lines.reduce((n, l) => n + l.height, 0) / c.lines.length } else clusters.push({ lines: [line], mean: line.height })
  }
  const body = clusters.reduce((best, c) => (c.lines.length > best.lines.length || (c.lines.length === best.lines.length && c.mean < best.mean) ? c : best))
  const bodyDensity = median(uprightDensities(body.lines)) || 1

  const HEADINGS: TypeLevelLabel[] = ['h3', 'h2', 'h1', 'display']
  const groups: Array<{ label: TypeLevelLabel; lines: TextLine[] }> = [{ label: 'body', lines: body.lines }]
  const above = clusters.filter((c) => c.mean > body.mean).sort((a, b) => a.mean - b.mean)
  let prev = -1
  for (const c of above) {
    const r = c.mean / body.mean
    const byRatio = r >= 2.8 ? 3 : r >= 2 ? 2 : r >= 1.45 ? 1 : 0
    const idx = Math.max(prev + 1, byRatio)
    if (idx > 3) groups[groups.length - 1].lines.push(...c.lines)
    else { groups.push({ label: HEADINGS[idx], lines: c.lines }); prev = idx }
  }
  const below = clusters.filter((c) => c.mean < body.mean).flatMap((c) => c.lines)
  if (below.length) groups.push({ label: 'caption', lines: below })

  const levels: TypeLevel[] = groups.map((g) => {
    const samples = g.lines.slice().sort((a, b) => a.y - b.y || a.x - b.x)
    const meanH = samples.reduce((n, l) => n + l.height, 0) / samples.length
    const fontSizePx = fontSizeFromHeight(meanH)
    const densities = uprightDensities(samples)
    const rel = densities.length ? median(densities) / bodyDensity : 1
    const weight: WeightEstimate = g.label === 'body' ? 'regular' : rel > 1.35 ? 'bold' : rel > 1.12 ? 'medium' : rel < 0.8 ? 'light' : 'regular'
    return {
      id: `type-${g.label}`,
      label: g.label,
      fontSizePx,
      lineHeight: lineHeightOf(samples, fontSizePx),
      weight,
      count: samples.length,
      samples,
      confidence: Math.round((0.3 + 0.5 * ramp(samples.length, 1, 5) + (g.label === 'body' ? 0.2 : 0.1)) * 100) / 100,
    }
  })
  levels.sort((a, b) => b.fontSizePx - a.fontSizePx)
  return { levels, bodySizePx: fontSizeFromHeight(body.mean) }
}

/** Ink above 45% of the box means light text on a dark fill was read inverted; such lines carry no weight evidence */
const uprightDensities = (lines: TextLine[]) => lines.filter((l) => l.inkDensity <= INVERTED_DENSITY).map((l) => l.inkDensity)

function lineHeightOf(sorted: TextLine[], fontSizePx: number): number | null {
  const pitches: number[] = []
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i], b = sorted[i + 1]
    const dy = b.y - a.y
    const overlap = a.x < b.x + b.width && b.x < a.x + a.width
    if (dy > 0 && dy <= 2.2 * fontSizePx && overlap) pitches.push(dy)
  }
  return pitches.length ? Math.round((median(pitches) / fontSizePx) * 100) / 100 : null
}

/**
 * Stroke-shape heuristic. Per line (inverted lines excluded) the coefficient
 * of variation of horizontal ink-run lengths is taken; serif faces mix
 * hairlines with stems, so the median CV is high (> 0.9) and many runs are
 * 1 px. Monospace faces have uniform strokes (CV < 0.4) and a fixed advance,
 * so the column profile repeats at a lag near the line height
 * (autocorrelation > 0.7). Everything else is called sans-serif. Plain sans
 * text already varies between 2 px stems and 6 px bowls, so the serif rule is
 * deliberately conservative. A screenshot cannot reveal the actual font.
 */
function estimateAppearance(lines: RasterLine[], ink: Uint8Array, W: number): TypographyAnalysis['appearance'] {
  const limit = ' A screenshot cannot reveal the font family; use this only as a hint.'
  if (!lines.length) return { family: 'unknown', confidence: 0, reason: 'No text lines to examine.' + limit }
  const cvs: number[] = []
  const peaks: number[] = []
  let runTotal = 0, hairlines = 0
  const upright = lines.filter((l) => l.ink / ((l.x1 - l.x0 + 1) * (l.y1 - l.y0 + 1)) <= INVERTED_DENSITY)
  const sample = upright.sort((a, b) => b.ink - a.ink).slice(0, 12)
  for (const l of sample) {
    const h = l.y1 - l.y0 + 1, w = l.x1 - l.x0 + 1
    const profile = new Float64Array(w)
    const runs: number[] = []
    for (let y = l.y0; y <= l.y1; y++) {
      const row = y * W
      let x = l.x0
      while (x <= l.x1) {
        if (!ink[row + x]) { x++; continue }
        let end = x
        while (end <= l.x1 && ink[row + end]) { profile[end - l.x0]++; end++ }
        runs.push(end - x)
        x = end
      }
    }
    if (runs.length < 6) continue
    const mean = runs.reduce((n, v) => n + v, 0) / runs.length
    const variance = runs.reduce((n, v) => n + (v - mean) ** 2, 0) / runs.length
    cvs.push(mean ? Math.sqrt(variance) / mean : 0)
    runTotal += runs.length
    hairlines += runs.filter((r) => r === 1).length
    let energy = 0
    for (let i = 0; i < w; i++) energy += profile[i] * profile[i]
    if (!energy) continue
    let peak = 0
    const lo = Math.max(2, Math.round(h * 0.4)), hi = Math.min(w - 1, Math.round(h * 1.3))
    for (let lag = lo; lag <= hi; lag++) {
      let acc = 0
      for (let i = 0; i + lag < w; i++) acc += profile[i] * profile[i + lag]
      if (acc / energy > peak) peak = acc / energy
    }
    peaks.push(peak)
  }
  if (cvs.length < 1) return { family: 'unknown', confidence: 0.1, reason: 'Too few strokes to judge.' + limit }
  const cv = median(cvs)
  const peak = median(peaks)
  const hairShare = runTotal ? hairlines / runTotal : 0
  if (cv > 0.9 && hairShare >= 0.25) return { family: 'serif', confidence: 0.35, reason: `Stroke widths vary widely (median CV ${cv.toFixed(2)}) and ${Math.round(hairShare * 100)}% of runs are 1 px hairlines.` + limit }
  if (cv < 0.4 && peak > 0.7) return { family: 'monospace', confidence: 0.4, reason: `Uniform strokes (median CV ${cv.toFixed(2)}) and a regular character pitch (autocorrelation ${peak.toFixed(2)}).` + limit }
  return { family: 'sans-serif', confidence: 0.5, reason: `Mixed stems and bowls (median CV ${cv.toFixed(2)}) without hairlines or a fixed character pitch (autocorrelation ${peak.toFixed(2)}).` + limit }
}
