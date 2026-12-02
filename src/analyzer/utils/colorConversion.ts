/** Thin re-exports so the analyzer has one import path for colour maths */
export { hexToRgb, rgbToHex, rgbToHsl, hslToHex, hexToOklch, oklchToHex, contrastRatio, relativeLuminance, normalizeHex, isValidHex, readableOn, describeHue } from '../../engine/color'
import { hexToOklch } from '../../engine/color'

/** Perceptual distance in OKLab, from two hexes */
export function oklabDistance(a: string, b: string): number {
  const A = hexToOklch(a), B = hexToOklch(b)
  const ar = (A.h * Math.PI) / 180, br = (B.h * Math.PI) / 180
  const aa = A.c * Math.cos(ar), ab = A.c * Math.sin(ar)
  const ba = B.c * Math.cos(br), bb = B.c * Math.sin(br)
  return Math.sqrt((A.l - B.l) ** 2 + (aa - ba) ** 2 + (ab - bb) ** 2)
}

export const rgbKey = (r: number, g: number, b: number) => (r << 16) | (g << 8) | b
