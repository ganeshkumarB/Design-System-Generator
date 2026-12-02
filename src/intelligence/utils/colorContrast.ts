/**
 * Thin wrappers over the engine's colour maths so auditors speak in WCAG terms.
 * Anything that is not a measurable hex (keywords such as `transparent`) returns
 * `null` instead of a ratio so callers can skip rather than mis-report.
 */
import { SHADE_KEYS, type ColorFamily, type ShadeKey } from '../../types/designSystem'
import { contrastRatio, firstShadeMeeting, hexToOklch, normalizeHex, relativeLuminance } from '../../engine/color'

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

export const isHex = (value: string): boolean => HEX.test(value.trim())

/** Lower-case 6-digit hex, or null when the value is not a plain hex colour */
export const normalizedHex = (value: string): string | null => (isHex(value) ? normalizeHex(value) : null)

/** WCAG 2.x contrast ratio, or null when either side is not a hex colour */
export function ratio(a: string, b: string): number | null {
  if (!isHex(a) || !isHex(b)) return null
  return contrastRatio(a, b)
}

export const passesAA = (r: number) => r >= 4.5
export const passesAALarge = (r: number) => r >= 3
export const passesAAA = (r: number) => r >= 7

/** True when the colour reads as light (relative luminance above mid-grey) */
export const isLight = (hex: string): boolean => relativeLuminance(hex) > 0.18

/** OKLCH lightness 0..1 */
export const lightness = (hex: string): number => hexToOklch(hex).l

/**
 * The shade of `family` nearest the background that still meets `min` against
 * it. `direction` is the side of the ramp to start from: 'light' walks 50→950
 * (for colours sitting on light backgrounds), 'dark' walks 950→50. Returns null
 * when no shade of the family passes, so callers never suggest a failing fix.
 */
export function suggestShade(family: ColorFamily, bgHex: string, min: number, direction: 'light' | 'dark'): ShadeKey | null {
  const shade = firstShadeMeeting(family.scale, bgHex, min, direction)
  return contrastRatio(family.scale[shade], bgHex) >= min ? shade : null
}

/** Among the shades that pass, the one closest in lightness to `currentHex` (keeps the designer's intent) */
export function nearestPassingShade(family: ColorFamily, bgHex: string, min: number, currentHex: string): ShadeKey | null {
  const target = lightness(currentHex)
  let best: ShadeKey | null = null
  let bestDist = Infinity
  for (const k of SHADE_KEYS) {
    if (contrastRatio(family.scale[k], bgHex) < min) continue
    const d = Math.abs(lightness(family.scale[k]) - target)
    if (d < bestDist) { bestDist = d; best = k }
  }
  return best
}

export const formatRatio = (r: number) => `${r.toFixed(2)}:1`
