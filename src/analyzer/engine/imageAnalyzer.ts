/**
 * Orchestrates one raster through the engine (colours → typography →
 * components → layout → style), derives plain-language insights, and merges
 * several results for one product into a single analysis. Synchronous and
 * deterministic; the UI yields between images.
 */
import type { Confidence, ImageAnalysisResult, Insight, ProgressReporter, RasterImage, StyleMetrics } from '../types/analyzer.types'
import type { ShadeKey } from '../../types/designSystem'
import { generateScale } from '../../engine/color'
import { contrastRatio, describeHue, hexToOklch } from '../utils/colorConversion'
import { combineConfidence } from '../utils/confidenceCalculator'
import { clusterColors } from './colorCluster'
import { ACCENT_CHROMA, buildPalette, extractPalette } from './colorExtractor'
import { detectComponents, findRepeated } from './componentDetector'
import { analyzeLayout, spacingScale } from './layoutAnalyzer'
import { classifyStyle, computeStyleMetrics, styleExtrasFrom } from './styleClassifier'
import { buildLevels, estimateTypography } from './typographyEstimator'

export interface AnalyzeOptions {
  /** Raster pixels per original pixel, in (0, 1] */
  scale: number
  imageIndex?: number
  onProgress?: ProgressReporter
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

/**
 * Analyse one raster. Components run before layout because the layout step
 * uses detected regions (cards define columns, bars are masked out), so
 * progress is reported as colors → typography → components → layout → style
 * → done. All outputs are in original pixels (raster ÷ scale).
 */
export function analyzeRaster(raster: RasterImage, opts: AnalyzeOptions): ImageAnalysisResult {
  const { scale, imageIndex = 0, onProgress } = opts
  if (!(scale > 0 && scale <= 1)) throw new RangeError(`scale must be in (0, 1], got ${scale}`)
  if (raster.data.length !== raster.width * raster.height * 4) throw new RangeError('raster.data length does not match width × height × 4')
  const start = now()
  const report = (stage: Parameters<ProgressReporter>[0]['stage'], pct: number, message: string) => onProgress?.({ stage, pct, message })

  report('colors', 10, 'Sampling and clustering colours')
  const palette = extractPalette(raster)
  report('typography', 30, 'Measuring text lines')
  const typography = estimateTypography(raster, palette, scale)
  report('components', 50, 'Finding solid regions')
  const components = detectComponents(raster, palette, typography, scale, imageIndex)
  report('layout', 70, 'Reading columns and spacing')
  const layout = analyzeLayout(raster, palette, typography, components.regions, scale)
  report('style', 85, 'Scoring style categories')
  const metrics = computeStyleMetrics(palette, typography, layout, components)
  const style = classifyStyle(metrics, styleExtrasFrom(palette, typography, components))
  const result: ImageAnalysisResult = {
    imageWidth: Math.round(raster.width / scale),
    imageHeight: Math.round(raster.height / scale),
    analysisScale: scale,
    palette,
    typography,
    layout,
    components,
    style,
    insights: [],
    durationMs: 0,
  }
  result.insights = buildInsights(result)
  result.durationMs = Math.round(now() - start)
  report('done', 100, 'Analysis complete')
  return result
}

/** Convenience for the UI: an 11-step scale around any extracted colour */
export function generateShadesFor(hex: string): Record<ShadeKey, string> {
  return generateScale(hex)
}

const pct = (v: number) => `${(v * 100).toFixed(v >= 0.1 ? 0 : 1)}%`

/** Characteristics, consistency observations and improvement prompts derived from the measurements */
export function buildInsights(r: ImageAnalysisResult): Insight[] {
  const out: Insight[] = []
  const { palette, typography, layout, components, style } = r
  const accents = palette.colors.filter((c) => c.groups.includes('accent'))
  const primary = palette.colors.find((c) => c.suggestions.some((s) => s.role === 'primary')) ?? accents[0]
  const tone = palette.isDark ? 'Dark' : 'Light'
  if (palette.background) {
    const detail = accents.length === 0
      ? `Background ${palette.background} with no chromatic accent above 0.2% of pixels.`
      : accents.length === 1
        ? `Background ${palette.background} with a single ${describeHue(accents[0].hex)} accent (${accents[0].hex}) at ${pct(accents[0].share)} of pixels.`
        : `Background ${palette.background} with ${accents.length} accent colours, led by ${describeHue(primary!.hex)} ${primary!.hex} at ${pct(primary!.share)} of pixels.`
    out.push({ kind: 'characteristic', title: `${tone} interface, ${accents.length === 1 ? 'one accent' : `${accents.length} accents`}`, detail })
  }
  const second = style.ranked[1]
  out.push({
    kind: 'characteristic',
    title: `Reads as ${style.primary}`,
    detail: `${style.ranked[0].score}/100${second ? ` ahead of ${second.category} at ${second.score}` : ''}. ${style.ranked[0].explanation.slice(0, 3).join('; ') || 'No rule fired strongly'}.`,
  })
  if (typography.bodySizePx) {
    const headings = typography.levels.filter((l) => l.label !== 'body' && l.label !== 'caption')
    out.push({
      kind: 'characteristic',
      title: `Body text ≈ ${typography.bodySizePx}px`,
      detail: `${headings.length} heading level${headings.length === 1 ? '' : 's'} above body${style.metrics.typeHierarchyRatio ? `, largest ${style.metrics.typeHierarchyRatio}× body` : ''}; ${typography.lines.length} text lines measured.`,
    })
  }
  if (layout.container) {
    out.push({ kind: 'characteristic', title: `${layout.columns.count}-column content, ${layout.container.width}px wide`, detail: `Margins ${layout.margins.left}px / ${layout.margins.right}px${layout.columns.gutter ? `, gutter ≈ ${layout.columns.gutter}px` : ''}; ${layout.density} density at ${layout.regionsPerMegapixel} regions per megapixel.` })
  }

  const cardIds = new Set(components.regions.filter((c) => c.kind === 'card').map((c) => c.id))
  const repeatedCards = components.repeated.filter((p) => p.regionIds.some((id) => cardIds.has(id)))
  if (repeatedCards.length) {
    out.push({ kind: 'consistency', title: `${repeatedCards.length} repeated card size${repeatedCards.length === 1 ? '' : 's'}`, detail: repeatedCards.map((p) => `${p.width}×${p.height}px × ${p.count}`).join(', ') + '.' })
  } else if (components.repeated.length) {
    out.push({ kind: 'consistency', title: `${components.repeated.length} repeated region size${components.repeated.length === 1 ? '' : 's'}`, detail: components.repeated.slice(0, 3).map((p) => `${p.width}×${p.height}px × ${p.count}`).join(', ') + '.' })
  }
  const gaps = layout.verticalSpacing.values
  if (gaps.length >= 3) {
    const base = layout.verticalSpacing.base
    const onGrid = gaps.filter((g) => Math.abs(g - Math.round(g / base) * base) <= 1).length / gaps.length
    out.push({ kind: 'consistency', title: `${Math.round(onGrid * 100)}% of vertical gaps sit on a ${base}px grid`, detail: `${gaps.length} gaps measured; scale ${layout.verticalSpacing.scale.length ? layout.verticalSpacing.scale.join(', ') + 'px' : 'has no repeated value'}.` })
  }
  const neutralCount = palette.colors.filter((c) => c.groups.some((g) => g === 'neutral' || g === 'background' || g === 'surface' || g === 'text')).length
  out.push({ kind: 'consistency', title: `${neutralCount} distinct neutral${neutralCount === 1 ? '' : 's'}`, detail: neutralCount > 6 ? 'More than six greys usually means ad-hoc values rather than a ramp.' : 'A compact set of greys; map them to a neutral ramp.' })

  if (palette.background) {
    if (!palette.text) out.push({ kind: 'improvement', title: 'No text colour reaches 4.5:1', detail: `No low-chroma colour above 0.15% of pixels has 4.5:1 contrast against ${palette.background}. Check body text contrast.` })
    else {
      const cr = contrastRatio(palette.text, palette.background)
      if (cr < 4.5) out.push({ kind: 'improvement', title: `Text contrast ${cr.toFixed(1)}:1 is below 4.5:1`, detail: `${palette.text} on ${palette.background} fails WCAG AA for body text.` })
    }
  }
  const chromatic = palette.colors.filter((c) => hexToOklch(c.hex).c >= ACCENT_CHROMA).length
  if (chromatic > 8) out.push({ kind: 'improvement', title: `${chromatic} chromatic colours`, detail: 'More than eight saturated colours above 0.15% of pixels; consolidate into primary, secondary and status roles.' })
  const body = typography.levels.find((l) => l.label === 'body')
  if (!body || body.count < 3) out.push({ kind: 'improvement', title: 'No clear body text level', detail: body ? `Only ${body.count} lines share the most common size; the screenshot may be mostly headings or UI chrome.` : 'No text lines were measured, so type levels could not be derived.' })
  return out
}

function meanConfidence(list: Confidence[]): Confidence {
  return combineConfidence(list.map((c, i) => ({ score: c.score, reason: `Image ${i + 1}: ${c.label} (${c.score})` })))
}

/**
 * Merge several screenshots of one product. Colours are re-clustered from
 * every image's palette (counts are sampled pixels, so larger samples weigh
 * more); type levels are rebuilt from all lines; layout comes from the widest
 * image with spacing pooled; regions are concatenated with their imageIndex
 * and repeats recomputed; style is scored on mean metrics; confidences are
 * means. Edge information is gone after the fact, so the merged background is
 * chosen by share, while each image's own background keeps a background role
 * instead of being relabelled as text or surface.
 */
export function mergeAnalyses(results: ImageAnalysisResult[]): ImageAnalysisResult {
  if (!results.length) throw new RangeError('mergeAnalyses needs at least one result')
  if (results.length === 1) return results[0]
  const start = now()

  const bins = results.flatMap((r) => r.palette.colors.map((c) => ({ hex: c.hex, count: c.count })))
  const palette = buildPalette(clusterColors(bins), {
    sampled: results.reduce((n, r) => n + r.palette.sampledPixels, 0),
    distinctBins: results.reduce((n, r) => n + r.palette.distinctBins, 0),
    gradientLikely: results.some((r) => r.palette.gradientLikely),
    knownBackgrounds: results.map((r) => r.palette.background).filter((h): h is string => h !== null),
    knownSurfaces: results.map((r) => r.palette.surface).filter((h): h is string => h !== null),
  })
  palette.confidence = meanConfidence(results.map((r) => r.palette.confidence))

  const lines = results.flatMap((r) => r.typography.lines)
  const { levels, bodySizePx } = buildLevels(lines)
  const appearance = results.map((r) => r.typography.appearance).reduce((best, a) => (a.confidence > best.confidence ? a : best))
  const typography = { lines, levels, bodySizePx, appearance, confidence: meanConfidence(results.map((r) => r.typography.confidence)) }

  const widest = results.reduce((best, r) => (r.imageWidth > best.imageWidth ? r : best))
  const layout = {
    ...widest.layout,
    verticalSpacing: spacingScale(results.flatMap((r) => r.layout.verticalSpacing.values)),
    confidence: meanConfidence(results.map((r) => r.layout.confidence)),
  }

  const seen = new Set<string>()
  const regions = results.flatMap((r, i) => r.components.regions.map((reg) => {
    let id = reg.id
    if (seen.has(id)) id = `${reg.id}-m${i}`
    seen.add(id)
    return { ...reg, id }
  }))
  const components = { regions, repeated: findRepeated(regions), confidence: meanConfidence(results.map((r) => r.components.confidence)) }

  const metricsList = results.map((r) => r.style.metrics)
  const meanOf = (pick: (m: StyleMetrics) => number | null) => {
    const vals = metricsList.map(pick).filter((v): v is number => v !== null)
    return vals.length ? Math.round((vals.reduce((n, v) => n + v, 0) / vals.length) * 1000) / 1000 : null
  }
  const metrics: StyleMetrics = {
    colorDiversity: meanOf((m) => m.colorDiversity) ?? 0,
    whitespaceRatio: meanOf((m) => m.whitespaceRatio) ?? 0,
    contrast: meanOf((m) => m.contrast),
    borderUsage: meanOf((m) => m.borderUsage) ?? 0,
    cornerRadius: meanOf((m) => m.cornerRadius),
    typeHierarchyRatio: meanOf((m) => m.typeHierarchyRatio),
    regionsPerMegapixel: meanOf((m) => m.regionsPerMegapixel) ?? 0,
    isDark: metricsList.filter((m) => m.isDark).length * 2 > metricsList.length,
    accentChroma: meanOf((m) => m.accentChroma) ?? 0,
  }
  const style = classifyStyle(metrics, styleExtrasFrom(palette, typography, components))
  style.confidence = meanConfidence(results.map((r) => r.style.confidence))

  const merged: ImageAnalysisResult = {
    imageWidth: Math.max(...results.map((r) => r.imageWidth)),
    imageHeight: Math.max(...results.map((r) => r.imageHeight)),
    analysisScale: Math.min(...results.map((r) => r.analysisScale)),
    palette,
    typography,
    layout,
    components,
    style,
    insights: [],
    durationMs: 0,
  }
  merged.insights = buildInsights(merged)
  merged.durationMs = results.reduce((n, r) => n + r.durationMs, 0) + Math.round(now() - start)
  return merged
}
