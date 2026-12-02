/**
 * Component detection from flat colour regions. The raster is quantised to
 * the palette (nearest colour in OKLab, "other" when nothing is close), then
 * 4-connected regions are flood-filled. Solid rectangles (fill ≥ 80% of their
 * bounding box) are measured (border, corner radius, inner ink) and classified
 * with size and position rules whose reasons are reported. Everything is a
 * geometric guess: a region is a "button" because it is button-shaped, not
 * because it is interactive.
 */
import type { ComponentAnalysis, ComponentKind, DetectedRegion, PaletteAnalysis, RasterImage, Rect, RepeatedPattern, TypographyAnalysis } from '../types/analyzer.types'
import { contrastRatio, hexToOklch } from '../utils/colorConversion'
import { combineConfidence, ramp } from '../utils/confidenceCalculator'
import { binIndexOf, hexToOklab, labDistance, makeBinClassifier, type Lab } from './colorCluster'

/** Regions smaller than this share of the raster are ignored */
export const MIN_REGION_SHARE = 0.0005
/** A region must fill this much of its bounding box to count as a rectangle */
export const MIN_FILL_RATIO = 0.8
/** Pixels further than this (OKLab) from every palette colour are "other": edges, anti-aliasing, unlisted colours */
export const OTHER_DISTANCE = 0.05
/**
 * Walking a box's diagonal from the corner reaches a circular arc of radius r
 * after r·(1 − 1/√2) ≈ 0.293·r steps, so r ≈ 3.41 × steps. Steps of 0–1 are
 * treated as square (anti-aliasing), so radii under ~7 raster px read as null.
 */
export const RADIUS_PER_DIAGONAL_STEP = 3.41
/** Width/height agreement for two regions to count as the same repeated size */
export const REPEAT_TOLERANCE = 0.06

interface RawRegion { label: number; x0: number; y0: number; x1: number; y1: number; area: number }

/** Quantise the raster to palette colours; `other` is the label for pixels matching none */
export function buildLabelMap(raster: RasterImage, palette: PaletteAnalysis): { labels: Int16Array; other: number } {
  const { width: W, height: H, data } = raster
  const refs = palette.colors.map((c) => hexToOklab(c.hex))
  const other = refs.length
  const classify = makeBinClassifier(refs, OTHER_DISTANCE)
  const labels = new Int16Array(W * H)
  for (let p = 0, o = 0; p < W * H; p++, o += 4) {
    if (data[o + 3] < 128) { labels[p] = other; continue }
    const k = classify(binIndexOf(data[o], data[o + 1], data[o + 2]))
    labels[p] = k < 0 ? other : k
  }
  return { labels, other }
}

function findRegions(labels: Int16Array, W: number, H: number, other: number, minArea: number): RawRegion[] {
  const n = W * H
  const seen = new Uint8Array(n)
  const stack = new Int32Array(n)
  const out: RawRegion[] = []
  for (let start = 0; start < n; start++) {
    if (seen[start]) continue
    seen[start] = 1
    const label = labels[start]
    if (label === other) continue
    let sp = 0
    stack[sp++] = start
    let area = 0, x0 = W, x1 = -1, y0 = H, y1 = -1
    while (sp) {
      const p = stack[--sp]
      area++
      const x = p % W, y = (p - x) / W
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      if (x > 0) { const q = p - 1; if (!seen[q] && labels[q] === label) { seen[q] = 1; stack[sp++] = q } }
      if (x + 1 < W) { const q = p + 1; if (!seen[q] && labels[q] === label) { seen[q] = 1; stack[sp++] = q } }
      if (y > 0) { const q = p - W; if (!seen[q] && labels[q] === label) { seen[q] = 1; stack[sp++] = q } }
      if (y + 1 < H) { const q = p + W; if (!seen[q] && labels[q] === label) { seen[q] = 1; stack[sp++] = q } }
    }
    if (area >= minArea) out.push({ label, x0, y0, x1, y1, area })
  }
  return out
}

interface Ring { label: number; share: number; total: number }

/** Majority label on the 1-px ring `d` pixels outside a box (out-of-bounds pixels are skipped) */
function ringMajority(labels: Int16Array, W: number, H: number, x0: number, y0: number, x1: number, y1: number, d: number, labelCount: number): Ring {
  const counts = new Uint32Array(labelCount + 1)
  let total = 0
  const add = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < W && y < H) { counts[labels[y * W + x]]++; total++ } }
  for (let x = x0 - d; x <= x1 + d; x++) { add(x, y0 - d); add(x, y1 + d) }
  for (let y = y0 - d + 1; y <= y1 + d - 1; y++) { add(x0 - d, y); add(x1 + d, y) }
  let label = -1, best = 0
  for (let i = 0; i <= labelCount; i++) if (counts[i] > best) { best = counts[i]; label = i }
  return { label, share: total ? best / total : 0, total }
}

/** Border thickness: how far the ring colour persists outward from the side midpoints (max 8) */
function borderThickness(labels: Int16Array, W: number, H: number, x0: number, y0: number, x1: number, y1: number, borderLabel: number): number {
  const mx = (x0 + x1) >> 1, my = (y0 + y1) >> 1
  const walks: Array<[number, number, number, number]> = [[mx, y0, 0, -1], [mx, y1, 0, 1], [x0, my, -1, 0], [x1, my, 1, 0]]
  const results: number[] = []
  for (const [sx, sy, dx, dy] of walks) {
    let t = 0
    for (let k = 1; k <= 8; k++) {
      const x = sx + dx * k, y = sy + dy * k
      if (x < 0 || y < 0 || x >= W || y >= H) { t = -1; break }
      if (labels[y * W + x] !== borderLabel) break
      t = k
    }
    if (t >= 0) results.push(t)
  }
  if (!results.length) return 8
  results.sort((a, b) => a - b)
  return results[results.length >> 1]
}

function cornerSteps(labels: Int16Array, W: number, H: number, x0: number, y0: number, x1: number, y1: number, belongs: (label: number) => boolean): number | null {
  const max = Math.floor(Math.min(x1 - x0, y1 - y0) / 2)
  const corners: Array<[number, number, number, number]> = [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]
  const steps: number[] = []
  for (const [cx, cy, dx, dy] of corners) {
    let k = 0
    while (k < max) {
      const x = cx + dx * k, y = cy + dy * k
      if (x < 0 || y < 0 || x >= W || y >= H) break
      if (belongs(labels[y * W + x])) break
      k++
    }
    steps.push(k)
  }
  steps.sort((a, b) => a - b)
  const med = (steps[1] + steps[2]) / 2
  return med <= 1 ? null : med
}

/** Rows inside a box where ≥ 50% of the pixels differ from the fill: candidate table dividers */
function dividerLines(labels: Int16Array, W: number, x0: number, y0: number, x1: number, y1: number, fill: number): number {
  const w = x1 - x0 + 1
  const rows: number[] = []
  let inRun = false
  for (let y = y0; y <= y1; y++) {
    let n = 0
    const row = y * W
    for (let x = x0; x <= x1; x++) if (labels[row + x] !== fill) n++
    const divider = n >= w * 0.5
    if (divider && !inRun) rows.push(y)
    inRun = divider
  }
  if (rows.length < 4) return 0
  const gaps: number[] = []
  for (let i = 1; i < rows.length; i++) gaps.push(rows[i] - rows[i - 1])
  const mean = gaps.reduce((n, v) => n + v, 0) / gaps.length
  const cv = Math.sqrt(gaps.reduce((n, v) => n + (v - mean) ** 2, 0) / gaps.length) / (mean || 1)
  return cv <= 0.2 && mean >= 3 ? rows.length : 0
}

interface Ctx {
  W: number
  H: number
  rect: Rect
  chroma: number
  hasBorder: boolean
  radius: number | null
  inkShare: number
  surroundContrast: number
  isBg: boolean
  isBgLike: boolean
  isSurfaceLike: boolean
  dividers: number
  /** A detected text line lies inside the box */
  hasText: boolean
}

const pct = (v: number) => `${Math.round(v * 100)}%`

function classify(c: Ctx): { kind: ComponentKind; confidence: number; reasons: string[] } {
  const { W, H, rect: r } = c
  const wShare = r.w / W, hShare = r.h / H
  const aspect = r.w / Math.max(1, r.h)
  if (wShare >= 0.85 && r.y <= 0.05 * H && r.h >= 40 && r.h <= 120) {
    return { kind: 'navbar', confidence: 0.85, reasons: [`Spans ${pct(wShare)} of the width at the top edge`, `${r.h}px tall, inside the 40–120px navbar range`] }
  }
  if (hShare >= 0.6 && wShare >= 0.12 && wShare <= 0.3 && (r.x <= 0.02 * W || r.x + r.w >= 0.98 * W)) {
    return { kind: 'sidebar', confidence: 0.8, reasons: [`${pct(hShare)} of the height and ${pct(wShare)} of the width`, `Touches the ${r.x <= 0.02 * W ? 'left' : 'right'} edge`] }
  }
  if (wShare >= 0.6 && r.y <= 0.25 * H && r.h > 120 && hShare <= 0.6) {
    return { kind: 'header', confidence: c.chroma >= 0.06 ? 0.65 : 0.55, reasons: [`Wide band (${pct(wShare)}) in the top quarter`, `${r.h}px tall: too tall for a navbar, reads as a hero or header`] }
  }
  if (c.dividers >= 4) {
    return { kind: 'table', confidence: Math.min(0.85, 0.6 + 0.05 * (c.dividers - 4)), reasons: [`${c.dividers} equally spaced horizontal dividers span at least half the width`] }
  }
  if (r.h >= 28 && r.h <= 64 && r.w >= 56 && r.w <= 320 && aspect >= 1.6 && aspect <= 9 && (c.chroma >= 0.06 || c.surroundContrast >= 3) && c.inkShare >= 0.01 && c.inkShare <= 0.45) {
    const reasons = [`${r.w}×${r.h}px with aspect ${aspect.toFixed(1)}: button proportions`, `Contains ${pct(c.inkShare)} inner pixels of another colour (label or icon)`]
    let confidence = 0.55
    if (c.chroma >= 0.06) { confidence += 0.15; reasons.push(`Chromatic fill (chroma ${c.chroma.toFixed(2)})`) }
    if (c.surroundContrast >= 3) { confidence += 0.1; reasons.push(`${c.surroundContrast.toFixed(1)}:1 against its surroundings`) }
    if (c.radius) { confidence += 0.05; reasons.push(`Rounded corners ≈ ${c.radius}px`) }
    return { kind: 'button', confidence: Math.min(0.9, confidence), reasons }
  }
  if (r.h >= 32 && r.h <= 56 && r.w >= 160 && (c.isBgLike || c.isSurfaceLike) && c.hasBorder) {
    return { kind: 'input', confidence: 0.65, reasons: [`${r.w}×${r.h}px bordered box filled with a background-like colour`] }
  }
  if (r.w >= 160 && r.w <= 720 && r.h >= 80 && r.h <= 600 && (c.isBgLike || c.isSurfaceLike)) {
    const reasons = [`${r.w}×${r.h}px panel filled with a ${c.isSurfaceLike && !c.isBg ? 'surface' : 'background-like'} colour`]
    let confidence = 0.5
    let qualifies = false
    if (c.hasBorder) { qualifies = true; confidence += 0.2; reasons.push('Has a visible border') }
    if (c.radius) { qualifies = true; confidence += 0.1; reasons.push(`Rounded corners ≈ ${c.radius}px`) }
    if (!c.isBg && c.inkShare >= 0.01) { qualifies = true; confidence += 0.1; reasons.push('Differs from the page background and contains content') }
    if (qualifies && c.hasText) { confidence += 0.05; reasons.push('Contains a detected text line') }
    if (qualifies) return { kind: 'card', confidence: Math.min(0.9, confidence), reasons }
  }
  if (wShare >= 0.5 && hShare >= 0.3 && c.inkShare <= 0.1) {
    return { kind: 'container', confidence: 0.5, reasons: [`Large area (${pct(wShare)} × ${pct(hShare)}) with few inner edges`] }
  }
  return { kind: 'unknown', confidence: 0.3, reasons: [`Solid ${r.w}×${r.h}px rectangle that matches no component rule`] }
}

/**
 * Detect solid rectangular regions and classify them. Rules (original px):
 * navbar = width ≥ 85%, top ≤ 5%, 40–120px tall; header = width ≥ 60% in the
 * top quarter, taller than 120px; sidebar = height ≥ 60%, width 12–30%,
 * touching a side; table = ≥ 4 equally spaced dividers, or ≥ 4 stacked
 * equal rows; button = 28–64px tall, 56–320px wide, aspect 1.6–9, chromatic
 * or contrasting fill, with inner content; input = 32–56px tall, ≥ 160px
 * wide, background-like fill with a border; card = 160–720 × 80–600px
 * background- or surface-like fill with a border, a radius, or content on a
 * colour that differs from the page; container = ≥ 50% × 30% with few inner
 * edges. Limits: gradients, images and shadows break flat-fill detection;
 * borders fainter than the palette threshold are treated as edges, not borders.
 */
export function detectComponents(raster: RasterImage, palette: PaletteAnalysis, typography: TypographyAnalysis, scale: number, imageIndex = 0): ComponentAnalysis {
  const { width: W, height: H } = raster
  const OW = W / scale, OH = H / scale
  if (!palette.colors.length || W < 2 || H < 2) {
    return { regions: [], repeated: [], confidence: combineConfidence([{ score: 0, reason: 'No palette colours to quantise against' }]) }
  }
  const { labels, other } = buildLabelMap(raster, palette)
  const minArea = Math.max(4, Math.round(W * H * MIN_REGION_SHARE))
  const raw = findRegions(labels, W, H, other, minArea)
  const bgIndex = palette.colors.findIndex((c) => c.hex === palette.background)
  const surfaceIndex = palette.colors.findIndex((c) => c.hex === palette.surface)
  const bgLab: Lab | null = palette.background ? hexToOklab(palette.background) : null
  const surfaceLab: Lab | null = palette.surface ? hexToOklab(palette.surface) : null
  const labs = palette.colors.map((c) => hexToOklab(c.hex))

  const regions: DetectedRegion[] = []
  let n = 0
  for (const reg of raw) {
    const bw = reg.x1 - reg.x0 + 1, bh = reg.y1 - reg.y0 + 1
    if (reg.area / (bw * bh) < MIN_FILL_RATIO) continue
    if (reg.label === bgIndex && bw * bh >= 0.8 * W * H) continue

    const ring1 = ringMajority(labels, W, H, reg.x0, reg.y0, reg.x1, reg.y1, 1, other)
    let hasBorder = false, thickness = 0
    if (ring1.total > 0 && ring1.share >= 0.7 && ring1.label !== reg.label && ring1.label !== other && ring1.label >= 0) {
      thickness = borderThickness(labels, W, H, reg.x0, reg.y0, reg.x1, reg.y1, ring1.label)
      if (thickness >= 1 && thickness <= 6) {
        const outer = ringMajority(labels, W, H, reg.x0, reg.y0, reg.x1, reg.y1, thickness + 2, other)
        hasBorder = outer.total === 0 || outer.label !== ring1.label
      }
    }
    const x0 = hasBorder ? Math.max(0, reg.x0 - thickness) : reg.x0
    const y0 = hasBorder ? Math.max(0, reg.y0 - thickness) : reg.y0
    const x1 = hasBorder ? Math.min(W - 1, reg.x1 + thickness) : reg.x1
    const y1 = hasBorder ? Math.min(H - 1, reg.y1 + thickness) : reg.y1
    const borderLabel = hasBorder ? ring1.label : -1
    const steps = cornerSteps(labels, W, H, x0, y0, x1, y1, (l) => l === reg.label || (hasBorder && l === borderLabel))
    const radius = steps === null ? null : Math.round((steps * RADIUS_PER_DIAGONAL_STEP) / scale)

    const outerRing = ringMajority(labels, W, H, x0, y0, x1, y1, Math.max(2, thickness + 2), other)
    const fillHex = palette.colors[reg.label].hex
    const surroundHex = outerRing.label >= 0 && outerRing.label < other ? palette.colors[outerRing.label].hex : palette.background ?? fillHex
    const rect: Rect = { x: Math.round(x0 / scale), y: Math.round(y0 / scale), w: Math.round((x1 - x0 + 1) / scale), h: Math.round((y1 - y0 + 1) / scale) }
    const fillLab = labs[reg.label]
    const ctx: Ctx = {
      W: OW,
      H: OH,
      rect,
      chroma: hexToOklch(fillHex).c,
      hasBorder,
      radius,
      inkShare: 1 - reg.area / (bw * bh),
      surroundContrast: contrastRatio(fillHex, surroundHex),
      isBg: reg.label === bgIndex,
      isBgLike: bgLab ? labDistance(fillLab, bgLab) < 0.15 : false,
      isSurfaceLike: reg.label === surfaceIndex || (surfaceLab ? labDistance(fillLab, surfaceLab) < 0.1 : false),
      dividers: rect.w >= 160 && rect.h >= 100 ? dividerLines(labels, W, reg.x0, reg.y0, reg.x1, reg.y1, reg.label) : 0,
      hasText: typography.lines.some((l) => {
        const cx = l.x + l.width / 2, cy = l.y + l.height / 2
        return cx >= rect.x && cx <= rect.x + rect.w && cy >= rect.y && cy <= rect.y + rect.h
      }),
    }
    const { kind, confidence, reasons } = classify(ctx)
    regions.push({ id: `img${imageIndex}-r${++n}`, rect, kind, confidence, reasons, fill: fillHex, borderRadius: radius, hasBorder, imageIndex })
  }

  const merged = mergeStackedRows(regions, imageIndex)
  const repeated = findRepeated(merged)
  const unknownShare = merged.length ? merged.filter((r) => r.kind === 'unknown').length / merged.length : 1
  const confidence = combineConfidence([
    { score: ramp(merged.length, 2, 12), reason: `${merged.length} solid region${merged.length === 1 ? '' : 's'} detected` },
    { score: 1 - unknownShare, reason: merged.length ? `${Math.round((1 - unknownShare) * 100)}% of regions matched a component rule` : 'Nothing to classify' },
  ])
  return { regions: merged, repeated, confidence }
}

/** ≥ 4 vertically adjacent (gap ≤ 6px) equal-width, similar-height rows aligned on x become one table region */
function mergeStackedRows(regions: DetectedRegion[], imageIndex: number): DetectedRegion[] {
  const eligible = regions.filter((r) => !['navbar', 'sidebar', 'header', 'button', 'table'].includes(r.kind)).sort((a, b) => a.rect.y - b.rect.y)
  const used = new Set<string>()
  const tables: DetectedRegion[] = []
  for (let i = 0; i < eligible.length; i++) {
    if (used.has(eligible[i].id)) continue
    const first = eligible[i]
    const stack = [first]
    for (let j = i + 1; j < eligible.length; j++) {
      const r = eligible[j]
      if (used.has(r.id)) continue
      const last = stack[stack.length - 1]
      const sameX = Math.abs(r.rect.x - first.rect.x) <= 0.02 * first.rect.w + 2
      const sameW = Math.abs(r.rect.w - first.rect.w) <= 0.03 * first.rect.w + 2
      const sameH = Math.abs(r.rect.h - first.rect.h) <= 0.1 * first.rect.h + 2
      const gap = r.rect.y - (last.rect.y + last.rect.h)
      if (sameX && sameW && sameH && gap >= -1 && gap <= 6) stack.push(r)
      else if (r.rect.y > last.rect.y + last.rect.h + 6) break
    }
    if (stack.length >= 4) {
      for (const s of stack) used.add(s.id)
      const y0 = stack[0].rect.y, y1 = Math.max(...stack.map((s) => s.rect.y + s.rect.h))
      tables.push({
        id: `img${imageIndex}-table${tables.length + 1}`,
        rect: { x: first.rect.x, y: y0, w: first.rect.w, h: y1 - y0 },
        kind: 'table',
        confidence: Math.min(0.8, 0.6 + 0.04 * (stack.length - 4)),
        reasons: [`${stack.length} equal rows (${first.rect.w}×${first.rect.h}px) stacked with no gap`],
        fill: first.fill,
        borderRadius: null,
        hasBorder: stack.some((s) => s.hasBorder),
        imageIndex,
      })
    }
  }
  if (!tables.length) return regions
  return [...regions.filter((r) => !used.has(r.id)), ...tables].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x)
}

/** Groups of ≥ 2 regions of the same kind whose width and height each agree within 6%, largest group first */
export function findRepeated(regions: DetectedRegion[]): RepeatedPattern[] {
  const sorted = regions.slice().sort((a, b) => b.rect.w * b.rect.h - a.rect.w * a.rect.h || a.id.localeCompare(b.id))
  const groups: Array<{ kind: ComponentKind; w: number; h: number; members: DetectedRegion[] }> = []
  for (const r of sorted) {
    const g = groups.find((k) => k.kind === r.kind && Math.abs(k.w - r.rect.w) <= REPEAT_TOLERANCE * k.w && Math.abs(k.h - r.rect.h) <= REPEAT_TOLERANCE * k.h)
    if (g) g.members.push(r)
    else groups.push({ kind: r.kind, w: r.rect.w, h: r.rect.h, members: [r] })
  }
  return groups
    .filter((g) => g.members.length >= 2)
    .map((g) => ({
      width: Math.round(g.members.reduce((n, m) => n + m.rect.w, 0) / g.members.length),
      height: Math.round(g.members.reduce((n, m) => n + m.rect.h, 0) / g.members.length),
      count: g.members.length,
      regionIds: g.members.map((m) => m.id).sort(),
    }))
    .sort((a, b) => b.count - a.count || b.width * b.height - a.width * a.height)
}
