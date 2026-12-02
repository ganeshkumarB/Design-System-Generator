/**
 * Palette extraction from decoded pixels. Every pixel (or a stride sample of
 * ~600k pixels for large rasters) is quantised to 5 bits per channel, the bins
 * are clustered in OKLab, and the clusters are labelled with explainable rules
 * (background, surface, text, neutral, accent) plus role suggestions whose
 * `reason` states why. Nothing here looks at layout: a colour's role is
 * inferred from share, chroma, lightness, contrast and how much of the image
 * border it touches.
 */
import type { ColorGroup, ExtractedColor, PaletteAnalysis, RoleSuggestion, SemanticRole } from '../types/analyzer.types'
import type { RasterImage } from '../types/analyzer.types'
import { contrastRatio, describeHue, hexToOklch, hexToRgb, rgbToHex, rgbToHsl } from '../utils/colorConversion'
import { combineConfidence, ramp } from '../utils/confidenceCalculator'
import { BIN_COUNT, binIndexOf, clusterColors, hexToOklab, labDistance, type ColorCluster } from './colorCluster'

/** Rasters above this many pixels are stride-sampled down to roughly this count */
export const SAMPLE_TARGET = 600_000
/** Minimum share for a cluster to become an ExtractedColor (at least 6 are kept regardless) */
export const MIN_SHARE = 0.0015
/** OKLCH chroma below which a colour counts as a neutral grey */
export const NEUTRAL_CHROMA = 0.04
/** Slightly looser bound for background/surface/text candidates: tinted greys such as slate are common UI neutrals */
const NEUTRALISH_CHROMA = 0.055
/** OKLCH chroma at or above which a colour can be an accent */
export const ACCENT_CHROMA = 0.08

export interface PaletteSource {
  sampled: number
  distinctBins: number
  gradientLikely: boolean
  /** Share of the image border covered by each cluster hex, when known */
  edgeShare?: Map<string, number>
  /** Backgrounds established per image before a merge: they keep that role and never become text or surface */
  knownBackgrounds?: string[]
  /** Surfaces established per image before a merge: they keep that role and never become text */
  knownSurfaces?: string[]
}

/**
 * Extract a palette from a raster. Alpha < 128 is ignored. `gradientLikely`
 * is true when more than 35% of pixels sit in bins holding < 0.05% each, or
 * when more than 6000 distinct bins exist: both describe photography or
 * smooth gradients, where a discrete palette is unreliable.
 */
export function extractPalette(raster: RasterImage): PaletteAnalysis {
  const { width, height, data } = raster
  const total = width * height
  const stride = total <= SAMPLE_TARGET ? 1 : Math.ceil(total / SAMPLE_TARGET)
  const counts = new Uint32Array(BIN_COUNT)
  const sums = new Float64Array(BIN_COUNT * 3)
  let sampled = 0
  for (let p = 0; p < total; p += stride) {
    const o = p << 2
    if (data[o + 3] < 128) continue
    const r = data[o], g = data[o + 1], b = data[o + 2]
    const i = binIndexOf(r, g, b)
    counts[i]++
    sums[i * 3] += r
    sums[i * 3 + 1] += g
    sums[i * 3 + 2] += b
    sampled++
  }

  // Border pixels tell us which large colour is the canvas rather than a panel laid on it
  const edge = new Uint32Array(BIN_COUNT)
  let edgeTotal = 0
  const addEdge = (x: number, y: number) => {
    const o = (y * width + x) << 2
    if (data[o + 3] < 128) return
    edge[binIndexOf(data[o], data[o + 1], data[o + 2])]++
    edgeTotal++
  }
  for (let x = 0; x < width; x++) { addEdge(x, 0); if (height > 1) addEdge(x, height - 1) }
  for (let y = 1; y < height - 1; y++) { addEdge(0, y); if (width > 1) addEdge(width - 1, y) }

  const bins: Array<{ hex: string; count: number }> = []
  const binOfHex = new Map<string, number>()
  const smallLimit = sampled * 0.0005
  let smallPixels = 0
  for (let i = 0; i < BIN_COUNT; i++) {
    const c = counts[i]
    if (!c) continue
    const hex = rgbToHex({ r: sums[i * 3] / c, g: sums[i * 3 + 1] / c, b: sums[i * 3 + 2] / c })
    bins.push({ hex, count: c })
    binOfHex.set(hex, i)
    if (c < smallLimit) smallPixels += c
  }
  const distinctBins = bins.length
  const gradientLikely = sampled > 0 && (smallPixels / sampled > 0.35 || distinctBins > 6000)

  const clusters = clusterColors(bins)
  const edgeShare = new Map<string, number>()
  for (const c of clusters) {
    let e = 0
    for (const h of c.merged) { const i = binOfHex.get(h); if (i !== undefined) e += edge[i] }
    edgeShare.set(c.hex, edgeTotal ? e / edgeTotal : 0)
  }
  return buildPalette(clusters, { sampled, distinctBins, gradientLikely, edgeShare })
}

interface Entry {
  id: string
  hex: string
  count: number
  share: number
  merged: string[]
  l: number
  c: number
  h: number
  groups: ColorGroup[]
  suggestions: RoleSuggestion[]
}

const pct = (v: number) => `${(v * 100).toFixed(v >= 0.1 ? 0 : 1)}%`
const ratio = (v: number) => `${v.toFixed(1)}:1`
const hueDiff = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }

function statusRole(h: number): SemanticRole | null {
  if (h >= 100 && h <= 170) return 'success'
  if (h >= 30 && h <= 95) return 'warning'
  if (h >= 340 || h < 30) return 'error'
  if (h >= 190 && h <= 260) return 'info'
  return null
}

/**
 * Turn clusters into a labelled palette. Rules, in order:
 * background = highest-share cluster that is low-chroma or covers > 30%,
 *   weighted by how much of the image border it touches (a panel can out-count
 *   the canvas without being the canvas); isDark = its OKLCH lightness < 0.5;
 * surface = next low-chroma cluster ≥ 1% within 0.12 lightness of the
 *   background (lighter than it on dark UIs, either side on light UIs);
 * text = highest-share low-chroma cluster with ≥ 4.5:1 against the background;
 * accent = chroma ≥ 0.08, contrast vs background ≥ 2, share 0.2–40%;
 * primary = the accent with the best share × contrast, never the background.
 */
export function buildPalette(clusters: ColorCluster[], src: PaletteSource): PaletteAnalysis {
  const total = clusters.reduce((n, c) => n + c.count, 0)
  let kept = total ? clusters.filter((c) => c.count / total >= MIN_SHARE) : []
  if (kept.length < 6) kept = clusters.slice(0, 6)
  const entries: Entry[] = kept.map((c, i) => {
    const ok = hexToOklch(c.hex)
    return { id: `c${i + 1}`, hex: c.hex, count: c.count, share: total ? c.count / total : 0, merged: c.merged, l: ok.l, c: ok.c, h: ok.h, groups: [], suggestions: [] }
  })

  const edgeOf = (e: Entry) => src.edgeShare?.get(e.hex)
  const matches = (list: string[] | undefined, e: Entry) => (list ?? []).some((h) => labDistance(hexToOklab(h), hexToOklab(e.hex)) <= 0.03)
  const knownBg = (e: Entry) => matches(src.knownBackgrounds, e)
  const knownSurface = (e: Entry) => matches(src.knownSurfaces, e)
  const candidates = entries.filter((e) => e.c < NEUTRALISH_CHROMA || e.share > 0.3)
  const bgScore = (e: Entry) => e.share * (0.25 + (edgeOf(e) ?? 0.5))
  let bg: Entry | null = null
  for (const e of candidates) if (!bg || bgScore(e) > bgScore(bg)) bg = e
  if (!bg && entries.length) bg = entries[0]
  const isDark = bg ? bg.l < 0.5 : false

  let surface: Entry | null = null
  if (bg) {
    const pool = entries.filter((e) => e !== bg && !knownBg(e) && e.c < NEUTRALISH_CHROMA && e.share >= 0.01 && Math.abs(e.l - bg!.l) <= 0.12 && (isDark ? e.l > bg!.l : true))
    pool.sort((a, b) => (isDark ? 0 : Number(b.l > bg!.l) - Number(a.l > bg!.l)) || b.share - a.share)
    surface = pool[0] ?? null
  }

  let text: Entry | null = null
  if (bg) {
    const pool = entries.filter((e) => e !== bg && e !== surface && !knownBg(e) && !knownSurface(e) && e.c < NEUTRALISH_CHROMA && contrastRatio(e.hex, bg!.hex) >= 4.5)
    pool.sort((a, b) => b.share - a.share)
    text = pool[0] ?? null
  }

  entries.forEach((e, i) => {
    if (i < 3) e.groups.push('dominant')
    if (e === bg) e.groups.push('background')
    if (e === surface) e.groups.push('surface')
    if (e === text) e.groups.push('text')
    if (e !== bg && knownBg(e)) {
      e.groups.push('background')
      e.suggestions.push({ role: 'background', confidence: 0.5, reason: 'Background of one of the merged screenshots' })
    } else if (e !== surface && knownSurface(e)) {
      e.groups.push('surface')
      e.suggestions.push({ role: 'surface', confidence: 0.4, reason: 'Surface colour of one of the merged screenshots' })
    }
    const labelled = e === bg || e === surface || e === text || knownBg(e) || knownSurface(e)
    if (!labelled && e.c < NEUTRAL_CHROMA) e.groups.push('neutral')
    // An accent must contrast with at least one background it appears on (the merged one or any per-image one)
    const bgRefs = bg ? [bg.hex, ...(src.knownBackgrounds ?? [])] : []
    if (bg && e !== bg && !knownBg(e) && e.c >= ACCENT_CHROMA && e.share >= 0.002 && e.share <= 0.4 && bgRefs.some((h) => contrastRatio(e.hex, h) >= 2)) e.groups.push('accent')
  })

  if (bg) {
    const edge = edgeOf(bg)
    bg.suggestions.push({
      role: 'background',
      confidence: Math.round((0.55 + 0.35 * ramp(bg.share, 0.2, 0.6)) * 100) / 100,
      reason: `Most common ${bg.c < NEUTRALISH_CHROMA ? 'low-chroma' : 'large'} colour at ${pct(bg.share)} of pixels${edge !== undefined ? ` and ${pct(edge)} of the image border` : ''}`,
    })
  }
  if (surface && bg) {
    surface.suggestions.push({
      role: 'surface',
      confidence: 0.5,
      reason: `Low-chroma colour ${surface.l > bg.l ? 'lighter' : 'darker'} than the background by ΔL ${Math.abs(surface.l - bg.l).toFixed(2)}, covering ${pct(surface.share)}`,
    })
  }
  if (text && bg) {
    const cr = contrastRatio(text.hex, bg.hex)
    text.suggestions.push({
      role: 'text',
      confidence: Math.round((0.5 + 0.3 * ramp(cr, 4.5, 10)) * 100) / 100,
      reason: `Highest-share low-chroma colour with ${ratio(cr)} contrast against the background`,
    })
  }

  const accents = entries.filter((e) => e.groups.includes('accent'))
  const scored = bg ? accents.map((e) => ({ e, s: e.share * contrastRatio(e.hex, bg!.hex), cr: contrastRatio(e.hex, bg!.hex) })).sort((a, b) => b.s - a.s) : []
  const primary = scored[0]?.e ?? null
  if (primary && bg) {
    const cr = scored[0].cr
    primary.suggestions.push({
      role: 'primary',
      confidence: Math.round((0.45 + 0.35 * ramp(primary.share, 0.005, 0.08)) * 100) / 100,
      reason: `Strongest chromatic colour: ${pct(primary.share)} of pixels at ${ratio(cr)} against the background. Ranked by share × contrast, not by frequency alone${scored.length > 1 ? `; ${scored.length - 1} other accent${scored.length > 2 ? 's' : ''} scored lower` : ''}`,
    })
  }
  const secondary = primary ? scored.slice(1).find((s) => hueDiff(s.e.h, primary.h) >= 40)?.e ?? null : null
  if (secondary && primary) {
    secondary.suggestions.push({
      role: 'secondary',
      confidence: 0.4,
      reason: `Next accent by share × contrast, ${Math.round(hueDiff(secondary.h, primary.h))}° away from the primary hue`,
    })
  }
  for (const e of accents) {
    const role = statusRole(e.h)
    if (!role) continue
    const taken = e === primary || e === secondary
    e.suggestions.push({
      role,
      confidence: taken ? 0.3 : 0.45,
      reason: `${describeHue(e.hex)} hue (${Math.round(e.h)}°) falls in the ${role} range. Status colours are often absent from screenshots, so this is a hint${taken ? ' and the colour already reads as a brand colour' : ''}`,
    })
  }
  const neutralPool = entries.filter((e) => e.groups.includes('neutral'))
  if (neutralPool.length) {
    const mid = neutralPool.reduce((best, e) => (Math.abs(e.l - 0.5) < Math.abs(best.l - 0.5) ? e : best))
    mid.suggestions.push({ role: 'neutral', confidence: 0.4, reason: `Low-chroma colour nearest 50% lightness (L ${mid.l.toFixed(2)}): a mid-grey anchor for the neutral ramp` })
  }

  const colors: ExtractedColor[] = entries.map((e) => {
    const rgb = hexToRgb(e.hex)
    return { id: e.id, hex: e.hex, rgb, hsl: rgbToHsl(rgb), count: e.count, share: Math.round(e.share * 1e5) / 1e5, groups: e.groups, suggestions: e.suggestions, merged: e.merged }
  })

  const top = entries.slice(0, 5).map((e) => hexToOklab(e.hex))
  let pairs = 0, dist = 0
  for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) { dist += labDistance(top[i], top[j]); pairs++ }
  const separation = pairs ? dist / pairs : 0
  // With few pixels every other signal is noise, so they are scaled by how much of a sample exists
  const sampleTrust = ramp(src.sampled, 2_000, 20_000)
  const confidence = combineConfidence([
    { score: ramp(src.sampled, 20_000, 300_000), weight: 2, reason: `${src.sampled.toLocaleString()} pixels sampled` },
    { score: ramp(separation, 0.05, 0.2) * sampleTrust, reason: `Top colours are ${separation < 0.05 ? 'very close' : separation < 0.12 ? 'moderately separated' : 'well separated'} (mean OKLab distance ${separation.toFixed(2)})` },
    { score: src.gradientLikely ? 0 : 1, weight: 2, reason: src.gradientLikely ? `Gradient or photographic content detected (${src.distinctBins.toLocaleString()} distinct bins): swatches are approximations` : 'Flat colour areas dominate' },
    { score: (text ? 1 : 0.3) * sampleTrust, reason: text ? 'A text colour with ≥ 4.5:1 contrast was found' : 'No low-chroma colour reaches 4.5:1 against the background' },
  ])

  return {
    colors,
    background: bg?.hex ?? null,
    surface: surface?.hex ?? null,
    text: text?.hex ?? null,
    accents: accents.map((e) => e.hex),
    neutrals: neutralPool.map((e) => e.hex),
    isDark,
    distinctBins: src.distinctBins,
    gradientLikely: src.gradientLikely,
    sampledPixels: src.sampled,
    confidence,
  }
}
