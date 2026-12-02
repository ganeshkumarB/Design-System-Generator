/**
 * Style classification from measured metrics. Each category is scored by
 * explicit additive rules and every rule that fires is explained, so the UI
 * can show why a screenshot "reads as enterprise". The categories are not
 * exclusive; the ranking is a description, not a verdict.
 */
import type { ComponentAnalysis, LayoutAnalysis, PaletteAnalysis, StyleAnalysis, StyleCategory, StyleMetrics, StyleScore, TypographyAnalysis } from '../types/analyzer.types'
import { contrastRatio, hexToOklch, oklabDistance } from '../utils/colorConversion'
import { combineConfidence, ramp } from '../utils/confidenceCalculator'

/**
 * Signals the style rules need that StyleMetrics does not carry. Optional so
 * `classifyStyle(metrics)` still works with metrics alone.
 */
export interface StyleExtras {
  /** Number of repeated patterns whose regions are cards */
  repeatedCards?: number
  appearance?: TypographyAnalysis['appearance']['family']
  /** OKLCH hue of the suggested primary colour */
  primaryHue?: number | null
}

const median = (values: number[]) => {
  if (!values.length) return null
  const s = values.slice().sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * Metrics as typed on StyleMetrics. whitespaceRatio is the share of pixels in
 * palette colours within 0.03 OKLab of the background (the background cluster
 * already absorbed anything closer than 0.045, so this is usually its share).
 */
export function computeStyleMetrics(palette: PaletteAnalysis, typography: TypographyAnalysis, layout: LayoutAnalysis, components: ComponentAnalysis): StyleMetrics {
  const bg = palette.background
  const whitespaceRatio = bg ? palette.colors.filter((c) => oklabDistance(c.hex, bg) <= 0.03).reduce((n, c) => n + c.share, 0) : 0
  const regions = components.regions
  const radii = regions.filter((r) => ['card', 'button', 'input'].includes(r.kind) && r.borderRadius !== null).map((r) => r.borderRadius as number)
  const body = typography.bodySizePx
  const largest = typography.levels.reduce((n, l) => Math.max(n, l.fontSizePx), 0)
  const accentChroma = palette.accents.length ? palette.accents.reduce((n, h) => n + hexToOklch(h).c, 0) / palette.accents.length : 0
  return {
    colorDiversity: palette.colors.filter((c) => c.share > 0.01).length,
    whitespaceRatio: Math.round(whitespaceRatio * 1000) / 1000,
    contrast: bg && palette.text ? Math.round(contrastRatio(palette.text, bg) * 100) / 100 : null,
    borderUsage: regions.length ? Math.round((regions.filter((r) => r.hasBorder).length / regions.length) * 100) / 100 : 0,
    cornerRadius: median(radii),
    typeHierarchyRatio: body && largest ? Math.round((largest / body) * 100) / 100 : null,
    regionsPerMegapixel: layout.regionsPerMegapixel,
    isDark: palette.isDark,
    accentChroma: Math.round(accentChroma * 1000) / 1000,
  }
}

/** The extras the orchestrator derives from the other analyses */
export function styleExtrasFrom(palette: PaletteAnalysis, typography: TypographyAnalysis, components: ComponentAnalysis): StyleExtras {
  const cardIds = new Set(components.regions.filter((r) => r.kind === 'card').map((r) => r.id))
  const primary = palette.colors.find((c) => c.suggestions.some((s) => s.role === 'primary'))
  return {
    repeatedCards: components.repeated.filter((p) => p.regionIds.some((id) => cardIds.has(id))).length,
    appearance: typography.appearance.family,
    primaryHue: primary ? hexToOklch(primary.hex).h : null,
  }
}

interface Rule { points: number; when: boolean; why: string }

const CATEGORIES: StyleCategory[] = ['minimal', 'modern', 'enterprise', 'dashboard', 'editorial', 'corporate', 'playful', 'luxury', 'technical']

/**
 * Score every category 0–100. Rules are additive and each one that fires is
 * explained; a category's raw total is normalised by its maximum so categories
 * with fewer rules are not penalised. `cornerRadius` null (no rounded corner
 * read) counts as 0 for "≤" rules and does not satisfy "≥" or range rules.
 * Confidence comes from the margin between first and second place
 * (5–30 points) and from how many metrics were available.
 */
export function classifyStyle(metrics: StyleMetrics, extras: StyleExtras = {}): StyleAnalysis {
  const m = metrics
  const radius = m.cornerRadius
  const radiusAtMost = (v: number) => (radius ?? 0) <= v
  const radiusAtLeast = (v: number) => radius !== null && radius >= v
  const radiusBetween = (lo: number, hi: number) => radius !== null && radius >= lo && radius <= hi
  const hier = m.typeHierarchyRatio
  const blueish = extras.primaryHue !== null && extras.primaryHue !== undefined && extras.primaryHue >= 215 && extras.primaryHue <= 290
  const f = (v: number) => v.toFixed(2)

  const rules: Record<StyleCategory, Rule[]> = {
    minimal: [
      { points: 30, when: m.whitespaceRatio >= 0.6, why: `Whitespace ${f(m.whitespaceRatio)} ≥ 0.6` },
      { points: 25, when: m.colorDiversity <= 5, why: `${m.colorDiversity} colours above 1% (≤ 5)` },
      { points: 15, when: m.borderUsage <= 0.3, why: `Border usage ${f(m.borderUsage)} ≤ 0.3` },
      { points: 15, when: radiusAtMost(8), why: `Corner radius ${radius ?? 0}px ≤ 8` },
      { points: 15, when: m.accentChroma <= 0.12, why: `Accent chroma ${f(m.accentChroma)} ≤ 0.12` },
    ],
    modern: [
      { points: 30, when: radiusBetween(8, 16), why: `Corner radius ${radius}px in 8–16` },
      { points: 25, when: m.accentChroma >= 0.1 && m.accentChroma <= 0.2, why: `Accent chroma ${f(m.accentChroma)} in 0.1–0.2` },
      { points: 20, when: m.whitespaceRatio >= 0.4 && m.whitespaceRatio <= 0.7, why: `Whitespace ${f(m.whitespaceRatio)} in 0.4–0.7` },
      { points: 15, when: hier !== null && hier >= 1.8, why: `Type hierarchy ${hier} ≥ 1.8` },
    ],
    enterprise: [
      { points: 30, when: m.borderUsage >= 0.4, why: `Border usage ${f(m.borderUsage)} ≥ 0.4` },
      { points: 25, when: m.regionsPerMegapixel >= 15, why: `${m.regionsPerMegapixel} regions/Mpx ≥ 15` },
      { points: 15, when: m.colorDiversity >= 4 && m.colorDiversity <= 8, why: `${m.colorDiversity} colours above 1% (4–8)` },
      { points: 10, when: !m.isDark, why: 'Light interface' },
      { points: 10, when: radiusAtMost(8), why: `Corner radius ${radius ?? 0}px ≤ 8` },
    ],
    dashboard: [
      { points: 35, when: m.regionsPerMegapixel >= 20, why: `${m.regionsPerMegapixel} regions/Mpx ≥ 20` },
      { points: 25, when: (extras.repeatedCards ?? 0) > 0, why: `${extras.repeatedCards} repeated card size${extras.repeatedCards === 1 ? '' : 's'}` },
      { points: 10, when: m.isDark, why: 'Dark interface' },
      { points: 10, when: hier !== null && hier <= 1.6, why: `Flat type hierarchy ${hier} ≤ 1.6` },
    ],
    editorial: [
      { points: 40, when: extras.appearance === 'serif', why: 'Serif-like strokes' },
      { points: 25, when: hier !== null && hier >= 2.5, why: `Type hierarchy ${hier} ≥ 2.5` },
      { points: 15, when: m.whitespaceRatio >= 0.55, why: `Whitespace ${f(m.whitespaceRatio)} ≥ 0.55` },
      { points: 10, when: m.colorDiversity <= 4, why: `${m.colorDiversity} colours above 1% (≤ 4)` },
    ],
    corporate: [
      { points: 30, when: m.accentChroma <= 0.12 && blueish, why: `Restrained accent chroma ${f(m.accentChroma)} with a blue primary` },
      { points: 20, when: radiusAtMost(6), why: `Corner radius ${radius ?? 0}px ≤ 6` },
      { points: 15, when: m.borderUsage >= 0.3, why: `Border usage ${f(m.borderUsage)} ≥ 0.3` },
      { points: 15, when: m.whitespaceRatio >= 0.35 && m.whitespaceRatio <= 0.6, why: `Whitespace ${f(m.whitespaceRatio)} in 0.35–0.6` },
    ],
    playful: [
      { points: 35, when: radiusAtLeast(16), why: `Corner radius ${radius}px ≥ 16` },
      { points: 30, when: m.accentChroma >= 0.18, why: `Vivid accent chroma ${f(m.accentChroma)} ≥ 0.18` },
      { points: 20, when: m.colorDiversity >= 6, why: `${m.colorDiversity} colours above 1% (≥ 6)` },
    ],
    luxury: [
      { points: 25, when: m.isDark, why: 'Dark interface' },
      { points: 20, when: m.colorDiversity <= 4, why: `${m.colorDiversity} colours above 1% (≤ 4)` },
      { points: 20, when: m.whitespaceRatio >= 0.6, why: `Whitespace ${f(m.whitespaceRatio)} ≥ 0.6` },
      { points: 20, when: extras.appearance === 'serif', why: 'Serif-like strokes' },
      { points: 10, when: m.accentChroma <= 0.12, why: `Low accent chroma ${f(m.accentChroma)}` },
    ],
    technical: [
      { points: 35, when: extras.appearance === 'monospace', why: 'Monospace-like strokes' },
      { points: 20, when: m.isDark, why: 'Dark interface' },
      { points: 15, when: m.regionsPerMegapixel >= 15, why: `${m.regionsPerMegapixel} regions/Mpx ≥ 15` },
      { points: 10, when: m.colorDiversity <= 5, why: `${m.colorDiversity} colours above 1% (≤ 5)` },
      { points: 10, when: radiusAtMost(6), why: `Corner radius ${radius ?? 0}px ≤ 6` },
    ],
  }

  const ranked: StyleScore[] = CATEGORIES.map((category) => {
    const list = rules[category]
    const max = list.reduce((n, r) => n + r.points, 0)
    const fired = list.filter((r) => r.when)
    const raw = fired.reduce((n, r) => n + r.points, 0)
    return { category, score: Math.round((raw / max) * 100), explanation: fired.map((r) => `+${r.points} ${r.why}`) }
  })
  ranked.sort((a, b) => b.score - a.score || CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category))
  const margin = ranked.length > 1 ? ranked[0].score - ranked[1].score : ranked[0]?.score ?? 0
  const available = [m.contrast !== null, m.cornerRadius !== null, m.typeHierarchyRatio !== null, m.regionsPerMegapixel > 0, m.colorDiversity > 0].filter(Boolean).length
  const confidence = combineConfidence([
    { score: ramp(margin, 5, 30), reason: `${ranked[0].category} leads ${ranked[1]?.category ?? 'nothing'} by ${margin} points` },
    { score: available / 5, reason: `${available} of 5 style metrics available` },
  ])
  return { metrics, ranked, primary: ranked[0].category, confidence }
}
