/**
 * Browser-side image helpers: decoding, downscaling to the analysis canvas and
 * thumbnails. Everything stays in memory; object URLs are revoked by callers.
 */
import type { RasterImage } from '../types/analyzer.types'

export const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp']
export const ACCEPTED_EXTENSIONS = '.png,.jpg,.jpeg,.webp'
export const MAX_BYTES = 15 * 1024 * 1024
/** Long edge of the analysis raster; enough for text lines, cheap enough for a main-thread pass */
export const ANALYSIS_LONG_EDGE = 1000

export function validateImage(file: File): string | null {
  const type = file.type || inferType(file.name)
  if (!ACCEPTED_TYPES.includes(type)) return `${file.name}: unsupported type. Use PNG, JPG, JPEG or WebP.`
  if (file.size === 0) return `${file.name}: the file is empty.`
  if (file.size > MAX_BYTES) return `${file.name}: ${(file.size / 1024 / 1024).toFixed(1)} MB is over the 15 MB limit.`
  return null
}

function inferType(name: string): string {
  const n = name.toLowerCase()
  if (n.endsWith('.png')) return 'image/png'
  if (n.endsWith('.jpg') || n.endsWith('.jpeg')) return 'image/jpeg'
  if (n.endsWith('.webp')) return 'image/webp'
  return ''
}

export async function decodeImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file) } catch { /* fall through */ }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function dimensionsOf(src: ImageBitmap | HTMLImageElement): { width: number; height: number } {
  return 'naturalWidth' in src ? { width: src.naturalWidth, height: src.naturalHeight } : { width: src.width, height: src.height }
}

/** Draws the source at most `longEdge` on its long side and returns the raster plus the scale applied */
export function rasterize(src: ImageBitmap | HTMLImageElement, longEdge = ANALYSIS_LONG_EDGE): { raster: RasterImage; scale: number } {
  const { width, height } = dimensionsOf(src)
  if (!width || !height) throw new Error('The image has no pixels to analyse.')
  const scale = Math.min(1, longEdge / Math.max(width, height))
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas is not available in this browser.')
  ctx.drawImage(src, 0, 0, w, h)
  const { data } = ctx.getImageData(0, 0, w, h)
  return { raster: { width: w, height: h, data }, scale }
}

/** Small JPEG thumbnail blob for history; never the full image */
export async function makeThumbnail(src: ImageBitmap | HTMLImageElement, longEdge = 320): Promise<Blob | null> {
  const { width, height } = dimensionsOf(src)
  const scale = Math.min(1, longEdge / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82))
}

/** Lets the UI paint between stages so progress stays responsive */
export const nextFrame = () => new Promise<void>((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)))
