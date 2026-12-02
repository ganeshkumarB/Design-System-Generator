/**
 * Procedural RasterImage builders for engine tests. Text is simulated with
 * glyph-like stroke patterns (stems, bars, bowls) in cells of varying width so
 * the ink density and row profile resemble real type without any font.
 */
import type { RasterImage } from '../types/analyzer.types'
import { hexToRgb } from '../utils/colorConversion'

/** Deterministic 0–1 hash of an integer */
export function hash(n: number): number {
  let x = Math.imul(n | 0, 2654435761) >>> 0
  x ^= x >>> 15
  x = Math.imul(x, 2246822519) >>> 0
  x ^= x >>> 13
  return (x >>> 0) / 4294967296
}

export function makeRaster(width: number, height: number, bg: string): RasterImage {
  const data = new Uint8ClampedArray(width * height * 4)
  const { r, g, b } = hexToRgb(bg)
  for (let i = 0; i < data.length; i += 4) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255 }
  return { width, height, data }
}

export function setPixel(img: RasterImage, x: number, y: number, r: number, g: number, b: number, a = 255) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return
  const o = (y * img.width + x) * 4
  img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = a
}

/** Axis-aligned filled rectangle, optionally with rounded corners of `radius` px */
export function fillRect(img: RasterImage, x: number, y: number, w: number, h: number, hex: string, radius = 0) {
  const { r, g, b } = hexToRgb(hex)
  const x1 = x + w - 1, y1 = y + h - 1
  for (let yy = y; yy <= y1; yy++) {
    for (let xx = x; xx <= x1; xx++) {
      if (radius > 0) {
        const cx = xx < x + radius ? x + radius : xx > x1 - radius ? x1 - radius : xx
        const cy = yy < y + radius ? y + radius : yy > y1 - radius ? y1 - radius : yy
        if ((xx - cx) ** 2 + (yy - cy) ** 2 > radius * radius) continue
      }
      setPixel(img, xx, yy, r, g, b)
    }
  }
}

/**
 * Paint a row of glyph-like cells. `y` is the top of the ink box, whose height
 * is 0.9 × fontPx (ascender to descender). Cells are 0.5–0.7 em wide with a
 * stem (ascender, x-height or descender variant), optional bars and bowls.
 */
export function drawTextLike(img: RasterImage, x: number, y: number, width: number, fontPx: number, hex: string): { height: number } {
  const boxH = Math.max(2, Math.round(fontPx * 0.9))
  const stem = Math.max(1, Math.round(fontPx / 9))
  const xTop = y + Math.round(boxH * 0.3)
  const baseline = y + Math.round(boxH * 0.78)
  let cx = x, i = 0
  while (cx + fontPx * 0.5 <= x + width) {
    const seed = i * 17 + x * 3 + y * 7
    const cellW = Math.round(fontPx * (0.5 + 0.2 * hash(seed)))
    const kind = hash(seed + 1)
    const top = kind < 0.4 ? y : xTop
    const bottom = kind >= 0.8 ? y + boxH : baseline
    fillRect(img, cx, top, stem, bottom - top, hex)
    const bowl = Math.round(cellW * 0.45)
    if (hash(seed + 2) < 0.7) fillRect(img, cx, xTop, bowl, stem, hex)
    if (hash(seed + 3) < 0.5) fillRect(img, cx, baseline - stem, bowl, stem, hex)
    if (hash(seed + 4) < 0.5) fillRect(img, cx + bowl - stem, xTop, stem, baseline - xTop, hex)
    cx += cellW
    i++
  }
  return { height: boxH }
}

/** Box-filter downscale by an integer factor (simulates the UI's analysis raster) */
export function downscale(img: RasterImage, factor: number): RasterImage {
  const w = Math.floor(img.width / factor), h = Math.floor(img.height / factor)
  const out = new Uint8ClampedArray(w * h * 4)
  const n = factor * factor
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) {
          const o = ((y * factor + dy) * img.width + (x * factor + dx)) * 4
          r += img.data[o]; g += img.data[o + 1]; b += img.data[o + 2]; a += img.data[o + 3]
        }
      }
      const q = (y * w + x) * 4
      out[q] = r / n; out[q + 1] = g / n; out[q + 2] = b / n; out[q + 3] = a / n
    }
  }
  return { width: w, height: h, data: out }
}

export const LIGHT = { bg: '#ffffff', violet: '#7c3aed', text: '#1f2937', border: '#e5e7eb' }

/**
 * Light UI at multiplier k: white page, 64px violet navbar, 32px heading, three
 * 300×180 bordered white cards in a row (24px gutters) each with a 120×40
 * violet button, five 16px body lines on a 24px pitch.
 */
export function buildLightScene(k = 1): RasterImage {
  const img = makeRaster(1000 * k, 700 * k, LIGHT.bg)
  fillRect(img, 0, 0, 1000 * k, 64 * k, LIGHT.violet)
  drawTextLike(img, 24 * k, 22 * k, 160 * k, 20 * k, '#ffffff')
  drawTextLike(img, 40 * k, 76 * k, 500 * k, 32 * k, LIGHT.text)
  for (let i = 0; i < 3; i++) {
    const x = (40 + i * 324) * k, y = 130 * k
    fillRect(img, x, y, 300 * k, 180 * k, LIGHT.border)
    fillRect(img, x + k, y + k, 300 * k - 2 * k, 180 * k - 2 * k, LIGHT.bg)
    fillRect(img, x + 24 * k, y + 116 * k, 120 * k, 40 * k, LIGHT.violet)
    drawTextLike(img, x + 40 * k, y + 128 * k, 88 * k, 16 * k, '#ffffff')
  }
  for (let i = 0; i < 5; i++) drawTextLike(img, 40 * k, (334 + i * 24) * k, 600 * k, 16 * k, LIGHT.text)
  return img
}

export const DARK = { bg: '#0f172a', surface: '#1e293b', cyan: '#22d3ee', text: '#e2e8f0', bright: '#f8fafc' }

/**
 * Dark dashboard 900×600: slate background, 160px sidebar, 24px heading, six
 * 200×140 rounded (r=12) surface cards in a 3×2 grid with a 24px metric, a
 * 16px label and a 96×32 cyan button each.
 */
export function buildDarkScene(): RasterImage {
  const img = makeRaster(900, 600, DARK.bg)
  fillRect(img, 0, 0, 160, 600, DARK.surface)
  for (let i = 0; i < 6; i++) drawTextLike(img, 20, 24 + i * 36, 120, 16, DARK.text)
  drawTextLike(img, 200, 28, 300, 24, DARK.bright)
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const x = 200 + col * 224, y = 80 + row * 164
      fillRect(img, x, y, 200, 140, DARK.surface, 12)
      drawTextLike(img, x + 16, y + 16, 120, 16, DARK.text)
      drawTextLike(img, x + 16, y + 44, 110, 24, DARK.bright)
      fillRect(img, x + 16, y + 92, 96, 32, DARK.cyan)
      drawTextLike(img, x + 28, y + 101, 72, 14, DARK.bg)
    }
  }
  return img
}

/** Two-dimensional hue × lightness sweep: thousands of distinct colours, no flat areas */
export function buildGradient(width = 800, height = 400): RasterImage {
  const img = makeRaster(width, height, '#000000')
  for (let y = 0; y < height; y++) {
    const l = 0.1 + 0.8 * (y / (height - 1))
    for (let x = 0; x < width; x++) {
      const h = (x / width) * 360
      const s = 0.8
      const c = (1 - Math.abs(2 * l - 1)) * s
      const hp = h / 60
      const xx = c * (1 - Math.abs((hp % 2) - 1))
      let r = 0, g = 0, b = 0
      if (hp < 1) { r = c; g = xx } else if (hp < 2) { r = xx; g = c } else if (hp < 3) { g = c; b = xx } else if (hp < 4) { g = xx; b = c } else if (hp < 5) { r = xx; b = c } else { r = c; b = xx }
      const m = l - c / 2
      setPixel(img, x, y, Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255))
    }
  }
  return img
}
