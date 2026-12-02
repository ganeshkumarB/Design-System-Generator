/**
 * Guarded access to localStorage. Every write reports whether it landed, quota
 * failures are surfaced through `storageHealth` so the shell can tell the user,
 * and a schema version stamps the data so future shapes can be migrated.
 */
import { useSyncExternalStore } from 'react'

export const KEY_PREFIX = 'dsg.'
export const SCHEMA_KEY = 'dsg.schema'
/** 1: Milestones 1–7 (no stamp). 2: Milestone 8 (project metadata, preferences, activity log). */
export const SCHEMA_VERSION = 2
export const PRE_UPGRADE_KEY = 'dsg.backup.pre-upgrade'
export const RECOVERY_KEY = 'dsg.recovery.systems'

/** True when this browser has never saved a design system: the signal for first-run onboarding */
export const FIRST_RUN = (() => { try { return typeof localStorage !== 'undefined' && localStorage.getItem('dsg.systems.v1') === null } catch { return false } })()

export type WriteFailure = 'quota' | 'unavailable' | 'unknown'
export type WriteResult = { ok: true } | { ok: false; reason: WriteFailure; message: string }

export function isQuotaError(e: unknown): boolean {
  if (!(e instanceof Error)) return false
  const code = (e as DOMException).code
  return e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014
}

function store(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}

export function readText(key: string): string | null {
  try { return store()?.getItem(key) ?? null } catch { return null }
}

export function writeText(key: string, value: string): WriteResult {
  const s = store()
  if (!s) return { ok: false, reason: 'unavailable', message: 'This browser is not allowing local storage, so nothing can be saved.' }
  try {
    s.setItem(key, value)
    return { ok: true }
  } catch (e) {
    if (isQuotaError(e)) return { ok: false, reason: 'quota', message: 'Browser storage for this site is full.' }
    return { ok: false, reason: 'unknown', message: e instanceof Error ? e.message : 'The browser refused to save.' }
  }
}

export function removeKey(key: string) {
  try { store()?.removeItem(key) } catch { /* nothing to remove */ }
}

export function readJson<T>(key: string, fallback: T): T {
  const raw = readText(key)
  if (raw === null) return fallback
  try { return JSON.parse(raw) as T } catch { return fallback }
}

export const writeJson = (key: string, value: unknown): WriteResult => writeText(key, JSON.stringify(value))

/** Every key this app owns, with its size. localStorage holds UTF-16, so two bytes per character. */
export function storageUsage(): { key: string; bytes: number }[] {
  const s = store()
  if (!s) return []
  const out: { key: string; bytes: number }[] = []
  try {
    for (let i = 0; i < s.length; i++) {
      const key = s.key(i)
      if (!key || !key.startsWith(KEY_PREFIX)) continue
      out.push({ key, bytes: (key.length + (s.getItem(key)?.length ?? 0)) * 2 })
    }
  } catch { /* a locked-down browser reports nothing */ }
  return out.sort((a, b) => b.bytes - a.bytes)
}

export function ownedKeys(): string[] {
  return storageUsage().map((u) => u.key)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

/* ------------------------------------------------------------------ health */

export interface StorageProblem { reason: WriteFailure | 'corrupt' | 'newer-schema'; message: string; at: string; key?: string }

let problem: StorageProblem | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const storageHealth = {
  get: () => problem,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
  report(p: Omit<StorageProblem, 'at'>) { problem = { ...p, at: new Date().toISOString() }; emit() },
  /** A successful save clears write problems; notices about unreadable data stay until dismissed */
  resolveWrites() { if (problem && problem.reason !== 'corrupt' && problem.reason !== 'newer-schema') { problem = null; emit() } },
  dismiss() { if (problem) { problem = null; emit() } },
}

export function useStorageProblem(): StorageProblem | null {
  return useSyncExternalStore(storageHealth.subscribe, storageHealth.get, storageHealth.get)
}

/** Set while a restore or a wipe is in flight so a closing tab cannot write stale state back */
export const persistence = { suspended: false }

/* ------------------------------------------------------------------ schema */

export interface SchemaStatus { from: number; to: number; upgraded: boolean; newer: boolean }

/**
 * Stamp the data with the current schema version. Data saved before the stamp
 * existed is version 1. On an upgrade the systems are copied aside first, so a
 * faulty migration can never be the only copy; the copy is listed in Settings.
 */
export function ensureSchema(systemsKey: string): SchemaStatus {
  const raw = readText(SCHEMA_KEY)
  const hasData = readText(systemsKey) !== null
  const from = raw === null ? (hasData ? 1 : SCHEMA_VERSION) : Number(raw) || 1
  if (from > SCHEMA_VERSION) {
    storageHealth.report({ reason: 'newer-schema', message: `This data was saved by a newer version of the app (schema ${from}). It is loaded as is; export a backup before making changes.` })
    return { from, to: SCHEMA_VERSION, upgraded: false, newer: true }
  }
  if (from < SCHEMA_VERSION && hasData) {
    const systems = readText(systemsKey)!
    // Best effort: when storage is too full for the copy the upgrade still proceeds, because it only adds optional fields
    writeText(PRE_UPGRADE_KEY, JSON.stringify({ schema: from, savedAt: new Date().toISOString(), systems }))
  }
  if (raw === null || from !== SCHEMA_VERSION) writeText(SCHEMA_KEY, String(SCHEMA_VERSION))
  return { from, to: SCHEMA_VERSION, upgraded: from < SCHEMA_VERSION, newer: false }
}

/** Keep text that could not be parsed so the next save does not overwrite the only copy */
export function setAsideUnreadable(key: string, raw: string, skipped?: number) {
  const kept = writeText(RECOVERY_KEY, JSON.stringify({ key, savedAt: new Date().toISOString(), raw }))
  // `skipped` is set when the rest of the projects loaded fine and only some were left out
  const what = skipped === undefined ? 'Saved projects could not be read.' : `${skipped} saved ${skipped === 1 ? 'project was damaged and was' : 'projects were damaged and were'} left out; the others loaded normally.`
  storageHealth.report({
    reason: 'corrupt',
    key,
    message: kept.ok
      ? `${what} The original data was set aside and can be downloaded from Settings, Data.`
      : `${what} There was no room to set the original data aside.`,
  })
}
