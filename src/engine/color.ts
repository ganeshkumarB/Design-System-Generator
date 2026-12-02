/**
 * Colour mathematics. All scale generation happens in OKLCH so that steps are
 * perceptually even and hue stays stable across the ramp. Nothing here adds or
 * subtracts hex digits.
 */
import { SHADE_KEYS, type ColorScale, type ShadeKey } from '../types/designSystem'

export interface RGB { r: number; g: number; b: number } // 0..255
export interface HSL { h: number; s: number; l: number } // 0..360, 0..100, 0..100
export interface OKLCH { l: number; c: number; h: number } // 0..1, 0..~0.4, 0..360

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/* ---------------------------------------------------------------- hex / rgb */

export function isValidHex(value: string): boolean {
  return /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim())
}

export function normalizeHex(value: string): string {
  let v = value.trim().replace(/^#/, '')
  if (v.length === 3) v = v.split('').map((c) => c + c).join('')
  return `#${v.toLowerCase()}`
}

export function hexToRgb(hex: string): RGB {
  const v = normalizeHex(hex).slice(1)
  return {
    r: parseInt(v.slice(0, 2), 16),
    g: parseInt(v.slice(2, 4), 16),
    b: parseInt(v.slice(4, 6), 16),
  }
}

export function rgbToHex({ r, g, b }: RGB): string {
  const to = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

/* ---------------------------------------------------------------- hsl */

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const R = r / 255, G = g / 255, B = b / 255
  const max = Math.max(R, G, B), min = Math.min(R, G, B)
  const l = (max + min) / 2
  let h = 0, s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case R: h = (G - B) / d + (G < B ? 6 : 0); break
      case G: h = (B - R) / d + 2; break
      default: h = (R - G) / d + 4
    }
    h *= 60
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) }
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const S = s / 100, L = l / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = S * Math.min(L, 1 - L)
  const f = (n: number) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 }
}

export const hexToHsl = (hex: string) => rgbToHsl(hexToRgb(hex))
export const hslToHex = (hsl: HSL) => rgbToHex(hslToRgb(hsl))

/* ---------------------------------------------------------------- oklch */

const srgbToLinear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}
const linearToSrgb = (v: number) => {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055
  return c * 255
}

export function rgbToOklch({ r, g, b }: RGB): OKLCH {
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b)
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const c = Math.sqrt(a * a + bb * bb)
  let h = (Math.atan2(bb, a) * 180) / Math.PI
  if (h < 0) h += 360
  return { l: L, c, h: c < 1e-4 ? 0 : h }
}

/** Returns linear-free sRGB channels (0..255, unclamped) so gamut checks can inspect them */
function oklchToRgbRaw({ l, c, h }: OKLCH): RGB {
  const hr = (h * Math.PI) / 180
  const a = c * Math.cos(hr), b = c * Math.sin(hr)
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b
  const s_ = l - 0.0894841775 * a - 1.291485548 * b
  const L = l_ ** 3, M = m_ ** 3, S = s_ ** 3
  return {
    r: linearToSrgb(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
    g: linearToSrgb(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
    b: linearToSrgb(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
  }
}

const inGamut = ({ r, g, b }: RGB) => r >= -0.5 && r <= 255.5 && g >= -0.5 && g <= 255.5 && b >= -0.5 && b <= 255.5

/** Convert to sRGB, reducing chroma (not lightness) until the colour is displayable */
export function oklchToRgb(color: OKLCH): RGB {
  const l = clamp(color.l, 0, 1)
  let rgb = oklchToRgbRaw({ ...color, l })
  if (inGamut(rgb)) return rgb
  let lo = 0, hi = color.c
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2
    rgb = oklchToRgbRaw({ l, c: mid, h: color.h })
    if (inGamut(rgb)) lo = mid
    else hi = mid
  }
  return oklchToRgbRaw({ l, c: lo, h: color.h })
}

export const hexToOklch = (hex: string) => rgbToOklch(hexToRgb(hex))
export const oklchToHex = (c: OKLCH) => rgbToHex(oklchToRgb(c))

/* ---------------------------------------------------------------- scales */

/** Target OKLCH lightness per shade for chromatic ramps */
const CHROMATIC_L: Record<ShadeKey, number> = {
  '50': 0.975, '100': 0.94, '200': 0.885, '300': 0.81, '400': 0.72, '500': 0.63,
  '600': 0.55, '700': 0.47, '800': 0.39, '900': 0.31, '950': 0.22,
}
/** Chroma envelope: most saturated in the middle, gentle at both ends */
const CHROMA_FACTOR: Record<ShadeKey, number> = {
  '50': 0.22, '100': 0.38, '200': 0.58, '300': 0.78, '400': 0.94, '500': 1,
  '600': 1, '700': 0.94, '800': 0.84, '900': 0.7, '950': 0.55,
}
/** Neutrals run lighter at the top and darker at the bottom */
const NEUTRAL_L: Record<ShadeKey, number> = {
  '50': 0.985, '100': 0.965, '200': 0.925, '300': 0.87, '400': 0.72, '500': 0.55,
  '600': 0.48, '700': 0.4, '800': 0.32, '900': 0.24, '950': 0.17,
}

export function nearestShade(hex: string): ShadeKey {
  const { l } = hexToOklch(hex)
  let best: ShadeKey = '500', dist = Infinity
  for (const k of SHADE_KEYS) {
    const d = Math.abs(CHROMATIC_L[k] - l)
    if (d < dist) { dist = d; best = k }
  }
  return best
}

/**
 * Build an 11-step ramp around a seed colour. The seed is kept exactly at the
 * shade whose lightness it is nearest to, so a brand colour survives untouched.
 */
export function generateScale(baseHex: string): ColorScale {
  const base = hexToOklch(baseHex)
  const pivot = nearestShade(baseHex)
  const pivotFactor = CHROMA_FACTOR[pivot]
  const scale = {} as ColorScale
  for (const k of SHADE_KEYS) {
    if (k === pivot) { scale[k] = normalizeHex(baseHex); continue }
    const chroma = clamp((base.c / pivotFactor) * CHROMA_FACTOR[k], 0, 0.37)
    scale[k] = oklchToHex({ l: CHROMATIC_L[k], c: chroma, h: base.h })
  }
  return scale
}

/**
 * Neutral ramp tinted with a hue. `tint` is OKLCH chroma: 0 is pure grey,
 * 0.01 is a visible warm/cool cast, 0.02 is a strongly branded neutral.
 */
export function generateNeutralScale(hue: number, tint: number): ColorScale {
  const scale = {} as ColorScale
  for (const k of SHADE_KEYS) {
    const l = NEUTRAL_L[k]
    // Less tint at the extremes so near-white and near-black stay clean
    const edge = 1 - Math.abs(l - 0.55) / 0.45
    scale[k] = oklchToHex({ l, c: tint * (0.5 + 0.5 * clamp(edge, 0, 1)), h: hue })
  }
  return scale
}

/** Produce a colour at a given OKLCH lightness/chroma and hue */
export const makeColor = (l: number, c: number, h: number) => oklchToHex({ l, c, h })

export function rotateHue(hex: string, degrees: number): string {
  const c = hexToOklch(hex)
  return oklchToHex({ ...c, h: (c.h + degrees + 360) % 360 })
}

export function adjustChroma(hex: string, factor: number): string {
  const c = hexToOklch(hex)
  return oklchToHex({ ...c, c: clamp(c.c * factor, 0, 0.37) })
}

export function withLightness(hex: string, l: number): string {
  const c = hexToOklch(hex)
  return oklchToHex({ ...c, l })
}

/* ---------------------------------------------------------------- contrast */

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a), lb = relativeLuminance(b)
  const [hi, lo] = la > lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

export type ContrastLevel = 'AAA' | 'AA' | 'AA Large' | 'Fail'

export function contrastLevel(ratio: number): ContrastLevel {
  if (ratio >= 7) return 'AAA'
  if (ratio >= 4.5) return 'AA'
  if (ratio >= 3) return 'AA Large'
  return 'Fail'
}

/** Black or white, whichever reads better on the given background */
export function readableOn(bgHex: string): '#000000' | '#ffffff' {
  return contrastRatio(bgHex, '#ffffff') >= contrastRatio(bgHex, '#000000') ? '#ffffff' : '#000000'
}

/**
 * Pick the lightest shade of a scale that still meets the requested contrast
 * against the background (used to place interactive colours on dark surfaces).
 */
export function firstShadeMeeting(scale: ColorScale, bg: string, min: number, from: 'light' | 'dark' = 'dark'): ShadeKey {
  const keys = from === 'dark' ? [...SHADE_KEYS].reverse() : [...SHADE_KEYS]
  for (const k of keys) if (contrastRatio(scale[k], bg) >= min) return k
  return from === 'dark' ? '950' : '50'
}

/* ---------------------------------------------------------------- formatting */

export const formatRgb = (hex: string) => {
  const { r, g, b } = hexToRgb(hex)
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`
}
export const formatHsl = (hex: string) => {
  const { h, s, l } = hexToHsl(hex)
  return `hsl(${h}, ${s}%, ${l}%)`
}
export const formatOklch = (hex: string) => {
  const { l, c, h } = hexToOklch(hex)
  return `oklch(${(l * 100).toFixed(1)}% ${c.toFixed(3)} ${h.toFixed(1)})`
}
export function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex)
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`
}

/** Mix two hex colours in OKLab-ish space (via OKLCH, interpolating hue the short way) */
export function mix(a: string, b: string, t: number): string {
  const A = hexToOklch(a), B = hexToOklch(b)
  let dh = B.h - A.h
  if (dh > 180) dh -= 360
  if (dh < -180) dh += 360
  return oklchToHex({ l: A.l + (B.l - A.l) * t, c: A.c + (B.c - A.c) * t, h: (A.h + dh * t + 360) % 360 })
}

/** Quick perceptual description for UI copy */
export function describeHue(hex: string): string {
  const { c, h } = hexToOklch(hex)
  if (c < 0.03) return 'neutral'
  const names: [number, string][] = [
    [20, 'pink'], [45, 'red'], [70, 'orange'], [100, 'yellow'], [150, 'green'], [195, 'teal'],
    [240, 'cyan'], [275, 'blue'], [310, 'violet'], [340, 'magenta'], [360, 'pink'],
  ]
  for (const [limit, name] of names) if (h < limit) return name
  return 'pink'
}
