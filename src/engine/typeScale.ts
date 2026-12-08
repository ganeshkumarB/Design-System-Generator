/**
 * The type scale model. Each style is a font slot, a scale step and any properties set by hand (overrides).
 * Changing the scale re-derives every style except its overridden properties, so hand edits survive.
 *
 * Presets:
 * - Product compact / comfortable: a fixed product scale tuned for dense UI (H1 28–32px, not marketing sizes).
 * - Expressive: base × ratio^step, the classic modular scale for content and marketing.
 *
 * Systems saved before presets existed have no `preset`; they keep the modular scale they were made with.
 */
import type { ProductCategory as Category, Density, FontChoice, FontSlot, TypeOverride, TypePreset, TypeStyle, Typography } from '../types/designSystem'
import { FONT_LIBRARY, FONT_WEIGHTS, TYPE_STEPS, sizeForStep } from './typography'

export const TYPE_PRESETS: { id: TypePreset; name: string; hint: string }[] = [
  { id: 'product-compact', name: 'Product compact', hint: 'Dense tables and dashboards · 14px base' },
  { id: 'product-comfortable', name: 'Product comfortable', hint: 'Most product UI · 16px base' },
  { id: 'expressive', name: 'Expressive', hint: 'Content and marketing · modular ratio' },
]

/** Sizes per scale step, at each preset's own base. Adjacent headings stay at least 1.125× apart. */
const PRODUCT_SCALE: Record<Exclude<TypePreset, 'expressive'>, { base: number; steps: Record<number, number> }> = {
  'product-compact': { base: 14, steps: { [-2]: 12, [-1]: 13, 0: 14, 1: 16, 2: 17, 3: 20, 4: 24, 5: 28, 6: 32 } },
  'product-comfortable': { base: 16, steps: { [-2]: 12, [-1]: 14, 0: 16, 1: 18, 2: 20, 3: 24, 4: 28, 5: 32, 6: 40 } },
}

/** The smallest size any style may derive to; body-role text under 12px is hard to read on dense screens */
export const MIN_TEXT_PX = 12
/** Adjacent heading levels closer than this read as the same level */
export const MIN_HEADING_STEP = 1.125
export const HEADING_ORDER = ['display', 'h1', 'h2', 'h3', 'h4'] as const
export const BODY_ROLES = new Set(['body-lg', 'body', 'body-sm', 'caption', 'label'])

export const presetOf = (t: Typography): TypePreset | undefined => t.preset
export const defaultStep = (id: string): number | undefined => TYPE_STEPS.find((s) => s.id === id)?.step
export const stepOf = (s: TypeStyle): number | undefined => s.step ?? defaultStep(s.id)
export const isOverridden = (s: TypeStyle, field: TypeOverride) => !!s.overrides?.includes(field)

/** Line box in px, as the browser draws it */
export const lineHeightPx = (s: Pick<TypeStyle, 'fontSize' | 'lineHeight'>) => Math.round(s.fontSize * s.lineHeight * 100) / 100
/** Nearest 4px line box that still contains the text */
export const snap4 = (px: number, size: number) => Math.max(Math.ceil(size / 4) * 4, Math.round(px / 4) * 4)
/** Unitless line height for a px line box, rounded so exports stay readable */
export const ratioFor = (px: number, size: number) => Number((px / size).toFixed(4))

/** The preset a new system starts with: product type picks the family of scales, density picks the size */
export function presetFor(category: Category | undefined, density: Density): TypePreset {
  if (category === 'media') return 'expressive'
  return density === 'compact' ? 'product-compact' : 'product-comfortable'
}

/** The size the scale gives a step */
export function scaleSize(t: Typography, step: number): number {
  const preset = presetOf(t)
  if (!preset || preset === 'expressive') {
    const size = sizeForStep(t.baseSize, t.scaleRatio, step)
    return preset === 'expressive' ? Math.max(MIN_TEXT_PX, size) : size
  }
  const table = PRODUCT_SCALE[preset]
  const clamped = Math.max(-2, Math.min(6, step))
  const native = table.steps[clamped]
  if (t.baseSize === table.base) return native
  // A base other than the preset's own scales the table and keeps even sizes from 20px up
  const raw = native * (t.baseSize / table.base)
  return Math.max(MIN_TEXT_PX, raw >= 20 ? Math.round(raw / 2) * 2 : Math.round(raw))
}

/** The unitless line height the scale gives a style at a size, snapped to the 4px grid when asked */
export function scaleLineHeight(t: Typography, id: string, size: number): number {
  const base = TYPE_STEPS.find((s) => s.id === id)?.lineHeight ?? 1.4
  if (!t.snapLineHeight) return base
  return ratioFor(snap4(size * base, size), size)
}

/** The scale's value for each derivable property of a style, ignoring overrides */
export function scaledStyle(t: Typography, s: TypeStyle): Pick<TypeStyle, 'fontSize' | 'lineHeight'> | undefined {
  const step = stepOf(s)
  if (step === undefined) return undefined
  const fontSize = scaleSize(t, step)
  return { fontSize, lineHeight: scaleLineHeight(t, s.id, fontSize) }
}

/** Re-derive every style from the scale, keeping overridden properties */
export function rederive(t: Typography): Typography {
  return {
    ...t,
    styles: t.styles.map((s) => {
      const scaled = scaledStyle(t, s)
      if (!scaled) return s
      const fontSize = isOverridden(s, 'fontSize') ? s.fontSize : scaled.fontSize
      // Line height follows the size it sits on, unless it was set by hand
      const lineHeight = isOverridden(s, 'lineHeight') ? s.lineHeight : scaleLineHeight(t, s.id, fontSize)
      return { ...s, fontSize, lineHeight }
    }),
  }
}

/** Styles of a pre-preset system whose size or line height was changed from what its modular scale gave */
function markLegacyEdits(t: Typography): Typography {
  return {
    ...t,
    styles: t.styles.map((s) => {
      const def = TYPE_STEPS.find((d) => d.id === s.id)
      if (!def || s.overrides) return s
      const overrides: TypeOverride[] = []
      if (s.fontSize !== sizeForStep(t.baseSize, t.scaleRatio, def.step)) overrides.push('fontSize')
      // Density nudged generated leading by -0.05 or +0.1 on body steps
      if (![0, -0.05, 0.1].some((d) => Math.abs(s.lineHeight - (def.lineHeight + d)) < 0.006)) overrides.push('lineHeight')
      return overrides.length ? { ...s, overrides } : s
    }),
  }
}

/** Switch preset. Product presets bring their own base; Expressive keeps the base and uses the ratio. */
export function applyPreset(t: Typography, preset: TypePreset): Typography {
  // A system made before presets recorded no overrides, so mark what differs from its old scale before re-deriving
  if (!t.preset) t = markLegacyEdits(t)
  const baseSize = preset === 'expressive' ? t.baseSize : PRODUCT_SCALE[preset].base
  const scaleRatio = preset === 'expressive' && t.scaleRatio < 1.2 ? 1.25 : t.scaleRatio
  return rederive({ ...t, preset, baseSize, scaleRatio, snapLineHeight: t.snapLineHeight ?? true })
}

export const applyScale = (t: Typography, patch: Partial<Pick<Typography, 'baseSize' | 'scaleRatio' | 'snapLineHeight' | 'mobileRatio'>>): Typography => rederive({ ...t, ...patch })

/** Edit a style by hand: every changed derivable property becomes an override */
export function editStyle(t: Typography, id: string, patch: Partial<TypeStyle>): Typography {
  const fields: TypeOverride[] = ['fontSize', 'lineHeight', 'fontWeight', 'letterSpacing', 'font', 'textTransform']
  return {
    ...t,
    styles: t.styles.map((s) => {
      if (s.id !== id) return s
      const changed = fields.filter((f) => f in patch && patch[f] !== s[f])
      const overrides = Array.from(new Set([...(s.overrides ?? []), ...changed.filter((f) => f === 'fontSize' || f === 'lineHeight')]))
      const next = { ...s, ...patch, overrides: overrides.length ? overrides : undefined }
      // A new size moves an un-overridden line height with it
      if ('fontSize' in patch && !isOverridden(next, 'lineHeight')) next.lineHeight = scaleLineHeight(t, s.id, next.fontSize)
      return next
    }),
  }
}

/** Move a style to another scale step; its size follows unless it was overridden */
export function setStep(t: Typography, id: string, step: number): Typography {
  return rederive({ ...t, styles: t.styles.map((s) => (s.id === id ? { ...s, step: step === defaultStep(id) ? undefined : step, overrides: s.overrides?.filter((o) => o !== 'fontSize') } : s)) })
}

/** Drop a style's overrides (all, or one property) and take the scale's values again */
export function resetStyle(t: Typography, id: string, field?: TypeOverride): Typography {
  return rederive({
    ...t,
    styles: t.styles.map((s) => {
      if (s.id !== id) return s
      const overrides = field ? s.overrides?.filter((o) => o !== field) : undefined
      return { ...s, overrides: overrides?.length ? overrides : undefined }
    }),
  })
}

/** Mobile size for a heading when a tighter mobile ratio is set: the same step on the tighter ratio, never larger */
export function mobileSize(t: Typography, s: TypeStyle): number | undefined {
  const step = stepOf(s)
  if (!t.mobileRatio || step === undefined || step < 2) return undefined
  const size = Math.max(MIN_TEXT_PX, Math.round((t.baseSize * Math.pow(t.mobileRatio, step)) / 2) * 2)
  return size < s.fontSize ? size : undefined
}

/** Weights a font ships, read from its Google Fonts query; system stacks are treated as having every weight */
export function fontWeights(f: FontChoice): number[] {
  const m = f.googleQuery?.match(/wght@([\d;]+)/)
  return m ? m[1].split(';').map(Number).filter(Boolean) : [...FONT_WEIGHTS]
}

/** Families that suit a slot: headings sans, serif or display; body sans; mono only monospace */
export function fontsForSlot(slot: FontSlot): FontChoice[] {
  const ok: Record<FontSlot, FontChoice['category'][]> = { heading: ['sans-serif', 'serif', 'display'], body: ['sans-serif'], mono: ['monospace'] }
  return FONT_LIBRARY.filter((f) => ok[slot].includes(f.category))
}

/** The name a style gets as a Figma text style */
export const figmaStyleName = (s: TypeStyle) => `${HEADING_ORDER.includes(s.id as (typeof HEADING_ORDER)[number]) ? 'Heading' : 'Body'}/${s.name}`

/* ---------- Checks: one source for the Type screen and the design audit ---------- */

export type TypeIssueKind = 'small-text' | 'off-grid' | 'missing-weight' | 'flat-hierarchy' | 'too-many-weights'
export interface TypeIssue {
  id: string
  kind: TypeIssueKind
  styleId?: string
  severity: 'warning' | 'suggestion'
  message: string
}

export function typeIssues(t: Typography): TypeIssue[] {
  const out: TypeIssue[] = []
  const byId = new Map(t.styles.map((s) => [s.id, s]))
  for (const s of t.styles) {
    if (BODY_ROLES.has(s.id) && s.fontSize < MIN_TEXT_PX) out.push({ id: `small-${s.id}`, kind: 'small-text', styleId: s.id, severity: 'warning', message: `${s.name} is ${s.fontSize}px, under the ${MIN_TEXT_PX}px floor for reading text.` })
    const lh = lineHeightPx(s)
    if (Math.abs(lh / 4 - Math.round(lh / 4)) > 0.01) out.push({ id: `grid-${s.id}`, kind: 'off-grid', styleId: s.id, severity: 'suggestion', message: `${s.name} has a ${lh}px line box, off the 4px grid (nearest ${snap4(lh, s.fontSize)}px).` })
    const font = t[s.font]
    const weights = fontWeights(font)
    if (!weights.includes(s.fontWeight)) out.push({ id: `weight-${s.id}`, kind: 'missing-weight', styleId: s.id, severity: 'warning', message: `${s.name} uses weight ${s.fontWeight}, which ${font.family} doesn't have (${weights.join(', ')}). The browser will fake or substitute it.` })
  }
  const headings = HEADING_ORDER.map((id) => byId.get(id)).filter((s): s is TypeStyle => !!s)
  for (let i = 1; i < headings.length; i++) {
    const big = headings[i - 1], small = headings[i]
    const ratio = big.fontSize / small.fontSize
    if (ratio < MIN_HEADING_STEP) out.push({ id: `step-${small.id}`, kind: 'flat-hierarchy', styleId: big.id, severity: 'warning', message: `${big.name} (${big.fontSize}px) is only ${ratio.toFixed(2)}× ${small.name} (${small.fontSize}px); levels closer than ${MIN_HEADING_STEP}× read as one.` })
  }
  const distinct = new Set(t.styles.map((s) => s.fontWeight))
  if (distinct.size > 4) out.push({ id: 'weights', kind: 'too-many-weights', severity: 'suggestion', message: `${distinct.size} weights are in use (${[...distinct].sort().join(', ')}). Each is another font file; 4 or fewer keeps loading fast.` })
  return out
}
