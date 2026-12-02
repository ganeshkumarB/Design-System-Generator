/**
 * Applies resolved sync writes to the system through `setTokenValue`. Paths
 * use the snapshot convention: `color.text.primary@dark` targets the dark
 * theme's semantic token; paths without `@` target the base theme. Semantic
 * colours whose incoming hex matches exactly one palette shade are written as
 * `family.shade` references so themes keep pointing at the palette.
 *
 * Limits: paths that do not exist in the system are skipped (the engine does
 * not create tokens during sync); values that cannot be written to the target
 * type (e.g. a colour onto a spacing token) are skipped too.
 */
import type { DesignSystem } from '../../types/designSystem'
import { SHADE_KEYS } from '../../types/designSystem'
import { isValidHex, normalizeHex } from '../../engine/color'
import { setTokenValue } from '../../engine/tokenEdits'
import { buildTokenIndex, type TokenEntry } from '../../engine/tokenModel'
import { newId } from '../../utils/id'
import type { ChangeRecord, DiffResult, ParsedToken, ResolutionSet } from '../types/figma.types'
import { writeValueFor } from '../import/tokenMapper'
import { resolve } from './conflictResolver'

const baseThemeOf = (ds: DesignSystem) => ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]

/** `family.shade` when the hex matches exactly one shade in the palette, otherwise null */
export function shadeReferenceFor(ds: DesignSystem, hex: string): string | null {
  if (!isValidHex(hex)) return null
  const h = normalizeHex(hex)
  const hits: string[] = []
  for (const f of ds.colors) for (const k of SHADE_KEYS) if (f.scale[k].toLowerCase() === h) hits.push(`${f.id}.${k}`)
  return hits.length === 1 ? hits[0] : null
}

/** Apply the accepted entries of a diff. Returns the new system, change records (source `sync`) and counts. */
export function applySync(ds: DesignSystem, diff: DiffResult, resolutions: ResolutionSet): { ds: DesignSystem; changes: ChangeRecord[]; applied: number; skipped: number } {
  const { toApply, ignored, manual } = resolve(diff, resolutions)
  let next = ds
  let applied = 0
  let skipped = ignored.length + manual.length
  const changes: ChangeRecord[] = []
  const base = baseThemeOf(ds)
  const indexCache = new Map<string, Map<string, TokenEntry>>()
  const indexFor = (themeId: string) => {
    let m = indexCache.get(themeId)
    if (!m) {
      const theme = next.themes.find((t) => t.id === themeId)
      m = new Map(theme ? buildTokenIndex(next, theme).map((e) => [e.path, e]) : [])
      indexCache.set(themeId, m)
    }
    return m
  }

  for (const { path, value } of toApply) {
    const at = path.lastIndexOf('@')
    const themeId = at > 0 ? path.slice(at + 1) : base.id
    const sysPath = at > 0 ? path.slice(0, at) : path
    const entry = indexFor(themeId).get(sysPath)
    if (!entry) { skipped++; continue }
    let write: string | null
    if (entry.source.kind === 'semantic') write = shadeReferenceFor(next, value) ?? (isValidHex(value) ? normalizeHex(value) : value)
    else {
      const fake: ParsedToken = { path: sysPath, value, type: entry.type === 'zIndex' ? 'number' : entry.type }
      write = writeValueFor(entry, fake, {}, next)
    }
    if (write === null || write === entry.value) { skipped++; continue }
    next = setTokenValue(next, entry.source, write, themeId)
    indexCache.clear()
    applied++
    changes.push({ id: newId('chg'), at: new Date().toISOString(), systemId: ds.id, path, previous: entry.value, next: write, source: 'sync', action: `sync: ${diff.remoteName}` })
  }
  if (applied) next = { ...next, updatedAt: new Date().toISOString() }
  return { ds: next, changes, applied, skipped }
}
