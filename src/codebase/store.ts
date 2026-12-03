/**
 * Scans live in IndexedDB (`dsg-codebase`): results can be megabytes, far past
 * what localStorage holds. Only the id of the scan in view is kept in
 * localStorage so the choice survives a reload.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ScanCache, ScanResult, ScanSummary } from './types'
import { readText, removeKey, writeText } from '../workspace/storage'

const DB = 'dsg-codebase'
const VERSION = 1
const SCANS = 'scans'
const CACHES = 'caches'
const ACTIVE_KEY = 'dsg.codebase.activeScan'
/** Scans kept per source; older ones are dropped so storage does not grow without bound */
export const MAX_SCANS = 12

let dbPromise: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB is not available in this browser.')); return }
    const req = indexedDB.open(DB, VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(SCANS)) db.createObjectStore(SCANS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(CACHES)) db.createObjectStore(CACHES)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => { dbPromise = null; reject(req.error ?? new Error('Could not open the codebase database.')) }
  })
  return dbPromise
}

function request<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const req = run(db.transaction(store, mode).objectStore(store))
    req.onsuccess = () => resolve(req.result as T)
    req.onerror = () => reject(req.error ?? new Error('Database request failed.'))
  }))
}

const summarize = (r: ScanResult): ScanSummary => ({ id: r.id, createdAt: r.createdAt, source: r.source, stats: r.stats })
/** Scans of the same repository, archive or folder share a cache and a history */
export const sourceKey = (r: { source: ScanResult['source'] }) => `${r.source.kind}:${r.source.label}`

let summaries: ScanSummary[] = []
let loaded = false
let activeId: string | null = readText(ACTIVE_KEY)
const listeners = new Set<() => void>()
const emit = () => { for (const l of listeners) l() }
let snapshot = { summaries, activeId, loaded }
const publish = () => { snapshot = { summaries, activeId, loaded }; emit() }

async function refresh() {
  try {
    const all = await request<ScanResult[]>(SCANS, 'readonly', (s) => s.getAll())
    summaries = all.map(summarize).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  } catch { summaries = [] }
  loaded = true
  if (activeId && !summaries.some((s) => s.id === activeId)) activeId = null
  if (!activeId && summaries.length) activeId = summaries[0].id
  publish()
}

export const codebaseStore = {
  subscribe(l: () => void) { listeners.add(l); if (!loaded) void refresh(); return () => { listeners.delete(l) } },
  getSnapshot: () => snapshot,
  refresh,
  get: (id: string) => request<ScanResult | undefined>(SCANS, 'readonly', (s) => s.get(id)),
  /** Saves the scan, makes it the one in view, stores the parse cache for its source and trims old scans of that source */
  async save(result: ScanResult, cache?: ScanCache): Promise<void> {
    await request(SCANS, 'readwrite', (s) => s.put(result))
    if (cache) await request(CACHES, 'readwrite', (s) => s.put(cache, sourceKey(result))).catch(() => undefined)
    const all = await request<ScanResult[]>(SCANS, 'readonly', (s) => s.getAll())
    const same = all.filter((r) => sourceKey(r) === sourceKey(result)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    for (const old of same.slice(MAX_SCANS)) await request(SCANS, 'readwrite', (s) => s.delete(old.id))
    activeId = result.id
    writeText(ACTIVE_KEY, result.id)
    await refresh()
  },
  cacheFor: (source: ScanResult['source']) => request<ScanCache | undefined>(CACHES, 'readonly', (s) => s.get(sourceKey({ source }))).catch(() => undefined),
  async remove(id: string): Promise<void> {
    await request(SCANS, 'readwrite', (s) => s.delete(id))
    await refresh()
  },
  async clear(): Promise<void> {
    await request(SCANS, 'readwrite', (s) => s.clear())
    await request(CACHES, 'readwrite', (s) => s.clear())
    removeKey(ACTIVE_KEY)
    activeId = null
    await refresh()
  },
  setActive(id: string) { activeId = id; writeText(ACTIVE_KEY, id); publish() },
}

/** Scan summaries, newest first, and the id of the scan in view */
export function useScans() {
  return useSyncExternalStore(codebaseStore.subscribe, codebaseStore.getSnapshot)
}

/** The full scan in view. `scan` is null while loading or when nothing has been scanned yet. */
export function useActiveScan(): { scan: ScanResult | null; loading: boolean; summaries: ScanSummary[] } {
  const { summaries: list, activeId: id, loaded: ready } = useScans()
  const [state, setState] = useState<{ id: string | null; scan: ScanResult | null }>({ id: null, scan: null })
  useEffect(() => {
    let cancelled = false
    if (!id) return
    codebaseStore.get(id).then((scan) => { if (!cancelled) setState({ id, scan: scan ?? null }) }).catch(() => { if (!cancelled) setState({ id, scan: null }) })
    return () => { cancelled = true }
  }, [id])
  const scan = id && state.id === id ? state.scan : null
  return { scan, loading: !ready || (!!id && state.id !== id), summaries: list }
}
