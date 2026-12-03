import type { ComponentDefinition } from '../component-generator/types/component.types'

/** Timestamp given to gallery and template definitions, which are not created by anyone */
export const CATALOGUE_TIME = '1970-01-01T00:00:00.000Z'

/** FNV-1a, as 8 hex characters: short, stable and good enough to keep ids apart within one definition */
function hash8(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/**
 * Gallery and template definitions are built with random ids, so the same component would export
 * different files in every session. This swaps each id for one derived from the slug and the order
 * the ids appear in, and rewrites every reference to it, so the definition keeps its shape and its
 * internal links while the export stays the same from one session to the next. Timestamps are fixed
 * for the same reason.
 */
export function withStableIds(def: ComponentDefinition): ComponentDefinition {
  const ids: string[] = []
  const seen = new Set<string>()
  const collect = (v: unknown) => {
    if (Array.isArray(v)) { v.forEach(collect); return }
    if (!v || typeof v !== 'object') return
    for (const [k, x] of Object.entries(v)) {
      if (k === 'id' && typeof x === 'string' && !seen.has(x)) { seen.add(x); ids.push(x) }
      collect(x)
    }
  }
  collect(def)
  const map = new Map<string, string>()
  ids.forEach((id, n) => {
    const prefix = /^([a-z]+)_/.exec(id)?.[1] ?? 'id'
    let next = `${prefix}_${hash8(`${def.slug}:${n}`)}`
    for (let salt = 1; [...map.values()].includes(next); salt++) next = `${prefix}_${hash8(`${def.slug}:${n}:${salt}`)}`
    map.set(id, next)
  })
  // Ids are rewritten wherever they appear as a whole token: values, object keys and paths such as "node_x.content.label"
  const pattern = map.size ? new RegExp(`\\b(?:${[...map.keys()].map((id) => id.replace(/[^a-zA-Z0-9_]/g, '\\$&')).join('|')})\\b`, 'g') : null
  const swap = (s: string) => (pattern ? s.replace(pattern, (id) => map.get(id) ?? id) : s)
  const rewrite = (v: unknown): unknown => {
    if (typeof v === 'string') return swap(v)
    if (Array.isArray(v)) return v.map(rewrite)
    if (!v || typeof v !== 'object') return v
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [swap(k), rewrite(x)]))
  }
  const out = rewrite(JSON.parse(JSON.stringify(def))) as ComponentDefinition
  // A catalogue item has no creation time of its own; a fixed one keeps the exported JSON identical
  return { ...out, createdAt: CATALOGUE_TIME, updatedAt: CATALOGUE_TIME }
}
