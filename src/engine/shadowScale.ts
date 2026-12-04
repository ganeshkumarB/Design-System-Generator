/**
 * Builds an elevation scale from shadows found in product code. The scale has four steps
 * (xs, sm, md, lg). Found shadows are ordered by how strong they look and spread across the
 * steps; steps nothing was found for keep the generated value and are marked `generated`
 * so the UI can say they were not in the code. Extra generated steps (xl) are kept, marked.
 */
import type { ShadowToken } from '../types/designSystem'
import { normaliseShadow, parseLength, splitOutside } from '../governance/values'

export const SHADOW_STEPS = ['xs', 'sm', 'md', 'lg'] as const

/** Rough visual weight of a shadow: the strongest layer's vertical offset, blur and spread. Inset layers count half. */
export function shadowStrength(value: string): number {
  let max = 0
  for (const layer of splitOutside(value, /,/)) {
    const parts = splitOutside(layer.trim())
    const inset = parts.includes('inset')
    const lengths = parts.map((p) => parseLength(p)?.px).filter((n): n is number => n !== undefined)
    if (lengths.length < 2) continue
    const [, y = 0, blur = 0, spread = 0] = lengths
    const s = (Math.abs(y) + blur * 0.5 + Math.max(0, spread)) * (inset ? 0.5 : 1)
    max = Math.max(max, s)
  }
  return max
}

export interface FoundShadow { value: string; count: number }

export interface ShadowScaleResult {
  tokens: ShadowToken[]
  /** Step id → the found value placed there */
  placed: Record<string, string>
  /** Found values left out because the scale holds four */
  dropped: string[]
}

/**
 * `found` may hold duplicates written differently; they are merged. With four or more distinct
 * shadows the scale takes four spread evenly from weakest to strongest. With fewer, each goes to
 * the step whose generated shadow is closest in strength, keeping their order.
 */
export function completeShadowScale(found: FoundShadow[], generated: ShadowToken[]): ShadowScaleResult {
  const byNorm = new Map<string, FoundShadow>()
  for (const f of found) {
    const v = f.value.trim()
    if (!v || /^(none|0|initial|inherit|unset)$/i.test(v) || /var\(|\$/.test(v)) continue
    const key = normaliseShadow(v)
    const prev = byNorm.get(key)
    if (prev) prev.count += f.count
    else byNorm.set(key, { value: v, count: f.count })
  }
  const distinct = [...byNorm.values()].sort((a, b) => shadowStrength(a.value) - shadowStrength(b.value) || b.count - a.count)
  const steps = SHADOW_STEPS.map((id) => generated.find((g) => g.id === id) ?? { id, name: `Shadow ${id.toUpperCase()}`, value: 'none' })
  const placed: Record<string, string> = {}
  const dropped: string[] = []

  if (distinct.length >= steps.length) {
    const picks = steps.map((_, i) => Math.round((i * (distinct.length - 1)) / (steps.length - 1)))
    steps.forEach((s, i) => { placed[s.id] = distinct[picks[i]].value })
    distinct.forEach((d, i) => { if (!picks.includes(i)) dropped.push(d.value) })
  } else {
    // Place each found shadow in order, never before the previous one and leaving room for the rest
    let from = 0
    distinct.forEach((d, i) => {
      const last = steps.length - (distinct.length - i)
      let best = from
      for (let k = from; k <= last; k++) {
        if (Math.abs(shadowStrength(steps[k].value) - shadowStrength(d.value)) < Math.abs(shadowStrength(steps[best].value) - shadowStrength(d.value))) best = k
      }
      placed[steps[best].id] = d.value
      from = best + 1
    })
  }

  const tokens: ShadowToken[] = steps.map((s) => (placed[s.id] ? { id: s.id, name: s.name, value: placed[s.id] } : { ...s, generated: true }))
  for (const g of generated) if (!SHADOW_STEPS.includes(g.id as (typeof SHADOW_STEPS)[number])) tokens.push({ ...g, generated: true })
  return { tokens, placed, dropped }
}
