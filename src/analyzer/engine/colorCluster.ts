/**
 * Colour clustering plus the OKLab helpers every engine module shares.
 *
 * The extractor quantises pixels to 5 bits per channel (32³ = 32 768 bins).
 * This module merges those bins into perceptual clusters with a greedy pass
 * in OKLab. Greedy clustering depends on order, so bins are visited from most
 * to least frequent: large flat areas seed the clusters and small bins
 * (anti-aliasing, compression noise) attach to the nearest one.
 */
import { hexToRgb, rgbToHex } from '../utils/colorConversion'

export interface Lab { L: number; a: number; b: number }
export interface ColorBin { hex: string; count: number }
export interface ColorCluster { hex: string; count: number; merged: string[] }

/** OKLab merge distance: above JPEG noise, below a visible tint step (≈ one Tailwind shade is 0.06–0.08) */
export const DEFAULT_CLUSTER_THRESHOLD = 0.045
export const BIN_COUNT = 32 * 32 * 32

const LINEAR = new Float64Array(256)
for (let i = 0; i < 256; i++) {
  const v = i / 255
  LINEAR[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}

/** sRGB (0–255 integers) → OKLab. Same matrices as src/engine/color.ts, without the polar step. */
export function rgbToOklab(r: number, g: number, b: number): Lab {
  const R = LINEAR[r], G = LINEAR[g], B = LINEAR[b]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  }
}

export function hexToOklab(hex: string): Lab {
  const { r, g, b } = hexToRgb(hex)
  return rgbToOklab(r, g, b)
}

export const labDistance = (p: Lab, q: Lab) => Math.sqrt((p.L - q.L) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2)

/** 5-bit-per-channel bin index of an sRGB triple */
export const binIndexOf = (r: number, g: number, b: number) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
export const binCentre = (i: number) => ({ r: ((i >> 10) & 31) * 8 + 4, g: ((i >> 5) & 31) * 8 + 4, b: (i & 31) * 8 + 4 })

const BIN_LAB = new Float64Array(BIN_COUNT * 3)
const BIN_LAB_READY = new Uint8Array(BIN_COUNT)

/** OKLab of a bin's centre colour, memoised for the process (a pure function of the index) */
export function binLab(i: number): Lab {
  if (!BIN_LAB_READY[i]) {
    const c = binCentre(i)
    const lab = rgbToOklab(c.r, c.g, c.b)
    BIN_LAB[i * 3] = lab.L
    BIN_LAB[i * 3 + 1] = lab.a
    BIN_LAB[i * 3 + 2] = lab.b
    BIN_LAB_READY[i] = 1
  }
  return { L: BIN_LAB[i * 3], a: BIN_LAB[i * 3 + 1], b: BIN_LAB[i * 3 + 2] }
}

/**
 * Lazily built 32³ lookup from a quantised bin to the index of the nearest
 * reference colour (OKLab distance to the bin centre), or -1 when no
 * reference is closer than `maxDistance`. Bin centres are at most ~0.02 from
 * any pixel in the bin, so thresholds below 0.03 are not meaningful.
 */
export function makeBinClassifier(refs: Lab[], maxDistance: number): (binIndex: number) => number {
  const cache = new Int16Array(BIN_COUNT).fill(-2)
  return (i: number) => {
    const cached = cache[i]
    if (cached !== -2) return cached
    const lab = binLab(i)
    let best = -1, bestD = maxDistance
    for (let k = 0; k < refs.length; k++) {
      const d = labDistance(lab, refs[k])
      if (d < bestD) { bestD = d; best = k }
    }
    cache[i] = best
    return best
  }
}

/**
 * Greedy perceptual clustering. Bins are sorted by count (ties by hex, so the
 * result is deterministic); each bin joins the first existing cluster whose
 * weighted OKLab centroid is within `threshold`, otherwise it seeds a new one.
 * The returned hex is the pixel-weighted mean colour of the cluster, so the
 * swatch is a colour that was actually on screen, not a bin centre.
 * Limits: greedy order means a bin exactly between two clusters joins the
 * larger one; gradients produce a chain of clusters ~threshold apart.
 */
export function clusterColors(bins: ColorBin[], threshold = DEFAULT_CLUSTER_THRESHOLD): ColorCluster[] {
  const sorted = bins.filter((b) => b.count > 0).slice().sort((a, b) => b.count - a.count || (a.hex < b.hex ? -1 : a.hex > b.hex ? 1 : 0))
  const clusters: Array<{ lab: Lab; r: number; g: number; b: number; count: number; merged: string[] }> = []
  for (const bin of sorted) {
    const lab = hexToOklab(bin.hex)
    let best = -1, bestD = threshold
    for (let i = 0; i < clusters.length; i++) {
      const d = labDistance(lab, clusters[i].lab)
      if (d < bestD) { bestD = d; best = i }
    }
    const rgb = hexToRgb(bin.hex)
    if (best < 0) {
      clusters.push({ lab, r: rgb.r * bin.count, g: rgb.g * bin.count, b: rgb.b * bin.count, count: bin.count, merged: [bin.hex] })
      continue
    }
    const c = clusters[best]
    const total = c.count + bin.count
    c.lab = {
      L: (c.lab.L * c.count + lab.L * bin.count) / total,
      a: (c.lab.a * c.count + lab.a * bin.count) / total,
      b: (c.lab.b * c.count + lab.b * bin.count) / total,
    }
    c.r += rgb.r * bin.count
    c.g += rgb.g * bin.count
    c.b += rgb.b * bin.count
    c.count = total
    c.merged.push(bin.hex)
  }
  return clusters
    .map((c) => ({ hex: rgbToHex({ r: c.r / c.count, g: c.g / c.count, b: c.b / c.count }), count: c.count, merged: c.merged }))
    .sort((a, b) => b.count - a.count || (a.hex < b.hex ? -1 : a.hex > b.hex ? 1 : 0))
}
