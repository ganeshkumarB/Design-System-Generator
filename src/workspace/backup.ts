/**
 * Whole-workspace backup: every localStorage key the app owns in one JSON file,
 * validated on the way back in. A restore that fails part-way puts the previous
 * data back, so a bad file can never leave the workspace half-written.
 */
import type { DesignSystem } from '../types/designSystem'
import { KEY_PREFIX, PRE_UPGRADE_KEY, RECOVERY_KEY, SCHEMA_KEY, SCHEMA_VERSION, ownedKeys, persistence, readText, removeKey, writeText, type WriteResult } from './storage'

export const BACKUP_FORMAT = 'dsg-backup'
export const BACKUP_FORMAT_VERSION = 1
const SYSTEMS_KEY = 'dsg.systems.v1'
const VERSIONS_KEY = 'dsg.versions.v1'
const COMPONENTS_KEY = 'dsg.components.v1'
/** Safety copies describe this browser's history, not the workspace, so they stay out of backups */
const EXCLUDED = new Set([PRE_UPGRADE_KEY, RECOVERY_KEY])

export interface BackupFile {
  $format: typeof BACKUP_FORMAT
  $formatVersion: number
  app: string
  schema: number
  exportedAt: string
  /** Raw localStorage values by key */
  data: Record<string, string>
}

export interface BackupSummary {
  exportedAt: string
  schema: number
  projects: { id: string; name: string; archived: boolean }[]
  versions: number
  components: number
  keys: number
  bytes: number
}

export type BackupParse = { ok: true; file: BackupFile; summary: BackupSummary; warnings: string[] } | { ok: false; error: string }

export function createBackup(): BackupFile {
  const data: Record<string, string> = {}
  for (const key of ownedKeys()) {
    if (EXCLUDED.has(key)) continue
    const value = readText(key)
    if (value !== null) data[key] = value
  }
  return { $format: BACKUP_FORMAT, $formatVersion: BACKUP_FORMAT_VERSION, app: 'Design System Generator', schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data }
}

export const backupFilename = (date = new Date()) => `design-system-generator-backup-${date.toISOString().slice(0, 10)}.json`

const isSystem = (s: unknown): s is DesignSystem => !!s && typeof s === 'object' && typeof (s as DesignSystem).id === 'string' && typeof (s as DesignSystem).name === 'string' && Array.isArray((s as DesignSystem).colors) && Array.isArray((s as DesignSystem).themes)

function parseArray(raw: string | undefined): unknown[] | null {
  if (raw === undefined) return []
  try { const v = JSON.parse(raw) as unknown; return Array.isArray(v) ? v : null } catch { return null }
}

export function systemsInBackup(file: BackupFile): DesignSystem[] {
  return (parseArray(file.data[SYSTEMS_KEY]) ?? []).filter(isSystem)
}

export function parseBackup(text: string): BackupParse {
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch (e) { return { ok: false, error: `The file is not valid JSON: ${(e as Error).message}` } }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: 'The file does not contain a backup object.' }
  const f = parsed as Omit<Partial<BackupFile>, '$format'> & { $format?: unknown }
  if (f.$format === 'dsg-system') return { ok: false, error: 'This is a single design system, not a workspace backup. Import it from Systems instead.' }
  if (f.$format !== BACKUP_FORMAT) return { ok: false, error: 'This file was not exported as a workspace backup.' }
  if (typeof f.$formatVersion !== 'number' || f.$formatVersion > BACKUP_FORMAT_VERSION) return { ok: false, error: `This backup uses format version ${String(f.$formatVersion)}, which this version of the app cannot read.` }
  if (typeof f.schema === 'number' && f.schema > SCHEMA_VERSION) return { ok: false, error: `This backup was saved by a newer version of the app (schema ${f.schema}). Update the app before restoring it.` }
  if (!f.data || typeof f.data !== 'object' || Array.isArray(f.data)) return { ok: false, error: 'The backup has no data section.' }

  const warnings: string[] = []
  const data: Record<string, string> = {}
  for (const [key, value] of Object.entries(f.data as Record<string, unknown>)) {
    if (!key.startsWith(KEY_PREFIX)) { warnings.push(`Ignored “${key}”: not a key this app uses.`); continue }
    if (typeof value !== 'string') { warnings.push(`Ignored “${key}”: its value is not text.`); continue }
    if (EXCLUDED.has(key) || key === SCHEMA_KEY) continue
    data[key] = value
  }

  const systemsRaw = parseArray(data[SYSTEMS_KEY])
  if (systemsRaw === null) return { ok: false, error: 'The projects in this backup cannot be read.' }
  const systems = systemsRaw.filter(isSystem)
  if (systems.length === 0) return { ok: false, error: 'The backup contains no design systems.' }
  if (systems.length < systemsRaw.length) warnings.push(`${systemsRaw.length - systems.length} project${systemsRaw.length - systems.length === 1 ? ' is' : 's are'} incomplete and will be skipped.`)
  if (systems.length < systemsRaw.length) data[SYSTEMS_KEY] = JSON.stringify(systems)

  const versions = parseArray(data[VERSIONS_KEY])
  if (versions === null) { warnings.push('Version history in the backup is unreadable and will be skipped.'); delete data[VERSIONS_KEY] }
  const components = parseArray(data[COMPONENTS_KEY])
  if (components === null) { warnings.push('Custom components in the backup are unreadable and will be skipped.'); delete data[COMPONENTS_KEY] }

  const file: BackupFile = { $format: BACKUP_FORMAT, $formatVersion: f.$formatVersion, app: typeof f.app === 'string' ? f.app : 'Design System Generator', schema: typeof f.schema === 'number' ? f.schema : 1, exportedAt: typeof f.exportedAt === 'string' ? f.exportedAt : '', data }
  const bytes = Object.entries(data).reduce((n, [k, v]) => n + (k.length + v.length) * 2, 0)
  return {
    ok: true,
    file,
    warnings,
    summary: {
      exportedAt: file.exportedAt,
      schema: file.schema,
      projects: systems.map((s) => ({ id: s.id, name: s.name, archived: !!s.meta?.archivedAt })),
      versions: versions?.length ?? 0,
      components: components?.length ?? 0,
      keys: Object.keys(data).length,
      bytes,
    },
  }
}

/**
 * Replace everything the app has stored with the backup. The caller reloads the
 * page afterwards; persistence is suspended so the closing page cannot write its
 * in-memory state over the restored data.
 */
export function restoreBackup(file: BackupFile): WriteResult {
  const previous = new Map<string, string>()
  for (const key of ownedKeys()) { const v = readText(key); if (v !== null) previous.set(key, v) }
  persistence.suspended = true
  for (const key of previous.keys()) if (!EXCLUDED.has(key)) removeKey(key)
  const rollback = () => {
    for (const key of Object.keys(file.data)) removeKey(key)
    for (const [key, value] of previous) writeText(key, value)
    persistence.suspended = false
  }
  for (const [key, value] of Object.entries(file.data)) {
    const res = writeText(key, value)
    if (!res.ok) { rollback(); return res }
  }
  // The store migrates systems on load, so restored data is stamped with the schema it was saved under
  const stamped = writeText(SCHEMA_KEY, String(Math.min(file.schema, SCHEMA_VERSION)))
  if (!stamped.ok) { rollback(); return stamped }
  return { ok: true }
}

/** Remove every key the app owns and the analyzer's IndexedDB database. The caller reloads afterwards. */
export async function clearLocalData(): Promise<void> {
  persistence.suspended = true
  for (const key of ownedKeys()) removeKey(key)
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) { const k = sessionStorage.key(i); if (k?.startsWith(KEY_PREFIX)) sessionStorage.removeItem(k) }
  } catch { /* session storage unavailable */ }
  if (typeof indexedDB === 'undefined') return
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('dsg-analyzer')
    req.onsuccess = req.onerror = req.onblocked = () => resolve()
  })
}
