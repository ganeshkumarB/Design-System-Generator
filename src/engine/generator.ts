import type { ColorFamily, DesignStyle, DesignSystem, GeneratorInput, ProductCategory } from '../types/designSystem'
import { adjustChroma, generateNeutralScale, generateScale, hexToOklch, makeColor, normalizeHex, rotateHue } from './color'
import { generateGuidelines } from './guidelines'
import { generateTheme } from './themes'
import { generateLayout, generateRadius, generateShadows, generateSpacing } from './tokens'
import { generateTypography } from './typography'
import { newId } from '../utils/id'
import { CATEGORIES, STYLES } from './options'

export { CATEGORIES, STYLES, TYPOGRAPHY_PREFS, DENSITIES, EXAMPLE_PROMPTS } from './options'

export const DEFAULT_INPUT: GeneratorInput = {
  mode: 'prompt',
  brandName: '',
  prompt: '',
  primaryColor: '#6d28d9',
  category: 'saas',
  style: 'modern',
  typography: 'neutral-sans',
  density: 'comfortable',
  accessibility: 'aa',
  themePreference: 'both',
}

/* ---------------------------------------------------------------- colours */

const SECONDARY_SHIFT: Record<DesignStyle, { hue: number; chroma: number }> = {
  minimal: { hue: 30, chroma: 0.6 },
  corporate: { hue: 40, chroma: 0.7 },
  modern: { hue: 60, chroma: 0.85 },
  bold: { hue: 180, chroma: 1 },
  playful: { hue: 120, chroma: 1 },
  editorial: { hue: 200, chroma: 0.6 },
}

const NEUTRAL_TINT: Record<ProductCategory, number> = {
  saas: 0.01,
  fintech: 0.007,
  healthcare: 0.008,
  ecommerce: 0.012,
  'developer-tools': 0.005,
  education: 0.012,
  media: 0.003,
  productivity: 0.01,
  consumer: 0.014,
}

const STATUS_CHROMA: Record<DesignStyle, number> = {
  minimal: 0.12, corporate: 0.13, modern: 0.15, bold: 0.19, playful: 0.18, editorial: 0.11,
}

const STATUS_HUES = { success: 150, warning: 70, error: 25, info: 250 }

function hueDistance(a: number, b: number) {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/** Keep status hues legible against the brand: nudge any that sit on top of the primary hue */
function statusHue(target: number, primaryHue: number): number {
  if (hueDistance(target, primaryHue) >= 18) return target
  const dir = ((target - primaryHue + 540) % 360) - 180 >= 0 ? 1 : -1
  return (target + dir * 22 + 360) % 360
}

export function derivePalette(input: GeneratorInput): ColorFamily[] {
  const primaryHex = normalizeHex(input.primaryColor)
  const primary = hexToOklch(primaryHex)
  const shift = SECONDARY_SHIFT[input.style]
  const secondaryHex = input.secondaryColor && input.secondaryColor.trim()
    ? normalizeHex(input.secondaryColor)
    : adjustChroma(rotateHue(primaryHex, shift.hue), shift.chroma)
  const chroma = STATUS_CHROMA[input.style]
  const status = (hue: number) => makeColor(0.62, chroma, statusHue(hue, primary.h))

  const families: ColorFamily[] = [
    { id: 'primary', name: 'Primary', role: 'primary', base: primaryHex, scale: generateScale(primaryHex), removable: false },
    { id: 'secondary', name: 'Secondary', role: 'secondary', base: secondaryHex, scale: generateScale(secondaryHex), removable: false },
    { id: 'neutral', name: 'Neutral', role: 'neutral', base: '', scale: generateNeutralScale(primary.h, NEUTRAL_TINT[input.category]), removable: false },
    { id: 'success', name: 'Success', role: 'success', base: status(STATUS_HUES.success), scale: generateScale(status(STATUS_HUES.success)), removable: false },
    { id: 'warning', name: 'Warning', role: 'warning', base: status(STATUS_HUES.warning), scale: generateScale(status(STATUS_HUES.warning)), removable: false },
    { id: 'error', name: 'Error', role: 'error', base: status(STATUS_HUES.error), scale: generateScale(status(STATUS_HUES.error)), removable: false },
    { id: 'info', name: 'Info', role: 'info', base: status(STATUS_HUES.info), scale: generateScale(status(STATUS_HUES.info)), removable: false },
  ]
  return families.map((f) => ({ ...f, base: f.base || f.scale['500'] }))
}

/* ---------------------------------------------------------------- system */

export function systemNameFromInput(input: GeneratorInput): string {
  if (input.brandName.trim()) return input.brandName.trim()
  const cat = CATEGORIES.find((c) => c.id === input.category)?.name ?? 'Product'
  const style = STYLES.find((s) => s.id === input.style)?.name ?? ''
  return `${style} ${cat}`.trim()
}

export function generateDesignSystem(input: GeneratorInput, existing?: Pick<DesignSystem, 'id' | 'name' | 'createdAt' | 'version'>): DesignSystem {
  const colors = derivePalette(input)
  const neutral = colors.find((c) => c.role === 'neutral')!
  const now = new Date().toISOString()
  const themes = [generateTheme('light', colors, input.accessibility), generateTheme('dark', colors, input.accessibility)]
  const base: Omit<DesignSystem, 'guidelines'> = {
    id: existing?.id ?? newId('ds'),
    name: existing?.name ?? systemNameFromInput(input),
    description: input.prompt.trim() || `Generated from a ${STYLES.find((s) => s.id === input.style)?.name.toLowerCase()} ${CATEGORIES.find((c) => c.id === input.category)?.name} brief.`,
    version: existing?.version ?? '1.0.0',
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    input: { ...input, primaryColor: normalizeHex(input.primaryColor) },
    colors,
    typography: generateTypography(input.typography, input.style, input.density),
    spacing: generateSpacing(),
    radius: generateRadius(input.style),
    shadows: generateShadows(neutral.scale['950'], input.style),
    layout: generateLayout(input.density),
    themes,
    activeThemeId: input.themePreference === 'dark' ? 'dark' : 'light',
  }
  return { ...base, guidelines: generateGuidelines({ ...base, guidelines: [] }) }
}

/** Re-run generation but keep identity and any hand-edited guideline sections */
export function regenerateSystem(ds: DesignSystem, input: GeneratorInput): DesignSystem {
  const fresh = generateDesignSystem(input, ds)
  const edited = ds.guidelines.filter((g) => g.edited)
  return {
    ...fresh,
    guidelines: fresh.guidelines.map((g) => edited.find((e) => e.id === g.id) ?? g),
  }
}

export function createExampleSystem(): DesignSystem {
  const input: GeneratorInput = {
    ...DEFAULT_INPUT,
    brandName: 'Northstar Analytics',
    prompt: 'Analytics platform for operations teams. Confident violet primary, modern feel, comfortable density, dark mode for on-call dashboards.',
    primaryColor: '#6d28d9',
    category: 'saas',
    style: 'modern',
    typography: 'neutral-sans',
    density: 'comfortable',
  }
  const ds = generateDesignSystem(input, { id: 'ds_example', name: 'Northstar Analytics', createdAt: new Date().toISOString(), version: '1.0.0' })
  ds.description = 'Example system. Edit anything, or generate your own from the Generate workspace.'
  return ds
}

export function createBlankSystem(name = 'Untitled system'): DesignSystem {
  const input: GeneratorInput = { ...DEFAULT_INPUT, mode: 'scratch', brandName: name, primaryColor: '#2563eb', style: 'minimal' }
  const ds = generateDesignSystem(input)
  ds.name = name
  ds.description = 'Started from scratch with neutral defaults.'
  return ds
}
