/**
 * Turns an analysis (plus the user's corrections) into a design system through
 * the same deterministic generator the Generate page uses, then overrides the
 * parts the reference actually measured: base type size, spacing scale, radius
 * and real font families when a website exposed them.
 */
import type { Density, DesignStyle, DesignSystem, FontChoice, GeneratorInput, ThemePreference, TypographyPreference } from '../types/designSystem'
import { generateDesignSystem } from '../engine/generator'
import { FONT_LIBRARY, fontByName, rescaleTypography } from '../engine/typography'
import { hexToOklch, isValidHex, normalizeHex } from '../engine/color'
import type { AnalysisRecord, StyleCategory } from './types/analyzer.types'
import { byRole, effectiveColors } from './effective'

export interface GenerationMapping {
  name: string
  primary: string
  secondary: string | null
  style: DesignStyle
  typography: TypographyPreference
  density: Density
  themePreference: ThemePreference
  /** Measured body size in px, applied after generation */
  baseSize: number | null
  /** Measured spacing scale in px, applied when it has at least 6 steps */
  spacing: number[] | null
  /** Measured median radius in px; shifts the style's radius scale */
  radius: number | null
  /** Real families from a website inspection or manual entry */
  headingFont: string | null
  bodyFont: string | null
  notes: string[]
}

const STYLE_MAP: Record<StyleCategory, DesignStyle> = { minimal: 'minimal', modern: 'modern', enterprise: 'corporate', editorial: 'editorial', corporate: 'corporate', playful: 'playful', luxury: 'editorial', technical: 'minimal', dashboard: 'modern' }

/** First proposal from the data; the user edits it in the comparison dialog */
export function proposeMapping(r: AnalysisRecord): GenerationMapping {
  const notes: string[] = []
  const res = r.result
  const colors = res ? effectiveColors(res.palette.colors, r.edits) : []
  let primary = byRole(colors, 'primary')?.hex ?? null
  let secondary = byRole(colors, 'secondary')?.hex ?? null
  let headingFont: string | null = null, bodyFont: string | null = null
  if (r.website) {
    const chromatic = r.website.colors.map((c) => c.value).filter((v) => isValidHex(v) && hexToOklch(v).c > 0.08)
    if (!primary) primary = r.website.themeColor && isValidHex(r.website.themeColor) ? r.website.themeColor : chromatic[0] ?? null
    if (!secondary && chromatic[1]) secondary = chromatic[1]
    const fams = r.website.fontFamilies.map((f) => f.value).filter((f) => !/^(sans-serif|serif|monospace|system-ui|-apple-system|blinkmacsystemfont|segoe ui|roboto|arial|helvetica( neue)?|ui-sans-serif|ui-serif|ui-monospace)$/i.test(f))
    headingFont = fams[0] ?? null
    bodyFont = fams[1] ?? fams[0] ?? null
    if (fams.length) notes.push(`Font families read from the site's CSS: ${fams.slice(0, 3).join(', ')}.`)
  }
  if (r.manual) {
    if (isValidHex(r.manual.primary)) primary = normalizeHex(r.manual.primary)
    if (r.manual.secondary && isValidHex(r.manual.secondary)) secondary = normalizeHex(r.manual.secondary)
    headingFont = r.manual.headingFont || headingFont
    bodyFont = r.manual.bodyFont || bodyFont
  }
  if (!primary) {
    primary = '#6d28d9'
    notes.push('No confident primary colour was found; a default violet is used. Pick one from the palette before saving.')
  }
  const styleCat = res?.style.primary ?? 'modern'
  const style = STYLE_MAP[styleCat]
  const appearance = res?.typography.appearance.family ?? 'unknown'
  const typography: TypographyPreference = appearance === 'serif' ? 'editorial-serif' : appearance === 'monospace' || styleCat === 'technical' ? 'technical-mono' : style === 'modern' || style === 'playful' ? 'geometric-sans' : 'neutral-sans'
  const density: Density = res?.layout.density ?? 'comfortable'
  const isDark = res?.palette.isDark ?? false
  const body = r.edits.typographyBodyPx ?? res?.typography.bodySizePx ?? null
  const rawScale = r.edits.layout.verticalSpacing?.scale ?? res?.layout.verticalSpacing.scale ?? null
  // Measured gaps cluster (80, 84, 88 …); a usable scale needs distinct steps, so merge values within 15% of the previous step
  const spacingScale = rawScale ? rawScale.slice().sort((a, b) => a - b).filter((v, i, arr) => i === 0 || v > arr[i - 1] * 1.15) : null
  if (rawScale && spacingScale && spacingScale.length < 6 && rawScale.length >= 6) notes.push('Measured spacing collapsed to fewer than 6 distinct steps, so the generator keeps its 4px scale.')
  const radius = res?.style.metrics.cornerRadius ?? null
  if (res && res.typography.confidence.label === 'low') notes.push('Typography estimates are low confidence; the base size is applied only if you keep it.')
  return {
    name: r.name || 'Analysed system',
    primary: normalizeHex(primary),
    secondary: secondary ? normalizeHex(secondary) : null,
    style, typography, density,
    themePreference: isDark ? 'both' : 'both',
    baseSize: body && body >= 12 && body <= 20 ? Math.round(body) : null,
    spacing: spacingScale && spacingScale.length >= 6 ? spacingScale.slice(0, 12) : null,
    radius: radius !== null ? Math.round(radius) : null,
    headingFont, bodyFont, notes,
  }
}

function fontChoice(name: string | null, fallback: FontChoice): FontChoice {
  if (!name) return fallback
  const known = FONT_LIBRARY.find((f) => f.family.toLowerCase() === name.toLowerCase())
  if (known) return known
  // A family the library does not know still becomes a valid stack with a system fallback
  const serifish = /serif|garamond|georgia|times|playfair|merriweather/i.test(name) && !/sans/i.test(name)
  const mono = /mono|code|courier|consolas/i.test(name)
  return { family: name, stack: `"${name}", ${mono ? 'ui-monospace, monospace' : serifish ? 'ui-serif, Georgia, serif' : 'ui-sans-serif, system-ui, sans-serif'}`, category: mono ? 'monospace' : serifish ? 'serif' : 'sans-serif' }
}

export function buildSystemFromMapping(r: AnalysisRecord, m: GenerationMapping, isDark: boolean): DesignSystem {
  const input: GeneratorInput = {
    mode: r.sourceType === 'website' ? 'url' : 'screenshot',
    brandName: m.name,
    prompt: `Generated from ${r.sourceType} analysis "${r.name}".`,
    primaryColor: m.primary,
    secondaryColor: m.secondary ?? undefined,
    category: 'saas',
    style: m.style,
    typography: m.typography,
    density: m.density,
    accessibility: 'aa',
    themePreference: m.themePreference,
    reference: r.sourceLabel,
  }
  let ds = generateDesignSystem(input)
  if (m.baseSize) ds = { ...ds, typography: rescaleTypography(ds.typography, m.baseSize, ds.typography.scaleRatio) }
  if (m.headingFont || m.bodyFont) {
    ds = { ...ds, typography: { ...ds.typography, heading: fontChoice(m.headingFont, ds.typography.heading), body: fontChoice(m.bodyFont, ds.typography.body) } }
  }
  if (m.spacing && m.spacing.length >= 6) {
    const values = [...new Set(m.spacing.map((v) => Math.max(2, Math.round(v / 2) * 2)))].sort((a, b) => a - b)
    ds = { ...ds, spacing: values.map((v) => ({ id: `space-${v}`, name: String(v / 4).replace(/\.0$/, ''), value: v })) }
  }
  if (m.radius !== null) {
    // Shift the style's radius scale so its "md" step matches the measured radius; keep none and full fixed
    const md = ds.radius.find((x) => x.id === 'md')?.value ?? 8
    const delta = m.radius - md
    ds = { ...ds, radius: ds.radius.map((x) => (x.id === 'none' || x.id === 'full' ? x : { ...x, value: Math.max(0, Math.round(x.value + delta)) })) }
  }
  if (isDark) ds = { ...ds, activeThemeId: ds.themes.find((t) => t.mode === 'dark')?.id ?? ds.activeThemeId }
  ds.name = m.name
  ds.description = `Generated from the ${r.sourceType} analysis "${r.name}" (${r.sourceLabel}). Review colours and type against the reference before shipping.`
  ds.source = { kind: 'analysis', analysisId: r.id, reference: r.sourceLabel, createdAt: new Date().toISOString() }
  return ds
}

export { fontByName }
