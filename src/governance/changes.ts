/**
 * Repository change detection: two scans of the same source compared for what governance cares about.
 * Components added, removed and modified come from the existing scan diff; this adds dependencies,
 * token references per component, token definitions and the drift a change introduced or resolved.
 * It runs when someone runs a new scan: there is no webhook or schedule behind it.
 */
import type { ScanDiff, ScanResult, ScannedComponent } from '../codebase/types'
import { diffScans } from '../codebase/engine/report'
import { componentValues } from './collect'
import type { DriftFinding, DriftReport } from './drift'

export interface DependencyChange { name: string; kind: 'added' | 'removed' | 'changed'; before?: string; after?: string; dev: boolean }
export interface TokenRefChange { componentId: string; name: string; file: string; added: string[]; removed: string[] }
export interface TokenDefinitionChange { name: string; kind: 'added' | 'removed' | 'changed'; before?: string; after?: string; file: string; line?: number }

export interface RepositoryChanges {
  from: { id: string; createdAt: string }
  to: { id: string; createdAt: string }
  diff: ScanDiff
  dependencies: DependencyChange[]
  /** False when either scan predates dependency recording, so the list cannot be trusted */
  dependenciesAvailable: boolean
  tokenReferences: TokenRefChange[]
  tokenDefinitions: TokenDefinitionChange[]
  tokenDefinitionsAvailable: boolean
  /** Same source on both sides; comparing different projects says little */
  sameSource: boolean
}

/** Variables and theme utilities a component is styled with */
export function tokenNamesOf(c: ScannedComponent): Set<string> {
  const out = new Set<string>()
  for (const t of c.tokenRefs) if (t.kind === 'css-var') out.add(t.value)
  for (const t of c.tokenRefs) if (t.kind === 'tailwind-class') out.add(t.value)
  for (const v of componentValues(c)) if (v.via) out.add(v.via)
  return out
}

export function repositoryChanges(before: ScanResult, after: ScanResult): RepositoryChanges {
  const diff = diffScans(before, after)

  const deps = (s: ScanResult) => new Map((s.packages ?? []).map((p) => [p.name, p]))
  const a = deps(before)
  const b = deps(after)
  const dependencies: DependencyChange[] = []
  for (const [name, p] of b) {
    const old = a.get(name)
    if (!old) dependencies.push({ name, kind: 'added', after: p.version, dev: p.dev })
    else if (old.version !== p.version) dependencies.push({ name, kind: 'changed', before: old.version, after: p.version, dev: p.dev })
  }
  for (const [name, p] of a) if (!b.has(name)) dependencies.push({ name, kind: 'removed', before: p.version, dev: p.dev })
  dependencies.sort((x, y) => Number(x.dev) - Number(y.dev) || x.kind.localeCompare(y.kind) || x.name.localeCompare(y.name))

  const old = new Map(before.components.map((c) => [c.id, c]))
  const tokenReferences: TokenRefChange[] = []
  for (const c of after.components) {
    const prev = old.get(c.id)
    if (!prev) continue
    const x = tokenNamesOf(prev)
    const y = tokenNamesOf(c)
    const added = [...y].filter((t) => !x.has(t)).sort()
    const removed = [...x].filter((t) => !y.has(t)).sort()
    if (added.length || removed.length) tokenReferences.push({ componentId: c.id, name: c.name, file: c.file, added, removed })
  }

  const defs = (s: ScanResult) => { const m = new Map<string, { value: string; file: string; line: number }>(); for (const t of s.tokens ?? []) { const k = `${t.name}\n${t.selector}\n${t.file}`; if (!m.has(k)) m.set(k, t) } return m }
  const da = defs(before)
  const db = defs(after)
  const tokenDefinitions: TokenDefinitionChange[] = []
  for (const [k, t] of db) {
    const name = k.split('\n')[0]
    const prev = da.get(k)
    if (!prev) tokenDefinitions.push({ name, kind: 'added', after: t.value, file: t.file, line: t.line })
    else if (prev.value !== t.value) tokenDefinitions.push({ name, kind: 'changed', before: prev.value, after: t.value, file: t.file, line: t.line })
  }
  for (const [k, t] of da) if (!db.has(k)) tokenDefinitions.push({ name: k.split('\n')[0], kind: 'removed', before: t.value, file: t.file, line: t.line })
  tokenDefinitions.sort((x, y) => x.kind.localeCompare(y.kind) || x.name.localeCompare(y.name))

  return {
    from: { id: before.id, createdAt: before.createdAt },
    to: { id: after.id, createdAt: after.createdAt },
    diff,
    dependencies,
    dependenciesAvailable: before.packages !== undefined && after.packages !== undefined,
    tokenReferences,
    tokenDefinitions,
    tokenDefinitionsAvailable: before.tokens !== undefined && after.tokens !== undefined,
    sameSource: before.source.kind === after.source.kind && before.source.label === after.source.label,
  }
}

/** Drift findings that appeared or went away between two governance runs */
export function driftDelta(before: DriftReport, after: DriftReport): { introduced: DriftFinding[]; resolved: DriftFinding[] } {
  const a = new Set(before.findings.map((f) => f.id))
  const b = new Set(after.findings.map((f) => f.id))
  return { introduced: after.findings.filter((f) => !a.has(f.id)), resolved: before.findings.filter((f) => !b.has(f.id)) }
}
