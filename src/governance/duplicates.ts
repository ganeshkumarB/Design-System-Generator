/**
 * Duplicate component management. Candidates come from the scan's duplicate groups (same name, same
 * structure, similar markup) and from components classified as the same kind whose props or styles
 * overlap. Each member is compared with the suggested shared component on four kinds of evidence.
 * Mapping a duplicate to an approved component is a recorded decision; nothing is ever merged.
 */
import type { ScanResult, ScannedComponent } from '../codebase/types'
import type { Classification } from '../codebase/classify'
import { componentValues } from './collect'
import { normaliseValue } from './tokens'
import { hashContent } from '../codebase/engine/util'

export type EvidenceKey = 'structure' | 'styling' | 'props' | 'function'
export interface SimilarityEvidence { key: EvidenceKey; label: string; /** 0–1, or null when there is nothing to compare */ score: number | null; detail: string }
export interface PairEvidence { componentId: string; versus: string; evidence: SimilarityEvidence[]; overall: number }

export interface DuplicateCandidate {
  id: string
  origin: 'scan' | 'function'
  reason: string
  components: string[]
  /** The member suggested as the one to keep: in a shared module, exported, most used */
  suggested: string
  pairs: PairEvidence[]
  overall: number
}

export type MappingTarget = { kind: 'component'; id: string } | { kind: 'system'; id: string; name: string }
export interface DuplicateMapping { target: MappingTarget; note?: string; at: string }
/** Product component id → the approved component its uses should move to */
export type DuplicateMappings = Record<string, DuplicateMapping>

const IGNORED_PROPS = new Set(['children', 'className', 'class', 'style', 'id', 'ref', 'key', 'sx', 'as'])

function jaccard(a: Set<string>, b: Set<string>): number | null {
  if (!a.size && !b.size) return null
  let both = 0
  for (const x of a) if (b.has(x)) both++
  return both / (a.size + b.size - both)
}

const pct = (n: number) => `${Math.round(n * 100)}%`
const short = (id: string) => id.slice(id.indexOf('#') + 1)

function styleSet(c: ScannedComponent): Set<string> {
  const out = new Set<string>()
  for (const v of componentValues(c)) {
    // Resolved values, so a token and the literal it stands for count as the same style
    const norm = normaliseValue(v.family, v.value) ?? v.value
    out.add(`${v.state}|${v.family}|${norm}`)
  }
  return out
}

/** Evidence that two components do the same job */
export function compareComponents(a: ScannedComponent, b: ScannedComponent, ka?: Classification, kb?: Classification): PairEvidence {
  const evidence: SimilarityEvidence[] = []
  if (a.fingerprint && a.fingerprint === b.fingerprint) evidence.push({ key: 'structure', label: 'Structure', score: 1, detail: 'Identical JSX structure: the same elements, attributes and nesting' })
  else {
    const ea = new Set([...Object.keys(a.elements).map((e) => `el:${e}`), ...a.dependencies.map((d) => `dep:${short(d)}`), ...a.externalDependencies.map((d) => `ext:${d.name}`)])
    const eb = new Set([...Object.keys(b.elements).map((e) => `el:${e}`), ...b.dependencies.map((d) => `dep:${short(d)}`), ...b.externalDependencies.map((d) => `ext:${d.name}`)])
    const s = jaccard(ea, eb)
    const shared = [...ea].filter((x) => eb.has(x)).map((x) => x.slice(x.indexOf(':') + 1))
    evidence.push({ key: 'structure', label: 'Structure', score: s, detail: s === null ? 'Neither renders anything the scan could read' : `${pct(s)} of rendered elements and components in common${shared.length ? ` (${shared.slice(0, 5).join(', ')})` : ''}` })
  }
  const sa = styleSet(a)
  const sb = styleSet(b)
  const st = sa.size && sb.size ? jaccard(sa, sb) : null
  evidence.push({ key: 'styling', label: 'Styling', score: st, detail: st === null ? (sa.size || sb.size ? 'Only one of them has style information in the scan' : 'No style information for either') : `${pct(st)} of style values in common (${[...sa].filter((x) => sb.has(x)).length} shared)` })
  const pa = new Set(a.props.map((p) => p.name).filter((p) => !IGNORED_PROPS.has(p)))
  const pb = new Set(b.props.map((p) => p.name).filter((p) => !IGNORED_PROPS.has(p)))
  const ps = jaccard(pa, pb)
  const sharedProps = [...pa].filter((p) => pb.has(p))
  evidence.push({ key: 'props', label: 'Props', score: ps, detail: ps === null ? 'Neither declares props beyond children and className' : `${sharedProps.length} of ${new Set([...pa, ...pb]).size} props in common${sharedProps.length ? ` (${sharedProps.slice(0, 6).join(', ')})` : ''}` })
  const sameKind = !!ka?.category && ka.category === kb?.category && ka.kind === kb.kind
  const sem = jaccard(new Set([...(a.semantics ?? []), ...a.hooks]), new Set([...(b.semantics ?? []), ...b.hooks]))
  const fn = (sameKind ? 0.6 : 0) + (sem ?? 0) * (sameKind ? 0.4 : 0.6)
  evidence.push({ key: 'function', label: 'Function', score: sameKind || sem !== null ? fn : null, detail: `${sameKind ? `Both classified as ${ka!.kind}` : ka?.kind && kb?.kind ? `Classified as ${ka.kind} and ${kb.kind}` : 'Not both classified'}${sem !== null ? `; ${pct(sem)} of ARIA roles, handlers and hooks in common` : ''}` })
  const scored = evidence.filter((e) => e.score !== null) as Array<SimilarityEvidence & { score: number }>
  return { componentId: a.id, versus: b.id, evidence, overall: scored.length ? scored.reduce((n, e) => n + e.score, 0) / scored.length : 0 }
}

function suggestShared(members: ScannedComponent[], sharedModules: Set<string>): ScannedComponent {
  return [...members].sort((a, b) =>
    Number(sharedModules.has(b.module)) - Number(sharedModules.has(a.module)) || Number(b.exported) - Number(a.exported) ||
    b.usageCount - a.usageCount || b.modules.length - a.modules.length || Number(!!a.deprecated) - Number(!!b.deprecated) || a.id.localeCompare(b.id))[0]
}

/** Components of one kind compared pairwise; only kinds with a manageable number of members */
const MAX_KIND_GROUP = 80
export const FUNCTION_THRESHOLD = 0.6

export function duplicateCandidates(scan: ScanResult, classes: Map<string, Classification>): DuplicateCandidate[] {
  const byId = new Map(scan.components.map((c) => [c.id, c]))
  const sharedModules = new Set(scan.modules.filter((m) => m.kind === 'shared').map((m) => m.id))
  const out: DuplicateCandidate[] = []
  const together = new Set<string>()
  const build = (id: string, origin: DuplicateCandidate['origin'], reason: string, ids: string[]): DuplicateCandidate | null => {
    const members = ids.map((x) => byId.get(x)).filter((c): c is ScannedComponent => !!c)
    if (members.length < 2) return null
    const keep = suggestShared(members, sharedModules)
    const pairs = members.filter((m) => m.id !== keep.id).map((m) => compareComponents(m, keep, classes.get(m.id), classes.get(keep.id)))
    for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) together.add(`${members[i].id}\n${members[j].id}`).add(`${members[j].id}\n${members[i].id}`)
    return { id, origin, reason, components: [keep.id, ...members.filter((m) => m.id !== keep.id).map((m) => m.id)], suggested: keep.id, pairs, overall: pairs.reduce((n, p) => n + p.overall, 0) / pairs.length }
  }
  for (const g of scan.duplicates) {
    const c = build(`dup:${g.id}`, 'scan', g.explanation, g.components)
    if (c) out.push(c)
  }

  // Same kind of component, overlapping props or styles: candidates the structural signals miss
  const kinds = new Map<string, ScannedComponent[]>()
  for (const c of scan.components) {
    const k = classes.get(c.id)
    if (!k?.category || !k.kind || k.category === 'custom' || k.category === 'layout') continue
    const key = `${k.category}:${k.kind}`
    kinds.set(key, [...(kinds.get(key) ?? []), c])
  }
  for (const [key, list] of kinds) {
    if (list.length < 2 || list.length > MAX_KIND_GROUP) continue
    const parent = new Map(list.map((c) => [c.id, c.id]))
    const find = (x: string): string => { let r = x; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(x, r); return r }
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j]
        if (together.has(`${a.id}\n${b.id}`)) continue
        const e = compareComponents(a, b, classes.get(a.id), classes.get(b.id))
        const props = e.evidence.find((x) => x.key === 'props')!.score ?? 0
        const styling = e.evidence.find((x) => x.key === 'styling')!.score ?? 0
        if (e.overall >= FUNCTION_THRESHOLD && (props >= 0.5 || styling >= 0.5)) parent.set(find(a.id), find(b.id))
      }
    }
    const groups = new Map<string, string[]>()
    for (const c of list) { const r = find(c.id); groups.set(r, [...(groups.get(r) ?? []), c.id]) }
    const kind = key.split(':')[1]
    for (const ids of groups.values()) {
      if (ids.length < 2) continue
      const c = build(`fn:${key}:${hashContent(ids.slice().sort().join('\n')).slice(0, 10)}`, 'function', `${ids.length} components classified as ${kind} with overlapping props or styles`, ids)
      if (c) out.push(c)
    }
  }
  return out.sort((a, b) => b.overall - a.overall || b.components.length - a.components.length || a.id.localeCompare(b.id))
}
