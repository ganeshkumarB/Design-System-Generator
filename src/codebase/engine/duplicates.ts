/**
 * Duplicate detection. Three signals, cheapest first:
 *  - same-name: one component name defined in more than one file
 *  - same-structure: identical normalised JSX fingerprint (tags, attribute names, nesting)
 *  - similar: Jaccard similarity ≥ 0.8 over element tags, prop names and rendered components, with similar size
 * Trivially small components are ignored for the structural signals. The similarity pass uses prefix
 * filtering over rare-first features, so it stays near-linear on large inputs.
 */
import type { DuplicateGroup } from '../types'
import { hashContent } from './util'

export interface DupInput {
  id: string
  name: string
  file: string
  fingerprint: string
  jsxCount: number
  /** `el:div`, `prop:size`, `dep:Button` */
  features: string[]
  /** Excluded from the same-name signal (framework files where the name is a convention) */
  conventionalName?: boolean
}

export const MIN_JSX_FOR_STRUCTURE = 3
export const MIN_FEATURES_FOR_SIMILARITY = 6
export const SIMILARITY_THRESHOLD = 0.8
const MAX_BUCKET = 60
const MAX_GROUP = 40

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0
  const [small, large] = a.size <= b.size ? [a, b] : [b, a]
  for (const x of small) if (large.has(x)) inter++
  const union = a.size + b.size - inter
  return union === 0 ? 0 : inter / union
}

const round = (n: number): number => Math.round(n * 100) / 100
const fileList = (items: DupInput[]): string => {
  const files = [...new Set(items.map((c) => c.file))]
  return files.length <= 3 ? files.join(', ') : `${files.slice(0, 3).join(', ')} and ${files.length - 3} more`
}

export function findDuplicates(comps: DupInput[]): { groups: DuplicateGroup[]; warnings: string[] } {
  const groups: DuplicateGroup[] = []
  const warnings: string[] = []
  const featureSets = new Map<string, Set<string>>()
  const setOf = (c: DupInput): Set<string> => {
    let s = featureSets.get(c.id)
    if (!s) { s = new Set(c.features); featureSets.set(c.id, s) }
    return s
  }

  // same-name
  const byName = new Map<string, DupInput[]>()
  for (const c of comps) {
    if (c.conventionalName) continue
    const list = byName.get(c.name)
    if (list) list.push(c); else byName.set(c.name, [c])
  }
  const sameNameKeys = new Set<string>()
  for (const [name, list] of byName) {
    if (new Set(list.map((c) => c.file)).size < 2) continue
    const identical = list.every((c) => c.fingerprint && c.fingerprint === list[0].fingerprint)
    let similarity = 1
    if (!identical) {
      similarity = 1
      for (let i = 1; i < list.length && i < MAX_GROUP; i++) similarity = Math.min(similarity, jaccard(setOf(list[0]), setOf(list[i])))
    }
    const ids = list.map((c) => c.id).sort()
    sameNameKeys.add(ids.join('|'))
    groups.push({
      id: `same-name:${name}`, reason: 'same-name', similarity: round(similarity), components: ids,
      explanation: `${list.length} components are named ${name} (${fileList(list)})${identical ? ' and render the same structure' : ''}; a shared name makes imports ambiguous and often hides a copy.`,
    })
  }

  // same-structure
  const byPrint = new Map<string, DupInput[]>()
  for (const c of comps) {
    if (!c.fingerprint || c.jsxCount < MIN_JSX_FOR_STRUCTURE) continue
    const list = byPrint.get(c.fingerprint)
    if (list) list.push(c); else byPrint.set(c.fingerprint, [c])
  }
  for (const [print, list] of byPrint) {
    if (list.length < 2) continue
    const ids = list.map((c) => c.id).sort()
    if (sameNameKeys.has(ids.join('|'))) continue
    const names = [...new Set(list.map((c) => c.name))]
    groups.push({
      id: `same-structure:${print}`, reason: 'same-structure', similarity: 1, components: ids,
      explanation: `${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more` : ''} render an identical element structure (same tags, attributes and nesting, ${list[0].jsxCount} elements); they could likely be one component.`,
    })
  }

  // similar: one representative per distinct structure and feature set
  const reps = new Map<string, DupInput>()
  for (const c of comps) {
    if (c.jsxCount < MIN_JSX_FOR_STRUCTURE || c.features.length < MIN_FEATURES_FOR_SIMILARITY) continue
    const key = `${c.fingerprint}|${hashContent([...c.features].sort().join(','))}`
    if (!reps.has(key)) reps.set(key, c)
  }
  const frequency = new Map<string, number>()
  for (const c of reps.values()) for (const f of setOf(c)) frequency.set(f, (frequency.get(f) ?? 0) + 1)
  const buckets = new Map<string, DupInput[]>()
  let skipped = 0
  for (const c of reps.values()) {
    const ordered = [...setOf(c)].sort((a, b) => (frequency.get(a)! - frequency.get(b)!) || (a < b ? -1 : 1))
    const prefix = ordered.length - Math.ceil(SIMILARITY_THRESHOLD * ordered.length) + 1
    for (let i = 0; i < prefix; i++) {
      const list = buckets.get(ordered[i])
      if (!list) buckets.set(ordered[i], [c])
      else if (list.length < MAX_BUCKET) list.push(c)
      else skipped++
    }
  }
  if (skipped) warnings.push(`Similarity check skipped ${skipped} comparisons in very common feature buckets; some similar components may not be grouped.`)
  const parent = new Map<string, string>()
  const find = (x: string): string => { let r = x; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(x, r); return r }
  const pairScore = new Map<string, number>()
  const seenPair = new Set<string>()
  for (const list of buckets.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j]
        if (a.name === b.name && a.file !== b.file) continue
        if (a.fingerprint === b.fingerprint) continue
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`
        if (seenPair.has(key)) continue
        seenPair.add(key)
        const sizeRatio = Math.min(a.jsxCount, b.jsxCount) / Math.max(a.jsxCount, b.jsxCount)
        if (sizeRatio < 0.7) continue
        const sim = jaccard(setOf(a), setOf(b))
        if (sim < SIMILARITY_THRESHOLD) continue
        if (!parent.has(a.id)) parent.set(a.id, a.id)
        if (!parent.has(b.id)) parent.set(b.id, b.id)
        const ra = find(a.id), rb = find(b.id)
        if (ra !== rb) parent.set(ra, rb)
        pairScore.set(key, sim)
      }
    }
  }
  const clusters = new Map<string, string[]>()
  for (const id of parent.keys()) {
    const r = find(id)
    const list = clusters.get(r)
    if (list) list.push(id); else clusters.set(r, [id])
  }
  const byId = new Map(comps.map((c) => [c.id, c]))
  const minByRoot = new Map<string, number>()
  for (const [key, sim] of pairScore) {
    const r = find(key.slice(0, key.indexOf('|')))
    minByRoot.set(r, Math.min(minByRoot.get(r) ?? 1, sim))
  }
  for (const ids of clusters.values()) {
    if (ids.length < 2) continue
    ids.sort()
    const min = minByRoot.get(find(ids[0])) ?? SIMILARITY_THRESHOLD
    const names = [...new Set(ids.map((id) => byId.get(id)!.name))]
    groups.push({
      id: `similar:${hashContent(ids.join('|'))}`, reason: 'similar', similarity: round(min), components: ids.slice(0, MAX_GROUP),
      explanation: `${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more` : ''} share at least ${Math.round(min * 100)}% of their elements, props and child components and are of similar size; check whether they are variants of one component.`,
    })
  }
  const order = { 'same-name': 0, 'same-structure': 1, similar: 2 }
  groups.sort((a, b) => order[a.reason] - order[b.reason] || b.components.length - a.components.length || (a.id < b.id ? -1 : 1))
  return { groups, warnings }
}
