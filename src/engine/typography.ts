import type { Density, DesignStyle, FontChoice, ProductCategory, TypeStyle, Typography, TypographyPreference } from '../types/designSystem'
import { applyPreset, presetFor } from './typeScale'

/** Curated, freely available families. Stacks always end in a system fallback so the app works offline. */
export const FONT_LIBRARY: FontChoice[] = [
  { family: 'Inter', stack: '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif', googleQuery: 'Inter:wght@400;500;600;700;800', category: 'sans-serif' },
  { family: 'Manrope', stack: '"Manrope", ui-sans-serif, system-ui, sans-serif', googleQuery: 'Manrope:wght@400;500;600;700;800', category: 'sans-serif' },
  { family: 'DM Sans', stack: '"DM Sans", ui-sans-serif, system-ui, sans-serif', googleQuery: 'DM+Sans:wght@400;500;600;700', category: 'sans-serif' },
  { family: 'Plus Jakarta Sans', stack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif', googleQuery: 'Plus+Jakarta+Sans:wght@400;500;600;700;800', category: 'sans-serif' },
  { family: 'Space Grotesk', stack: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif', googleQuery: 'Space+Grotesk:wght@400;500;600;700', category: 'sans-serif' },
  { family: 'IBM Plex Sans', stack: '"IBM Plex Sans", ui-sans-serif, system-ui, sans-serif', googleQuery: 'IBM+Plex+Sans:wght@400;500;600;700', category: 'sans-serif' },
  { family: 'Source Sans 3', stack: '"Source Sans 3", ui-sans-serif, system-ui, sans-serif', googleQuery: 'Source+Sans+3:wght@400;500;600;700', category: 'sans-serif' },
  { family: 'Nunito Sans', stack: '"Nunito Sans", ui-sans-serif, system-ui, sans-serif', googleQuery: 'Nunito+Sans:wght@400;500;600;700;800', category: 'sans-serif' },
  { family: 'Work Sans', stack: '"Work Sans", ui-sans-serif, system-ui, sans-serif', googleQuery: 'Work+Sans:wght@400;500;600;700', category: 'sans-serif' },
  { family: 'Outfit', stack: '"Outfit", ui-sans-serif, system-ui, sans-serif', googleQuery: 'Outfit:wght@400;500;600;700', category: 'display' },
  { family: 'Fraunces', stack: '"Fraunces", ui-serif, Georgia, "Times New Roman", serif', googleQuery: 'Fraunces:wght@400;500;600;700', category: 'serif' },
  { family: 'Source Serif 4', stack: '"Source Serif 4", ui-serif, Georgia, serif', googleQuery: 'Source+Serif+4:wght@400;500;600;700', category: 'serif' },
  { family: 'Lora', stack: '"Lora", ui-serif, Georgia, serif', googleQuery: 'Lora:wght@400;500;600;700', category: 'serif' },
  { family: 'Playfair Display', stack: '"Playfair Display", ui-serif, Georgia, serif', googleQuery: 'Playfair+Display:wght@400;500;600;700', category: 'serif' },
  { family: 'Newsreader', stack: '"Newsreader", ui-serif, Georgia, serif', googleQuery: 'Newsreader:wght@400;500;600;700', category: 'serif' },
  { family: 'JetBrains Mono', stack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', googleQuery: 'JetBrains+Mono:wght@400;500;600;700', category: 'monospace' },
  { family: 'IBM Plex Mono', stack: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace', googleQuery: 'IBM+Plex+Mono:wght@400;500;600;700', category: 'monospace' },
  { family: 'Fira Code', stack: '"Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace', googleQuery: 'Fira+Code:wght@400;500;600;700', category: 'monospace' },
  { family: 'Space Mono', stack: '"Space Mono", ui-monospace, SFMono-Regular, Menlo, monospace', googleQuery: 'Space+Mono:wght@400;700', category: 'monospace' },
  { family: 'System UI', stack: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', category: 'sans-serif' },
  { family: 'Georgia', stack: 'Georgia, "Times New Roman", Times, serif', category: 'serif' },
  { family: 'System Mono', stack: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace', category: 'monospace' },
]

export const FONT_WEIGHTS = [300, 400, 500, 600, 700, 800] as const

export function fontByName(family: string): FontChoice {
  return FONT_LIBRARY.find((f) => f.family === family) ?? FONT_LIBRARY[0]
}

const PREFERENCE_FONTS: Record<TypographyPreference, { heading: string; body: string; mono: string }> = {
  'neutral-sans': { heading: 'Inter', body: 'Inter', mono: 'JetBrains Mono' },
  'geometric-sans': { heading: 'Manrope', body: 'DM Sans', mono: 'JetBrains Mono' },
  'humanist-sans': { heading: 'Source Sans 3', body: 'Source Sans 3', mono: 'IBM Plex Mono' },
  'editorial-serif': { heading: 'Fraunces', body: 'Inter', mono: 'IBM Plex Mono' },
  'technical-mono': { heading: 'Space Grotesk', body: 'IBM Plex Sans', mono: 'IBM Plex Mono' },
}

const STYLE_RATIO: Record<DesignStyle, number> = {
  minimal: 1.2,
  corporate: 1.2,
  modern: 1.25,
  bold: 1.333,
  playful: 1.25,
  editorial: 1.333,
}

/** Heading voice per style: light editorial serifs, heavy tight bold headlines */
const STYLE_HEADINGS: Record<DesignStyle, { weight: number; tracking: number }> = {
  minimal: { weight: -100, tracking: 0 },
  corporate: { weight: 0, tracking: 0 },
  modern: { weight: 0, tracking: 0 },
  bold: { weight: 200, tracking: -0.01 },
  playful: { weight: 100, tracking: 0 },
  editorial: { weight: -200, tracking: 0.005 },
}

/** The typeface pairing each style suggests; picking a style moves the pairing with it until the user chooses their own */
export const STYLE_TYPOGRAPHY: Record<DesignStyle, TypographyPreference> = {
  minimal: 'neutral-sans',
  corporate: 'humanist-sans',
  modern: 'neutral-sans',
  bold: 'technical-mono',
  playful: 'geometric-sans',
  editorial: 'editorial-serif',
}

const DENSITY_BASE: Record<Density, number> = { compact: 14, comfortable: 16, spacious: 16 }

export interface TypeStep {
  id: string
  name: string
  font: 'heading' | 'body' | 'mono'
  step: number
  weight: number
  lineHeight: number
  letterSpacing: number
  textTransform?: 'none' | 'uppercase'
}

/** The fixed ten roles the spec requires; sizes are derived from base × ratio^step */
export const TYPE_STEPS: TypeStep[] = [
  { id: 'display', name: 'Display', font: 'heading', step: 6, weight: 700, lineHeight: 1.05, letterSpacing: -0.025 },
  { id: 'h1', name: 'Heading 1', font: 'heading', step: 5, weight: 700, lineHeight: 1.1, letterSpacing: -0.02 },
  { id: 'h2', name: 'Heading 2', font: 'heading', step: 4, weight: 600, lineHeight: 1.15, letterSpacing: -0.015 },
  { id: 'h3', name: 'Heading 3', font: 'heading', step: 3, weight: 600, lineHeight: 1.25, letterSpacing: -0.01 },
  { id: 'h4', name: 'Heading 4', font: 'heading', step: 2, weight: 600, lineHeight: 1.3, letterSpacing: -0.005 },
  { id: 'body-lg', name: 'Body Large', font: 'body', step: 1, weight: 400, lineHeight: 1.6, letterSpacing: 0 },
  { id: 'body', name: 'Body', font: 'body', step: 0, weight: 400, lineHeight: 1.5, letterSpacing: 0 },
  { id: 'body-sm', name: 'Body Small', font: 'body', step: -1, weight: 400, lineHeight: 1.5, letterSpacing: 0 },
  { id: 'caption', name: 'Caption', font: 'body', step: -2, weight: 400, lineHeight: 1.4, letterSpacing: 0.01 },
  { id: 'label', name: 'Label', font: 'body', step: -1, weight: 500, lineHeight: 1.2, letterSpacing: 0.01 },
]

export function sizeForStep(base: number, ratio: number, step: number): number {
  const raw = base * Math.pow(ratio, step)
  // Keep small sizes precise (never below 11px), round large ones to even pixels for cleaner line boxes
  if (raw >= 24) return Math.round(raw / 2) * 2
  return Math.max(step <= -2 ? 11 : step < 0 ? 12 : 11, Math.round(raw))
}

export function buildTypeStyles(base: number, ratio: number, density: Density, style: DesignStyle): TypeStyle[] {
  const lhAdjust = density === 'compact' ? -0.05 : density === 'spacious' ? 0.1 : 0
  const { weight: headingWeightAdjust, tracking } = STYLE_HEADINGS[style]
  return TYPE_STEPS.map((s) => ({
    id: s.id,
    name: s.name,
    font: s.font,
    fontSize: sizeForStep(base, ratio, s.step),
    fontWeight: s.font === 'heading' ? Math.min(800, Math.max(400, s.weight + headingWeightAdjust)) : s.weight,
    lineHeight: Number((s.lineHeight + (s.step <= 1 ? lhAdjust : 0)).toFixed(2)),
    letterSpacing: s.font === 'heading' ? Number((s.letterSpacing + tracking).toFixed(3)) : s.letterSpacing,
    textTransform: s.textTransform,
  }))
}

/**
 * Typography for a new system. With a product type the sizes come from a preset (density picks the base,
 * product type picks the scale) and line boxes snap to 4px; without one, the original modular scale is kept.
 */
export function generateTypography(pref: TypographyPreference, style: DesignStyle, density: Density, category?: ProductCategory): Typography {
  const fonts = PREFERENCE_FONTS[pref]
  const baseSize = DENSITY_BASE[density]
  const scaleRatio = STYLE_RATIO[style]
  const legacy: Typography = {
    heading: fontByName(fonts.heading),
    body: fontByName(fonts.body),
    mono: fontByName(fonts.mono),
    baseSize,
    scaleRatio,
    styles: buildTypeStyles(baseSize, scaleRatio, density, style),
  }
  if (!category) return legacy
  const preset = presetFor(category, density)
  // Tighter headings on small screens: a major second for product scales, a step below the ratio for expressive ones
  const mobileRatio = preset === 'expressive' ? Math.max(1.125, Number((scaleRatio - 0.075).toFixed(3))) : 1.125
  return applyPreset({ ...legacy, mobileRatio }, preset)
}

/** Recompute sizes after base or ratio changes while keeping per-style edits to weight/leading */
export function rescaleTypography(t: Typography, baseSize: number, scaleRatio: number): Typography {
  const styles = t.styles.map((s) => {
    const step = TYPE_STEPS.find((d) => d.id === s.id)?.step
    return step === undefined ? s : { ...s, fontSize: sizeForStep(baseSize, scaleRatio, step) }
  })
  return { ...t, baseSize, scaleRatio, styles }
}

export const SCALE_RATIOS: { value: number; label: string }[] = [
  { value: 1.125, label: 'Major second · 1.125' },
  { value: 1.2, label: 'Minor third · 1.200' },
  { value: 1.25, label: 'Major third · 1.250' },
  { value: 1.333, label: 'Perfect fourth · 1.333' },
  { value: 1.414, label: 'Augmented fourth · 1.414' },
  { value: 1.5, label: 'Perfect fifth · 1.500' },
]
