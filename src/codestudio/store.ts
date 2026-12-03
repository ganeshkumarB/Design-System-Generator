/**
 * Studio state kept in localStorage under `dsg.` keys (so workspace backups include them):
 * the output settings, and a snapshot of what was last exported per component and setting,
 * so regenerating shows a diff instead of silently replacing what someone already took.
 * Bounded so storage stays small.
 */
import { useSyncExternalStore } from 'react'
import { readJson, writeJson } from '../workspace/storage'
import { DEFAULT_SETTINGS, type StudioFile, type StudioSettings } from './types'

export const SETTINGS_KEY = 'dsg.codestudio.settings.v1'
export const SNAPSHOT_KEY = 'dsg.codestudio.snapshots.v1'
export const MAX_SNAPSHOTS = 40
/** Snapshots larger than this are not kept (the diff then compares nothing) */
export const MAX_SNAPSHOT_CHARS = 400_000

const FRAMEWORKS = ['react', 'html'], LANGUAGES = ['ts', 'js'], STYLINGS = ['css', 'css-modules', 'tailwind']

export function normalizeSettings(raw: Partial<StudioSettings> | null | undefined): StudioSettings {
  const s = raw ?? {}
  return {
    framework: FRAMEWORKS.includes(s.framework as string) ? (s.framework as StudioSettings['framework']) : DEFAULT_SETTINGS.framework,
    language: LANGUAGES.includes(s.language as string) ? (s.language as StudioSettings['language']) : DEFAULT_SETTINGS.language,
    styling: STYLINGS.includes(s.styling as string) ? (s.styling as StudioSettings['styling']) : DEFAULT_SETTINGS.styling,
  }
}

let settingsCache: StudioSettings | null = null
const listeners = new Set<() => void>()
const getSettings = () => (settingsCache ??= normalizeSettings(readJson<Partial<StudioSettings>>(SETTINGS_KEY, {})))

export function saveSettings(next: StudioSettings) {
  const n = normalizeSettings(next)
  writeJson(SETTINGS_KEY, n)
  settingsCache = n
  for (const l of listeners) l()
}

export function useStudioSettings(): [StudioSettings, (s: StudioSettings) => void] {
  const s = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, getSettings, getSettings)
  return [s, saveSettings]
}

export interface ExportSnapshot {
  /** `component:<id>:<settings>` or `system:<id>:<settings>` */
  key: string
  label: string
  exportedAt: string
  files: Array<{ path: string; content: string }>
}

export const settingsKey = (s: StudioSettings) => `${s.framework}-${s.framework === 'react' ? s.language : 'none'}-${s.styling}`
export const snapshotKey = (kind: 'component' | 'system', id: string, s: StudioSettings) => `${kind}:${id}:${settingsKey(s)}`

const allSnapshots = () => readJson<ExportSnapshot[]>(SNAPSHOT_KEY, [])

export const snapshotStore = {
  get: (key: string): ExportSnapshot | undefined => allSnapshots().find((s) => s.key === key),
  /** Record an export; returns false when it was too large to keep */
  record(key: string, label: string, files: StudioFile[]): boolean {
    const kept = files.map((f) => ({ path: f.path, content: f.content }))
    if (kept.reduce((n, f) => n + f.content.length + f.path.length, 0) > MAX_SNAPSHOT_CHARS) return false
    const next = [{ key, label, exportedAt: new Date().toISOString(), files: kept }, ...allSnapshots().filter((s) => s.key !== key)].slice(0, MAX_SNAPSHOTS)
    return writeJson(SNAPSHOT_KEY, next).ok
  },
  clear(key: string) { writeJson(SNAPSHOT_KEY, allSnapshots().filter((s) => s.key !== key)) },
}

export interface SnapshotChange { path: string; status: 'added' | 'removed' | 'changed' | 'same'; before?: string; after?: string }

/** File-level comparison of a new generation with the last export */
export function compareWithSnapshot(snapshot: ExportSnapshot | undefined, files: StudioFile[]): SnapshotChange[] | null {
  if (!snapshot) return null
  const before = new Map(snapshot.files.map((f) => [f.path, f.content]))
  const out: SnapshotChange[] = files.map((f) => {
    const b = before.get(f.path)
    return b === undefined ? { path: f.path, status: 'added', after: f.content } : { path: f.path, status: b === f.content ? 'same' : 'changed', before: b, after: f.content }
  })
  for (const [path, content] of before) if (!files.some((f) => f.path === path)) out.push({ path, status: 'removed', before: content })
  return out.sort((a, b) => a.path.localeCompare(b.path))
}
