/**
 * Pure helpers for the Colour Studio. Every function returns a new DesignSystem
 * (or data) and never mutates, so they can be passed straight to `updateActive`.
 */
import { SHADE_KEYS, type ColorFamily, type ColorScale, type DesignSystem, type ShadeKey } from '../../types/designSystem'
import { adjustChroma, generateNeutralScale, generateScale, hexToOklch, rotateHue, withLightness } from '../../engine/color'
import { parseReference } from '../../engine/resolve'
import { slugify } from '../../utils/id'

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Default OKLCH chroma for a regenerated neutral ramp: a visible but quiet cast */
export const NEUTRAL_TINT = 0.01

/**
 * Rebuild a family's ramp. Chromatic families pivot on `base`; the neutral
 * family keeps near-grey lightness steps and only borrows a hue: the primary's
 * when regenerating in place, or the new seed's hue when the seed changes.
 */
export function rampFor(ds: DesignSystem, family: ColorFamily, base?: string): ColorScale {
  if (family.role !== 'neutral') return generateScale(base ?? family.base)
  if (base) {
    const { h, c } = hexToOklch(base)
    return generateNeutralScale(h, clamp(c, 0, 0.02))
  }
  const primary = ds.colors.find((c) => c.role === 'primary')
  return generateNeutralScale(hexToOklch(primary?.base ?? family.base).h, NEUTRAL_TINT)
}

export function updateFamily(ds: DesignSystem, id: string, patch: (f: ColorFamily) => ColorFamily): DesignSystem {
  return { ...ds, colors: ds.colors.map((f) => (f.id === id ? patch(f) : f)) }
}

export interface Variation {
  id: string
  label: string
  description: string
  apply: (hex: string) => string
}

/** Orange (≈60°) is the warm pole; rotate towards it to warm, away from it to cool. */
function warmDirection(hex: string): 1 | -1 {
  const { h } = hexToOklch(hex)
  const delta = ((60 - h + 540) % 360) - 180
  return delta >= 0 ? 1 : -1
}

export const VARIATIONS: Variation[] = [
  { id: 'warmer', label: 'Warmer', description: 'Hue 12° towards orange', apply: (hex) => rotateHue(hex, 12 * warmDirection(hex)) },
  { id: 'cooler', label: 'Cooler', description: 'Hue 12° towards blue', apply: (hex) => rotateHue(hex, -12 * warmDirection(hex)) },
  { id: 'saturated', label: 'More saturated', description: 'Chroma × 1.25', apply: (hex) => adjustChroma(hex, 1.25) },
  { id: 'muted', label: 'More muted', description: 'Chroma × 0.75', apply: (hex) => adjustChroma(hex, 0.75) },
  { id: 'lighter', label: 'Lighter', description: 'Lightness + 0.06', apply: (hex) => withLightness(hex, clamp(hexToOklch(hex).l + 0.06, 0.05, 0.97)) },
  { id: 'darker', label: 'Darker', description: 'Lightness − 0.06', apply: (hex) => withLightness(hex, clamp(hexToOklch(hex).l - 0.06, 0.05, 0.97)) },
]

/** How many semantic tokens, across every theme, point at this family */
export function countReferences(ds: DesignSystem, familyId: string): number {
  let n = 0
  for (const t of ds.themes) for (const v of Object.values(t.semantic)) if (parseReference(v)?.family === familyId) n++
  return n
}

/** Remove a family and repoint every semantic token that referenced it to `neutral.500` */
export function deleteFamily(ds: DesignSystem, familyId: string): { ds: DesignSystem; repointed: number } {
  let repointed = 0
  const themes = ds.themes.map((t) => {
    const semantic: Record<string, string> = {}
    for (const [name, value] of Object.entries(t.semantic)) {
      if (parseReference(value)?.family === familyId) { semantic[name] = 'neutral.500'; repointed++ }
      else semantic[name] = value
    }
    return { ...t, semantic }
  })
  return { ds: { ...ds, colors: ds.colors.filter((f) => f.id !== familyId), themes }, repointed }
}

/** Slug of the name, suffixed -2, -3… until it collides with no existing family id */
export function uniqueFamilyId(ds: DesignSystem, name: string): string {
  const base = slugify(name)
  let id = base
  let n = 2
  while (ds.colors.some((f) => f.id === id)) id = `${base}-${n++}`
  return id
}

export const ROLE_LABEL: Record<ColorFamily['role'], string> = {
  primary: 'Primary', secondary: 'Secondary', neutral: 'Neutral', success: 'Success', warning: 'Warning', error: 'Error', info: 'Info', custom: 'Custom',
}

/** The shade whose value is the family's base, if the base is one of its eleven shades */
export function baseShade(family: ColorFamily): ShadeKey | null {
  const base = family.base.toLowerCase()
  return SHADE_KEYS.find((k) => family.scale[k].toLowerCase() === base) ?? null
}
