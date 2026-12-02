/**
 * Local pixel analysis for screenshots and logos. Runs entirely in the browser
 * on a downscaled canvas: no upload, no network, no model. The result is a
 * histogram of quantised colours, which is honest to describe as "dominant
 * colours extracted from the pixels" and nothing more.
 */
import { rgbToHex } from '../engine/color'

export interface DominantColor {
  hex: string
  /** Fraction of opaque pixels that fell into this colour's bucket (0..1) */
  share: number
}

export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
export const ACCEPTED_IMAGE_EXTENSIONS = '.png,.jpg,.jpeg,.webp'
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024

/** Returns a user-facing message when the file cannot be analysed, otherwise null */
export function validateImageFile(file: File | Blob): string | null {
  const type = file.type || inferType(file)
  if (!ACCEPTED_IMAGE_TYPES.includes(type)) return 'Unsupported file. Use a PNG, JPG or WebP image.'
  if (file.size > MAX_IMAGE_BYTES) return `This file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 10 MB.`
  if (file.size === 0) return 'This file is empty.'
  return null
}

function inferType(file: File | Blob): string {
  const name = 'name' in file ? file.name.toLowerCase() : ''
  if (name.endsWith('.png')) return 'image/png'
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg'
  if (name.endsWith('.webp')) return 'image/webp'
  return ''
}

type Decoded = ImageBitmap | HTMLImageElement

async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file)
    } catch {
      /* fall back to an <img> below */
    }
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

interface Bucket { count: number; r: number; g: number; b: number }

const isNearWhite = (c: Bucket) => Math.min(c.r, c.g, c.b) > 236
const isNearBlack = (c: Bucket) => Math.max(c.r, c.g, c.b) < 28
const isLowSaturation = (c: Bucket) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 22

/**
 * Downscale to at most 96px on the long edge, quantise each channel to 4 bits,
 * count the buckets and return the most frequent chromatic colours. Near-white,
 * near-black and grey buckets are dropped unless nothing else remains (so a
 * monochrome logo still yields a result).
 */
export async function extractDominantColors(file: File | Blob, count = 6): Promise<DominantColor[]> {
  const invalid = validateImageFile(file)
  if (invalid) throw new Error(invalid)

  let source: Decoded
  try {
    source = await decode(file)
  } catch {
    throw new Error('Could not read this image. The file may be damaged or not a real image.')
  }

  const srcW = 'naturalWidth' in source ? source.naturalWidth : source.width
  const srcH = 'naturalHeight' in source ? source.naturalHeight : source.height
  if (!srcW || !srcH) throw new Error('The image has no pixels to analyse.')

  const scale = Math.min(1, 96 / Math.max(srcW, srcH))
  const w = Math.max(1, Math.round(srcW * scale))
  const h = Math.max(1, Math.round(srcH * scale))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas is not available in this browser.')
  ctx.drawImage(source, 0, 0, w, h)
  if ('close' in source) source.close()

  const { data } = ctx.getImageData(0, 0, w, h)
  const buckets = new Map<number, Bucket>()
  let opaque = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const bucket = buckets.get(key)
    if (bucket) {
      bucket.count++
      bucket.r += r
      bucket.g += g
      bucket.b += b
    } else {
      buckets.set(key, { count: 1, r, g, b })
    }
    opaque++
  }
  if (opaque === 0) throw new Error('The image is fully transparent, so there is no colour to extract.')

  // Average the pixels inside each bucket so the swatch is the real colour, not the bucket centre
  const all: Bucket[] = [...buckets.values()].map((b) => ({ count: b.count, r: b.r / b.count, g: b.g / b.count, b: b.b / b.count }))
  const chromatic = all.filter((c) => !isNearWhite(c) && !isNearBlack(c) && !isLowSaturation(c))
  const pool = chromatic.length > 0 ? chromatic : all
  pool.sort((a, b) => b.count - a.count)

  return pool.slice(0, Math.max(1, count)).map((c) => ({
    hex: rgbToHex({ r: c.r, g: c.g, b: c.b }),
    share: c.count / opaque,
  }))
}
