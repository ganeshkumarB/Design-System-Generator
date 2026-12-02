/**
 * Duplicate detection for colours (exact hex and OKLab distance) and for
 * numeric scales (exact and within a tolerance). Pure and order-stable: results
 * are sorted by the ids they involve so issue ids stay deterministic.
 */
import { hexToOklch } from '../../engine/color'
import { normalizedHex } from './colorContrast'

export interface ColorItem { id: string; hex: string }
export interface ColorPair { a: ColorItem; b: ColorItem; distance: number }

/** Euclidean distance in OKLab (L, a, b), the ΔE-style measure used throughout */
export function oklabDistance(hexA: string, hexB: string): number {
  const A = hexToOklch(hexA), B = hexToOklch(hexB)
  const ar = (A.h * Math.PI) / 180, br = (B.h * Math.PI) / 180
  const dl = A.l - B.l
  const da = A.c * Math.cos(ar) - B.c * Math.cos(br)
  const db = A.c * Math.sin(ar) - B.c * Math.sin(br)
  return Math.sqrt(dl * dl + da * da + db * db)
}

/** Groups of items sharing the same normalised hex (groups of size ≥ 2 only) */
export function exactColorDuplicates(items: ColorItem[]): ColorItem[][] {
  const byHex = new Map<string, ColorItem[]>()
  for (const it of items) {
    const hex = normalizedHex(it.hex)
    if (!hex) continue
    const list = byHex.get(hex) ?? []
    list.push(it)
    byHex.set(hex, list)
  }
  return [...byHex.values()].filter((g) => g.length > 1).map((g) => [...g].sort((x, y) => x.id.localeCompare(y.id))).sort((x, y) => x[0].id.localeCompare(y[0].id))
}

/** Pairs closer than `threshold` in OKLab that are not exact duplicates */
export function nearColorDuplicates(items: ColorItem[], threshold: number): ColorPair[] {
  const out: ColorPair[] = []
  const valid = items.map((it) => ({ ...it, hex: normalizedHex(it.hex) })).filter((it): it is ColorItem => it.hex !== null)
  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      if (valid[i].hex === valid[j].hex) continue
      const d = oklabDistance(valid[i].hex, valid[j].hex)
      if (d < threshold) {
        const [a, b] = valid[i].id < valid[j].id ? [valid[i], valid[j]] : [valid[j], valid[i]]
        out.push({ a, b, distance: d })
      }
    }
  }
  return out.sort((x, y) => x.a.id.localeCompare(y.a.id) || x.b.id.localeCompare(y.b.id))
}

export interface NumberItem { id: string; value: number }

/** Groups of numeric tokens with the same value (within `tolerance`, default exact) */
export function numericDuplicates(items: NumberItem[], tolerance = 0): NumberItem[][] {
  const sorted = [...items].sort((a, b) => a.value - b.value || a.id.localeCompare(b.id))
  const groups: NumberItem[][] = []
  for (const it of sorted) {
    const g = groups[groups.length - 1]
    if (g && Math.abs(g[0].value - it.value) <= tolerance) g.push(it)
    else groups.push([it])
  }
  return groups.filter((g) => g.length > 1)
}
