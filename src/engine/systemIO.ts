/** Whole-system export and import as JSON, with validation and migration */
import type { DesignSystem } from '../types/designSystem'
import { migrateSystem } from './generator'
import { newId } from '../utils/id'

export const SYSTEM_FORMAT = 'dsg-system'
export const SYSTEM_FORMAT_VERSION = 2

export interface SystemFile {
  $format: typeof SYSTEM_FORMAT
  $formatVersion: number
  exportedAt: string
  system: DesignSystem
}

export function exportSystemJson(ds: DesignSystem): string {
  const file: SystemFile = { $format: SYSTEM_FORMAT, $formatVersion: SYSTEM_FORMAT_VERSION, exportedAt: new Date().toISOString(), system: ds }
  return JSON.stringify(file, null, 2) + '\n'
}

export type ImportResult = { ok: true; system: DesignSystem; warnings: string[] } | { ok: false; error: string }

const REQUIRED: Array<keyof DesignSystem> = ['name', 'input', 'colors', 'typography', 'spacing', 'radius', 'shadows', 'layout', 'themes']

/**
 * Accepts either the wrapped file this app exports or a bare DesignSystem
 * object. Checks the shape, migrates older systems and assigns a fresh id when
 * asked so an import never overwrites an existing system silently.
 */
export function parseSystemJson(text: string, opts: { existingIds?: Iterable<string>; freshId?: boolean } = {}): ImportResult {
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch (e) { return { ok: false, error: `Not valid JSON: ${(e as Error).message}` } }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'The file does not contain an object.' }
  const obj = parsed as Record<string, unknown>
  const warnings: string[] = []
  let raw: Record<string, unknown>
  if (obj.$format === SYSTEM_FORMAT) {
    if (typeof obj.$formatVersion === 'number' && obj.$formatVersion > SYSTEM_FORMAT_VERSION) warnings.push(`Written by a newer format (v${obj.$formatVersion}); unknown fields are kept but may be ignored.`)
    raw = obj.system as Record<string, unknown>
  } else if (obj.$format === 'dsg-tokens' || '$schema' in obj) {
    return { ok: false, error: 'This is a tokens export, not a system file. Import the system JSON downloaded from the Systems page.' }
  } else raw = obj
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'No system object found.' }
  const missing = REQUIRED.filter((k) => !(k in raw))
  if (missing.length) return { ok: false, error: `Missing required fields: ${missing.join(', ')}.` }
  if (!Array.isArray(raw.colors) || !(raw.colors as unknown[]).length) return { ok: false, error: 'colors must be a non-empty array of colour families.' }
  if (!Array.isArray(raw.themes) || !(raw.themes as unknown[]).length) return { ok: false, error: 'themes must be a non-empty array.' }
  for (const f of raw.colors as Array<Record<string, unknown>>) {
    if (!f.id || !f.scale || typeof f.scale !== 'object') return { ok: false, error: `Colour family ${String(f.id ?? '?')} has no scale.` }
  }
  for (const t of raw.themes as Array<Record<string, unknown>>) {
    if (!t.id || !t.semantic || typeof t.semantic !== 'object') return { ok: false, error: `Theme ${String(t.id ?? '?')} has no semantic mapping.` }
  }
  const system = migrateSystem({ ...(raw as unknown as DesignSystem) })
  if (!system.id || typeof system.id !== 'string') system.id = newId('ds')
  const existing = new Set(opts.existingIds ?? [])
  if (opts.freshId || existing.has(system.id)) {
    if (existing.has(system.id)) warnings.push('A system with the same id already exists, so the import received a new id.')
    system.id = newId('ds')
  }
  if (!system.themes.some((t) => t.id === system.activeThemeId)) system.activeThemeId = system.themes[0].id
  const now = new Date().toISOString()
  system.createdAt ||= now
  system.updatedAt = now
  system.version ||= '1.0.0'
  return { ok: true, system, warnings }
}
