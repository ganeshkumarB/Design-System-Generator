/**
 * Analysis history in IndexedDB: records (small JSON) in one object store and
 * downscaled JPEG thumbnails in another, so nothing large ever touches
 * localStorage and the full screenshots are never persisted.
 */
import type { AnalysisRecord } from '../types/analyzer.types'

const DB = 'dsg-analyzer'
const VERSION = 1
const RECORDS = 'analyses'
const THUMBS = 'thumbnails'

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB is not available in this browser.')); return }
    const req = indexedDB.open(DB, VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(RECORDS)) db.createObjectStore(RECORDS, { keyPath: 'id' }).createIndex('createdAt', 'createdAt')
      if (!db.objectStoreNames.contains(THUMBS)) db.createObjectStore(THUMBS)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Could not open the analysis database.'))
  })
  return dbPromise
}

function tx<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | IDBRequest): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode)
    const req = run(t.objectStore(store))
    req.onsuccess = () => resolve(req.result as T)
    req.onerror = () => reject(req.error ?? new Error('Database request failed.'))
  }))
}

export const analysisStore = {
  async list(): Promise<AnalysisRecord[]> {
    const all = await tx<AnalysisRecord[]>(RECORDS, 'readonly', (s) => s.getAll())
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },
  get(id: string): Promise<AnalysisRecord | undefined> {
    return tx<AnalysisRecord | undefined>(RECORDS, 'readonly', (s) => s.get(id))
  },
  put(record: AnalysisRecord): Promise<unknown> {
    return tx(RECORDS, 'readwrite', (s) => s.put(record))
  },
  async remove(id: string): Promise<void> {
    await tx(RECORDS, 'readwrite', (s) => s.delete(id))
    await tx(THUMBS, 'readwrite', (s) => s.delete(id)).catch(() => undefined)
  },
  putThumbnail(id: string, blob: Blob): Promise<unknown> {
    return tx(THUMBS, 'readwrite', (s) => s.put(blob, id))
  },
  getThumbnail(id: string): Promise<Blob | undefined> {
    return tx<Blob | undefined>(THUMBS, 'readonly', (s) => s.get(id))
  },
  /** Subscribers re-read after a write; cheap and keeps pages in sync without a global store */
  subscribe(fn: () => void): () => void {
    listeners.add(fn)
    return () => { listeners.delete(fn) }
  },
  notify() { for (const fn of listeners) fn() },
}

const listeners = new Set<() => void>()
