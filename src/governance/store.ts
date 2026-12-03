/**
 * Governance state. Rules are kept per design system; duplicate mappings and deprecation marks per
 * scanned source, so they survive re-scans of the same project. All of that is small and lives in
 * localStorage under `dsg.` keys (so workspace backups include it). Versions carry a copy of the
 * design system and a compact scan, so they go to IndexedDB (`dsg-governance`), which backups do not include.
 */
import { useSyncExternalStore } from 'react'
import { readJson, writeJson, type WriteResult } from '../workspace/storage'
import type { DuplicateMappings, DuplicateMapping } from './duplicates'
import type { DeprecationMark, Deprecations } from './health'
import type { GovernanceRules } from './rules'
import type { GovernanceVersion } from './versions'
import type { ConsolidationDecisions, ConsolidationFamily } from './consolidate'

const RULES_KEY = 'dsg.governance.rules.v1'
const MAPPINGS_KEY = 'dsg.governance.mappings.v1'
const DEPRECATIONS_KEY = 'dsg.governance.deprecations.v1'
const HISTORY_KEY = 'dsg.governance.history.v1'
const CONSOLIDATION_KEY = 'dsg.governance.consolidation.v1'
export const MAX_HISTORY = 500

export type HistoryKind = 'rules' | 'mapping' | 'deprecation' | 'version' | 'restore' | 'approval' | 'report'
export interface HistoryEntry { id: string; at: string; kind: HistoryKind; title: string; detail?: string; systemId?: string; source?: string }

type Keyed<T> = Record<string, T>

/** A small keyed localStorage store with change notification */
function keyed<T>(key: string, empty: T) {
  let cache: Keyed<T> | null = null
  const listeners = new Set<() => void>()
  const all = (): Keyed<T> => (cache ??= readJson<Keyed<T>>(key, {}))
  return {
    get: (k: string): T => all()[k] ?? empty,
    put(k: string, value: T | null): WriteResult {
      const next = { ...all() }
      if (value === null) delete next[k]; else next[k] = value
      const result = writeJson(key, next)
      if (result.ok) { cache = next; for (const l of listeners) l() }
      return result
    },
    subscribe(l: () => void): () => void { listeners.add(l); return () => { listeners.delete(l) } },
    reset() { cache = null; for (const l of listeners) l() },
  }
}

const EMPTY_MAPPINGS: DuplicateMappings = {}
const EMPTY_DEPRECATIONS: Deprecations = {}
export const rulesStore = keyed<GovernanceRules | null>(RULES_KEY, null)
export const mappingsStore = keyed<DuplicateMappings>(MAPPINGS_KEY, EMPTY_MAPPINGS)
export const deprecationsStore = keyed<Deprecations>(DEPRECATIONS_KEY, EMPTY_DEPRECATIONS)
/** Per scanned source: the strictness, values kept apart and chosen targets on the Consolidation page */
export type ConsolidationChoices = Partial<Record<ConsolidationFamily, ConsolidationDecisions>>
const EMPTY_CHOICES: ConsolidationChoices = {}
export const consolidationStore = keyed<ConsolidationChoices>(CONSOLIDATION_KEY, EMPTY_CHOICES)
export const useConsolidationChoices = (source: string): ConsolidationChoices => useSyncExternalStore(consolidationStore.subscribe, () => consolidationStore.get(source), () => EMPTY_CHOICES)
export function setConsolidation(source: string, family: ConsolidationFamily, decisions: ConsolidationDecisions | null): WriteResult {
  const mine = { ...consolidationStore.get(source) }
  if (decisions) mine[family] = decisions; else delete mine[family]
  return consolidationStore.put(source, Object.keys(mine).length ? mine : null)
}

let historyCache: HistoryEntry[] | null = null
const historyListeners = new Set<() => void>()
const historyAll = (): HistoryEntry[] => (historyCache ??= readJson<HistoryEntry[]>(HISTORY_KEY, []))
const newId = () => `gv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

export const historyStore = {
  all: historyAll,
  append(e: Omit<HistoryEntry, 'id' | 'at'>): void {
    const next = [{ ...e, id: newId(), at: new Date().toISOString() }, ...historyAll()].slice(0, MAX_HISTORY)
    if (writeJson(HISTORY_KEY, next).ok) { historyCache = next; for (const l of historyListeners) l() }
  },
  subscribe(l: () => void): () => void { historyListeners.add(l); return () => { historyListeners.delete(l) } },
  reset() { historyCache = null; for (const l of historyListeners) l() },
}

export function setMapping(source: string, componentId: string, mapping: DuplicateMapping | null): WriteResult {
  const mine = { ...mappingsStore.get(source) }
  if (mapping) mine[componentId] = mapping; else delete mine[componentId]
  return mappingsStore.put(source, Object.keys(mine).length ? mine : null)
}

export function setDeprecation(source: string, componentId: string, mark: DeprecationMark | null): WriteResult {
  const mine = { ...deprecationsStore.get(source) }
  if (mark) mine[componentId] = mark; else delete mine[componentId]
  return deprecationsStore.put(source, Object.keys(mine).length ? mine : null)
}

export const useStoredRules = (systemId: string): GovernanceRules | null => useSyncExternalStore(rulesStore.subscribe, () => rulesStore.get(systemId), () => null)
export const useMappings = (source: string): DuplicateMappings => useSyncExternalStore(mappingsStore.subscribe, () => mappingsStore.get(source), () => EMPTY_MAPPINGS)
export const useDeprecations = (source: string): Deprecations => useSyncExternalStore(deprecationsStore.subscribe, () => deprecationsStore.get(source), () => EMPTY_DEPRECATIONS)
const EMPTY_HISTORY: HistoryEntry[] = []
export const useHistory = (): HistoryEntry[] => useSyncExternalStore(historyStore.subscribe, historyAll, () => EMPTY_HISTORY)

// ── Versions in IndexedDB ─────────────────────────────────────────────────────

const DB = 'dsg-governance'
const STORE = 'versions'
/** Versions kept per design system; older automatic ones go first */
export const MAX_VERSIONS = 30

let dbPromise: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB is not available in this browser.')); return }
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' }) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => { dbPromise = null; reject(req.error ?? new Error('Could not open the governance database.')) }
  })
  return dbPromise
}
function request<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const req = run(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result as T)
    req.onerror = () => reject(req.error ?? new Error('Database request failed.'))
  }))
}

let versions: GovernanceVersion[] = []
let versionsLoaded = false
let versionsError: string | null = null
const versionListeners = new Set<() => void>()
let versionSnapshot: { versions: GovernanceVersion[]; loaded: boolean; error: string | null } = { versions, loaded: versionsLoaded, error: versionsError }
const publish = () => { versionSnapshot = { versions, loaded: versionsLoaded, error: versionsError }; for (const l of versionListeners) l() }

async function refreshVersions() {
  try {
    versions = (await request<GovernanceVersion[]>('readonly', (s) => s.getAll())).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    versionsError = null
  } catch (e) {
    versions = []
    versionsError = e instanceof Error ? e.message : 'Versions could not be read.'
  }
  versionsLoaded = true
  publish()
}

export const versionStore = {
  subscribe(l: () => void) { versionListeners.add(l); if (!versionsLoaded) void refreshVersions(); return () => { versionListeners.delete(l) } },
  getSnapshot: () => versionSnapshot,
  async save(v: GovernanceVersion): Promise<void> {
    await request('readwrite', (s) => s.put(v))
    const own = (await request<GovernanceVersion[]>('readonly', (s) => s.getAll())).filter((x) => x.systemId === v.systemId)
      .sort((a, b) => Number(b.auto ?? false) - Number(a.auto ?? false) || a.createdAt.localeCompare(b.createdAt))
    for (const old of own.slice(0, Math.max(0, own.length - MAX_VERSIONS))) await request('readwrite', (s) => s.delete(old.id))
    await refreshVersions()
  },
  async remove(id: string): Promise<void> { await request('readwrite', (s) => s.delete(id)); await refreshVersions() },
  refresh: refreshVersions,
}

export const useVersions = () => useSyncExternalStore(versionStore.subscribe, versionStore.getSnapshot)
export const newVersionId = () => `gver-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
