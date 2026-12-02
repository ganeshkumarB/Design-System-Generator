/**
 * Layout analysis: content container and margins from a column projection of
 * non-background pixels, column count from repeated cards (preferred) or from
 * empty gutters inside the container, a vertical spacing scale from the gaps
 * between stacked text lines and cards, text alignment and density. All
 * outputs are in original pixels.
 */
import type { DetectedRegion, LayoutAnalysis, PaletteAnalysis, RasterImage, Rect, TypographyAnalysis } from '../types/analyzer.types'
import { combineConfidence, ramp } from '../utils/confidenceCalculator'
import { binIndexOf, hexToOklab, makeBinClassifier } from './colorCluster'

/** OKLab distance from the background above which a pixel counts as content for the column projection */
export const ACTIVE_DISTANCE = 0.06
/** Minimum empty column run (raster px) to count as a gutter */
export const MIN_GUTTER_PX = 8

const median = (values: number[]) => {
  if (!values.length) return 0
  const s = values.slice().sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * Gaps are rounded to the nearest 4px; the base is 8 when ≥ 70% of the
 * rounded gaps are multiples of 8. The scale lists rounded values that occur
 * at least twice (max 10). A single occurrence is noise, not a token.
 */
export function spacingScale(values: number[]): LayoutAnalysis['verticalSpacing'] {
  const rounded = values.map((v) => Math.max(4, Math.round(v / 4) * 4))
  const base: 4 | 8 = rounded.length && rounded.filter((v) => v % 8 === 0).length / rounded.length >= 0.7 ? 8 : 4
  const counts = new Map<number, number>()
  for (const v of rounded) counts.set(v, (counts.get(v) ?? 0) + 1)
  const scale = [...counts.entries()].filter(([, c]) => c >= 2).map(([v]) => v).sort((a, b) => a - b).slice(0, 10)
  return { values: values.slice().sort((a, b) => a - b), scale, base }
}

/**
 * Analyse layout. Heuristics: columns with content in < 1% of their rows are
 * empty (rows under navbar/header regions and columns under sidebars are
 * excluded, so structural bars do not hide the gutters or widen the
 * container); the container is the span between the first
 * and last non-empty column; inner empty runs ≥ 8 raster px are gutters. When
 * ≥ 2 cards share a row their arrangement defines the columns instead.
 * Alignment compares text-line left edges (≥ 60% within ±1% of the width →
 * left) and centres (→ center). Density: > 25 regions/Mpx or body < 14px →
 * compact; < 10 regions/Mpx and body ≥ 16px → spacious. Limits: text that
 * spans the gutters hides them; a single screenshot cannot show responsive
 * behaviour.
 */
export function analyzeLayout(raster: RasterImage, palette: PaletteAnalysis, typography: TypographyAnalysis, regions: DetectedRegion[], scale: number): LayoutAnalysis {
  const { width: W, height: H, data } = raster
  const OW = Math.round(W / scale), OH = Math.round(H / scale)
  const toOrig = (v: number) => Math.round(v / scale)

  // Column projection of content pixels, skipping rows under full-width bars
  const skipRow = new Uint8Array(H)
  for (const r of regions) {
    if (r.kind !== 'navbar' && r.kind !== 'header') continue
    const y0 = Math.max(0, Math.floor(r.rect.y * scale)), y1 = Math.min(H - 1, Math.ceil((r.rect.y + r.rect.h) * scale) - 1)
    for (let y = y0; y <= y1; y++) skipRow[y] = 1
  }
  let activeRows = 0
  for (let y = 0; y < H; y++) if (!skipRow[y]) activeRows++
  const colActivity = new Uint32Array(W)
  if (palette.background) {
    const classify = makeBinClassifier([hexToOklab(palette.background)], ACTIVE_DISTANCE)
    for (let y = 0; y < H; y++) {
      if (skipRow[y]) continue
      const row = y * W
      for (let x = 0; x < W; x++) {
        const o = (row + x) << 2
        if (data[o + 3] < 128) continue
        if (classify(binIndexOf(data[o], data[o + 1], data[o + 2])) === -1) colActivity[x]++
      }
    }
  }
  // Sidebars are structure, not content: their columns count as empty so the container is the main content area
  for (const r of regions) {
    if (r.kind !== 'sidebar') continue
    const x0 = Math.max(0, Math.floor(r.rect.x * scale)), x1 = Math.min(W - 1, Math.ceil((r.rect.x + r.rect.w) * scale) - 1)
    for (let x = x0; x <= x1; x++) colActivity[x] = 0
  }
  const threshold = Math.max(1, Math.round(activeRows * 0.01))
  let first = -1, last = -1
  for (let x = 0; x < W; x++) if (colActivity[x] >= threshold) { if (first < 0) first = x; last = x }

  let container: LayoutAnalysis['container'] = null
  let margins = { left: 0, right: 0 }
  const gutterRuns: Array<{ start: number; end: number }> = []
  if (first >= 0) {
    margins = { left: toOrig(first), right: toOrig(W - 1 - last) }
    const minMargin = Math.min(first, W - 1 - last) / W
    container = { x: toOrig(first), width: toOrig(last - first + 1), confidence: Math.round((0.3 + 0.6 * ramp(minMargin, 0.005, 0.04)) * 100) / 100 }
    let x = first
    while (x <= last) {
      if (colActivity[x] >= threshold) { x++; continue }
      let end = x
      while (end <= last && colActivity[end] < threshold) end++
      if (end - x >= MIN_GUTTER_PX) gutterRuns.push({ start: x, end })
      x = end
    }
  }

  const cards: Rect[] = regions.filter((r) => r.kind === 'card').map((r) => r.rect)
  let columns: LayoutAnalysis['columns']
  const cardRow = widestCardRow(cards)
  if (cardRow.length >= 2) {
    const gaps: number[] = []
    for (let i = 1; i < cardRow.length; i++) gaps.push(cardRow[i].x - (cardRow[i - 1].x + cardRow[i - 1].w))
    columns = { count: cardRow.length, gutter: Math.round(median(gaps.filter((g) => g >= 0))), widths: cardRow.map((c) => c.w), confidence: 0.75 }
  } else if (container && first >= 0) {
    const spans: number[] = []
    let start = first
    for (const run of gutterRuns) { spans.push(toOrig(run.start - start)); start = run.end }
    spans.push(toOrig(last + 1 - start))
    columns = {
      count: gutterRuns.length + 1,
      gutter: gutterRuns.length ? Math.round(toOrig(median(gutterRuns.map((r) => r.end - r.start)))) : 0,
      widths: spans,
      confidence: Math.round((0.35 + 0.1 * Math.min(gutterRuns.length, 3)) * 100) / 100,
    }
  } else {
    columns = { count: 1, gutter: 0, widths: [OW], confidence: 0.2 }
  }

  // Gap from each item to the nearest item below it that overlaps horizontally, so a label inside a card
  // does not hide the card-to-text gap and side-by-side items produce no gap
  const items = [...typography.lines.map((l) => ({ x: l.x, y: l.y, w: l.width, h: l.height })), ...cards.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h }))].sort((a, b) => a.y - b.y || a.x - b.x)
  const gaps: number[] = []
  for (let i = 0; i < items.length; i++) {
    const a = items[i]
    const bottom = a.y + a.h
    let best = Infinity
    for (let j = 0; j < items.length; j++) {
      if (j === i) continue
      const b = items[j]
      if (b.y < bottom) continue
      if (b.x >= a.x + a.w || a.x >= b.x + b.w) continue
      if (b.y - bottom < best) best = b.y - bottom
    }
    if (best >= 4 && best <= 200) gaps.push(Math.round(best))
  }
  const verticalSpacing = spacingScale(gaps)

  const alignment = alignmentOf(typography, OW)
  const regionsPerMegapixel = OW && OH ? Math.round((regions.length / ((OW * OH) / 1e6)) * 10) / 10 : 0
  const body = typography.bodySizePx
  const density: LayoutAnalysis['density'] = regionsPerMegapixel > 25 || (body !== null && body < 14) ? 'compact' : regionsPerMegapixel < 10 && body !== null && body >= 16 ? 'spacious' : 'comfortable'

  const confidence = combineConfidence([
    { score: container ? container.confidence : 0.2, reason: container ? `Content container ${container.width}px wide with ${margins.left}/${margins.right}px margins` : 'No content container found' },
    { score: ramp(typography.lines.length, 3, 30), reason: `${typography.lines.length} text lines for alignment and spacing` },
    { score: ramp(regions.length, 2, 12), reason: `${regions.length} regions for density${cardRow.length >= 2 ? `; ${cardRow.length} cards in a row define the columns` : ''}` },
  ])

  return { imageWidth: OW, imageHeight: OH, container, margins, columns, verticalSpacing, cards, alignment, density, regionsPerMegapixel, confidence }
}

/** The row (set of cards overlapping ≥ 50% vertically) with the most cards, sorted by x */
function widestCardRow(cards: Rect[]): Rect[] {
  let best: Rect[] = []
  for (const anchor of cards) {
    const row = cards.filter((c) => {
      const overlap = Math.min(anchor.y + anchor.h, c.y + c.h) - Math.max(anchor.y, c.y)
      return overlap >= 0.5 * Math.min(anchor.h, c.h)
    })
    if (row.length > best.length) best = row
  }
  return best.slice().sort((a, b) => a.x - b.x)
}

function alignmentOf(typography: TypographyAnalysis, OW: number): LayoutAnalysis['alignment'] {
  const lines = typography.lines
  if (lines.length < 2) return lines.length === 1 ? 'left' : 'mixed'
  const tol = Math.max(2, OW * 0.01)
  const share = (values: number[]) => {
    let best = 0
    for (const v of values) { const n = values.filter((o) => Math.abs(o - v) <= tol).length; if (n > best) best = n }
    return best / values.length
  }
  if (share(lines.map((l) => l.x)) >= 0.6) return 'left'
  if (share(lines.map((l) => l.x + l.width / 2)) >= 0.6) return 'center'
  return 'mixed'
}
