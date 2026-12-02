/**
 * Snapshots and diffs. A snapshot is a flat path → value map resolved for the
 * base theme plus one semantic map per theme. Diffing flattens both sides to
 * `path` (theme-independent) and `path@theme` (semantic) keys, so a Tokens
 * Studio file with `theme-light`/`theme-dark` sets compares against the local
 * system without manual mapping.
 *
 * Limits: renames are detected by identical value and type only, so two
 * tokens that legitimately share a value may be paired as a rename. Three-way
 * diffs mark local-only changes `unchanged` (remote has nothing new for them).
 */
import type { DesignSystem } from '../../types/designSystem'
import { buildTokenIndex } from '../../engine/tokenModel'
import { newId } from '../../utils/id'
import type { DiffKind, DiffResult, ParsedToken, TokenDiff, TokenSnapshot } from '../types/figma.types'
import { toSystemPath } from '../import/tokenMapper'

const baseThemeOf = (ds: DesignSystem) => ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]

/** Snapshot the current system: base-theme resolved values plus per-theme semantic maps (resolved) */
export function snapshotFromSystem(ds: DesignSystem, name: string, source: TokenSnapshot['source'] = 'local'): TokenSnapshot {
  const base = baseThemeOf(ds)
  const tokens: TokenSnapshot['tokens'] = {}
  for (const e of buildTokenIndex(ds, base)) tokens[e.path] = { value: e.resolved, type: e.type }
  const themes: Record<string, Record<string, string>> = {}
  for (const t of ds.themes) {
    themes[t.id] = {}
    for (const e of buildTokenIndex(ds, t)) if (e.tier === 'semantic') themes[t.id][e.path] = e.resolved
  }
  return { id: newId('snap'), name, source, createdAt: new Date().toISOString(), systemId: ds.id, tokens, themes }
}

/** Strip a `theme-`/`themes-` prefix so set names line up with theme ids */
export const normalizeSetName = (set: string) => set.toLowerCase().replace(/^themes?[-_. ]/, '')

/**
 * Snapshot a parsed token list. Paths are translated to system paths; tokens
 * from a theme set (or W3C `theme.<id>` group) go into `themes[<id>]`, the
 * rest into `tokens`.
 */
export function snapshotFromTokens(tokens: ParsedToken[], name: string, source: TokenSnapshot['source'], systemId: string): TokenSnapshot {
  const out: TokenSnapshot['tokens'] = {}
  const themes: Record<string, Record<string, string>> = {}
  for (const t of tokens) {
    if (t.value === '') continue
    const sys = toSystemPath(t.path)
    const set = sys.theme ?? (t.set && t.set !== 'global' && t.set !== 'base' ? normalizeSetName(t.set) : undefined)
    if (set) {
      ;(themes[set] ??= {})[sys.path] = t.value
      // The first theme seen also provides the base value so theme-independent tokens still compare
      if (!(sys.path in out)) out[sys.path] = { value: t.value, type: t.type }
    } else out[sys.path] = { value: t.value, type: t.type }
  }
  return { id: newId('snap'), name, source, createdAt: new Date().toISOString(), systemId, tokens: out, themes: Object.keys(themes).length ? themes : undefined }
}

interface Flat { value: string; type: string }

/** Flatten to `path` and `path@theme` keys; paths present in any theme map are only emitted per theme */
export function flattenSnapshot(s: TokenSnapshot): Map<string, Flat> {
  const out = new Map<string, Flat>()
  const themed = new Set<string>()
  for (const map of Object.values(s.themes ?? {})) for (const p of Object.keys(map)) themed.add(p)
  for (const [p, v] of Object.entries(s.tokens)) if (!themed.has(p)) out.set(p, { value: v.value, type: v.type })
  for (const [theme, map] of Object.entries(s.themes ?? {})) for (const [p, value] of Object.entries(map)) out.set(`${p}@${theme}`, { value, type: s.tokens[p]?.type ?? 'color' })
  return out
}

/** Whitespace-insensitive, case-insensitive, `0px` ≡ `0` */
const canon = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ').replace(/(^|[\s,(])0px\b/g, '$10')
const emptyCounts = (): Record<DiffKind, number> => ({ added: 0, modified: 0, deleted: 0, renamed: 0, conflict: 0, unchanged: 0 })

/** Two-way diff, local vs remote, with rename detection */
export function diffSnapshots(local: TokenSnapshot, remote: TokenSnapshot): DiffResult {
  const L = flattenSnapshot(local), R = flattenSnapshot(remote)
  const entries: TokenDiff[] = []
  const deleted: TokenDiff[] = []
  const added: TokenDiff[] = []
  for (const [path, l] of L) {
    const r = R.get(path)
    if (!r) deleted.push({ path, kind: 'deleted', local: l.value, remote: null, type: l.type })
    else entries.push({ path, kind: canon(l.value) === canon(r.value) ? 'unchanged' : 'modified', local: l.value, remote: r.value, type: l.type })
  }
  for (const [path, r] of R) if (!L.has(path)) added.push({ path, kind: 'added', local: null, remote: r.value, type: r.type })

  // Rename detection: a deleted + added pair with identical value and type
  const unusedDeleted = new Set(deleted)
  for (const a of added) {
    const match = [...unusedDeleted].find((d) => canon(d.local ?? '') === canon(a.remote ?? '') && d.type === a.type && (d.path.includes('@') === a.path.includes('@')))
    if (match) { unusedDeleted.delete(match); entries.push({ path: a.path, kind: 'renamed', local: match.local, remote: a.remote, renamedFrom: match.path, type: a.type }) } else entries.push(a)
  }
  entries.push(...unusedDeleted)

  const counts = emptyCounts()
  for (const e of entries) counts[e.kind]++
  return { entries, counts, localName: local.name, remoteName: remote.name }
}

/**
 * Three-way diff against a common base. Both sides changed to different
 * values → `conflict`; only remote changed → added/modified/deleted; only
 * local changed, or both changed to the same value → `unchanged`.
 */
export function diffThreeWay(base: TokenSnapshot, local: TokenSnapshot, remote: TokenSnapshot): DiffResult {
  const B = flattenSnapshot(base), L = flattenSnapshot(local), R = flattenSnapshot(remote)
  const paths = new Set([...B.keys(), ...L.keys(), ...R.keys()])
  const entries: TokenDiff[] = []
  for (const path of paths) {
    const b = B.get(path)?.value ?? null, l = L.get(path)?.value ?? null, r = R.get(path)?.value ?? null
    const type = L.get(path)?.type ?? R.get(path)?.type ?? B.get(path)?.type
    const eq = (x: string | null, y: string | null) => (x === null && y === null) || (x !== null && y !== null && canon(x) === canon(y))
    const localChanged = !eq(b, l), remoteChanged = !eq(b, r)
    let kind: DiffKind
    if (!remoteChanged) kind = 'unchanged'
    else if (localChanged && !eq(l, r)) kind = 'conflict'
    else if (eq(l, r)) kind = 'unchanged'
    else if (l === null) kind = 'added'
    else if (r === null) kind = 'deleted'
    else kind = 'modified'
    entries.push({ path, kind, local: l, remote: r, type })
  }
  const counts = emptyCounts()
  for (const e of entries) counts[e.kind]++
  return { entries, counts, localName: local.name, remoteName: remote.name }
}
