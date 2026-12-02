/**
 * Change history for the Figma workflow: pure diffing of two systems into
 * `ChangeRecord`s, report rendering, and a small localStorage-backed log with
 * an in-memory fallback for Node and private browsing.
 *
 * Paths follow the snapshot convention: semantic tokens are tagged with the
 * theme (`color.text.primary@dark`); everything else is compared on the base
 * theme's raw value. Caps: 500 records and 20 snapshots per system.
 */
import type { DesignSystem } from '../../types/designSystem'
import { buildTokenIndex } from '../../engine/tokenModel'
import { newId } from '../../utils/id'
import type { ChangeRecord, TokenSnapshot } from '../types/figma.types'

const baseThemeOf = (ds: DesignSystem) => ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]

/** Raw-value map keyed `path` / `path@theme` for one system */
function rawMap(ds: DesignSystem): Map<string, string> {
  const out = new Map<string, string>()
  for (const e of buildTokenIndex(ds, baseThemeOf(ds))) if (e.tier !== 'semantic') out.set(e.path, e.value)
  for (const t of ds.themes) for (const e of buildTokenIndex(ds, t)) if (e.tier === 'semantic') out.set(`${e.path}@${t.id}`, e.value)
  return out
}

/** Records for every token whose raw value differs between `prev` and `next` (added and removed tokens included) */
export function diffSystems(prev: DesignSystem, next: DesignSystem, source: ChangeRecord['source'], action: string): ChangeRecord[] {
  const a = rawMap(prev), b = rawMap(next)
  const at = new Date().toISOString()
  const out: ChangeRecord[] = []
  for (const [path, before] of a) {
    const after = b.get(path)
    if (after === undefined) out.push({ id: newId('chg'), at, systemId: next.id, path, previous: before, next: null, source, action })
    else if (after !== before) out.push({ id: newId('chg'), at, systemId: next.id, path, previous: before, next: after, source, action })
  }
  for (const [path, after] of b) if (!a.has(path)) out.push({ id: newId('chg'), at, systemId: next.id, path, previous: null, next: after, source, action })
  return out
}

export interface ChangeSummary { total: number; modified: number; added: number; removed: number; bySource: Record<string, number>; byGroup: Record<string, number>; first?: string; last?: string }

/** Counts by kind, source and top-level group, plus the time span */
export function changeStats(records: ChangeRecord[]): ChangeSummary {
  const s: ChangeSummary = { total: records.length, modified: 0, added: 0, removed: 0, bySource: {}, byGroup: {} }
  for (const r of records) {
    if (r.previous === null) s.added++
    else if (r.next === null) s.removed++
    else s.modified++
    s.bySource[r.source] = (s.bySource[r.source] ?? 0) + 1
    const g = r.path.split('.')[0]
    s.byGroup[g] = (s.byGroup[g] ?? 0) + 1
  }
  const times = records.map((r) => r.at).sort()
  if (times.length) { s.first = times[0]; s.last = times[times.length - 1] }
  return s
}

/** One-line human summary, e.g. `12 changes · 10 modified, 2 added · 2 sources · 3 groups` */
export function summarizeChanges(records: ChangeRecord[]): string {
  const s = changeStats(records)
  if (!s.total) return 'No changes recorded'
  const kinds = [s.modified && `${s.modified} modified`, s.added && `${s.added} added`, s.removed && `${s.removed} removed`].filter(Boolean).join(', ')
  const sources = Object.keys(s.bySource).length, groups = Object.keys(s.byGroup).length
  return `${s.total} change${s.total === 1 ? '' : 's'} · ${kinds} · ${sources} source${sources === 1 ? '' : 's'} · ${groups} group${groups === 1 ? '' : 's'}`
}

const fmt = (v: string | null) => (v === null ? '—' : `\`${v}\``)

/** Markdown change report grouped by day, newest first */
export function changeReportMarkdown(records: ChangeRecord[], systemName: string): string {
  const s = changeStats(records)
  const lines = [`# ${systemName} · token changes`, '', `${s.total} change${s.total === 1 ? '' : 's'}: ${s.modified} modified, ${s.added} added, ${s.removed} removed.`]
  if (s.first) lines.push(`From ${s.first.slice(0, 10)} to ${s.last!.slice(0, 10)}.`)
  lines.push('')
  const byDay = new Map<string, ChangeRecord[]>()
  for (const r of [...records].sort((x, y) => y.at.localeCompare(x.at))) { const d = r.at.slice(0, 10); byDay.set(d, [...(byDay.get(d) ?? []), r]) }
  for (const [day, list] of byDay) {
    lines.push(`## ${day}`, '', '| Token | Previous | Next | Source | Action |', '|---|---|---|---|---|')
    for (const r of list) lines.push(`| \`${r.path}\` | ${fmt(r.previous)} | ${fmt(r.next)} | ${r.source} | ${r.action.replace(/\|/g, '\\|')} |`)
    lines.push('')
  }
  return lines.join('\n')
}

/** JSON change report with summary and records */
export function changeReportJson(records: ChangeRecord[]): string {
  return JSON.stringify({ $format: 'dsg-change-report', $formatVersion: 1, generated: new Date().toISOString(), summary: changeStats(records), records }, null, 2) + '\n'
}

/* ------------------------------------------------------------------ storage */

export const CHANGES_KEY = 'dsg.figma.changes.v1'
export const SNAPSHOTS_KEY = 'dsg.figma.snapshots.v1'
export const MAX_RECORDS = 500
export const MAX_SNAPSHOTS = 20

interface Store { get(key: string): string | null; set(key: string, value: string): void }

const memory = new Map<string, string>()
const memoryStore: Store = { get: (k) => memory.get(k) ?? null, set: (k, v) => { memory.set(k, v) } }

function storage(): Store {
  if (typeof localStorage === 'undefined') return memoryStore
  try {
    localStorage.getItem(CHANGES_KEY)
    return { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) }
  } catch { return memoryStore }
}

/**
 * Per-system change log and snapshot store. Pass a custom `Store` for tests;
 * by default it uses localStorage and falls back to memory when that is
 * unavailable or throws (private mode, quota).
 */
export class ChangeLog {
  private store: Store
  constructor(store?: Store) { this.store = store ?? storage() }

  private readAll<T>(key: string): Record<string, T[]> {
    try { const raw = this.store.get(key); return raw ? (JSON.parse(raw) as Record<string, T[]>) : {} } catch { return {} }
  }
  private writeAll<T>(key: string, all: Record<string, T[]>) {
    try { this.store.set(key, JSON.stringify(all)) } catch { memoryStore.set(key, JSON.stringify(all)); this.store = memoryStore }
  }

  /** Records for one system, oldest first */
  load(systemId: string): ChangeRecord[] { return this.readAll<ChangeRecord>(CHANGES_KEY)[systemId] ?? [] }

  /** Append records (grouped by their systemId), keeping the newest 500 per system */
  append(records: ChangeRecord[]): void {
    if (!records.length) return
    const all = this.readAll<ChangeRecord>(CHANGES_KEY)
    for (const r of records) all[r.systemId] = [...(all[r.systemId] ?? []), r].slice(-MAX_RECORDS)
    this.writeAll(CHANGES_KEY, all)
  }

  clear(systemId: string): void {
    const all = this.readAll<ChangeRecord>(CHANGES_KEY)
    delete all[systemId]
    this.writeAll(CHANGES_KEY, all)
  }

  /** Snapshots for one system, oldest first */
  snapshots(systemId: string): TokenSnapshot[] { return this.readAll<TokenSnapshot>(SNAPSHOTS_KEY)[systemId] ?? [] }

  /** Save or replace (by id) a snapshot, keeping the newest 20 per system */
  saveSnapshot(snapshot: TokenSnapshot): void {
    const all = this.readAll<TokenSnapshot>(SNAPSHOTS_KEY)
    const list = (all[snapshot.systemId] ?? []).filter((s) => s.id !== snapshot.id)
    all[snapshot.systemId] = [...list, snapshot].slice(-MAX_SNAPSHOTS)
    this.writeAll(SNAPSHOTS_KEY, all)
  }

  getSnapshot(id: string): TokenSnapshot | undefined {
    for (const list of Object.values(this.readAll<TokenSnapshot>(SNAPSHOTS_KEY))) { const hit = list.find((s) => s.id === id); if (hit) return hit }
    return undefined
  }

  deleteSnapshot(id: string): void {
    const all = this.readAll<TokenSnapshot>(SNAPSHOTS_KEY)
    for (const k of Object.keys(all)) all[k] = all[k].filter((s) => s.id !== id)
    this.writeAll(SNAPSHOTS_KEY, all)
  }
}

/** In-memory store for tests and for callers that must not touch localStorage */
export function memoryChangeLog(): ChangeLog {
  const m = new Map<string, string>()
  return new ChangeLog({ get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v) } })
}
