/**
 * Re-import & compare: what changed in the code since a codebase system was generated, and how
 * to take those changes in one item at a time. Pure and tested.
 *
 * Files are compared by content hash against `origin.files`. Components are detected again from
 * the new scan against the system's current tokens, then matched to the stored ones by name and
 * source file. A value change is offered per slot. A slot someone edited by hand, or a component
 * that was replaced, is never overwritten unless that item is picked, and those items start
 * unpicked. Foundation tokens (colours, type, spacing) are not changed by a re-import.
 */
import type { ComponentSlot, ComponentSlotKey, ComponentToken, DesignSystem, ImportedComponent } from '../types/designSystem'
import type { ScanResult } from './types'
import { classifyScan } from './classify'
import { detectComponents, SLOT_LABEL, slotToken } from '../engine/componentDetect'
import { slotValue } from '../engine/importedComponents'

export interface FileDiff { added: string[]; removed: string[]; changed: string[]; unchanged: number }

export interface SlotChange {
  /** Pick id */
  id: string
  key: ComponentSlotKey
  token: string
  /** What the last import detected; undefined when the slot is new */
  was?: string
  /** What the new scan detects */
  now: string
  /** The value the system holds today */
  current?: string
  /** The current value differs from what was detected: someone edited it, or it was replaced */
  edited: boolean
  source?: ComponentSlot['source']
  raw: string
}

export type ComponentChange =
  | { kind: 'added'; id: string; component: ImportedComponent; tokens: ComponentToken[] }
  | { kind: 'removed'; id: string; component: ImportedComponent }
  | { kind: 'changed'; id: string; component: ImportedComponent; next: ImportedComponent; slots: SlotChange[] }

export interface ImportDiff {
  scanId: string
  files: FileDiff
  changes: ComponentChange[]
  /** Components whose detected values did not change */
  unchanged: number
  /** Pick ids that start selected: new components and value changes nobody edited */
  defaults: string[]
  /** Facts nobody edits by hand, for every matched component, by its id in the system */
  facts: Record<string, Facts>
}

type Facts = Pick<ImportedComponent, 'line' | 'propNames' | 'variants' | 'usage'>

const matchKey = (c: Pick<ImportedComponent, 'name' | 'sourceFile'>) => `${c.name}|${c.sourceFile}`

export function diffFiles(before: Array<{ name: string; hash: string }>, after: Array<{ path: string; hash: string }>): FileDiff {
  const old = new Map(before.map((f) => [f.name, f.hash]))
  const now = new Set(after.map((f) => f.path))
  const out: FileDiff = { added: [], removed: [], changed: [], unchanged: 0 }
  for (const f of after) {
    const h = old.get(f.path)
    if (h === undefined) out.added.push(f.path)
    else if (h !== f.hash) out.changed.push(f.path)
    else out.unchanged++
  }
  for (const f of before) if (!now.has(f.name)) out.removed.push(f.name)
  return out
}

export function diffImport(ds: DesignSystem, scan: ScanResult): ImportDiff {
  const files = diffFiles(ds.origin?.files ?? [], scan.files)
  const detected = detectComponents(scan, ds, classifyScan(scan))
  const existing = ds.components ?? []
  const byKey = new Map(existing.map((c) => [matchKey(c), c]))
  const seen = new Set<string>()
  const changes: ComponentChange[] = []
  const defaults: string[] = []
  const facts: Record<string, Facts> = {}
  let unchanged = 0

  for (const next of detected.components) {
    const old = byKey.get(matchKey(next))
    if (!old) {
      const id = `add:${matchKey(next)}`
      changes.push({ kind: 'added', id, component: next, tokens: detected.tokens.filter((t) => t.name.startsWith(`component.${next.id}.`)) })
      defaults.push(id)
      continue
    }
    seen.add(old.id)
    facts[old.id] = { line: next.line, propNames: next.propNames, variants: next.variants, usage: next.usage }
    const slots: SlotChange[] = []
    for (const s of next.slots) {
      const prev = old.slots.find((x) => x.key === s.key)
      if (prev && prev.detected === s.detected) continue
      const token = prev?.token ?? slotToken(old.id, s.key)
      const current = slotValue(ds, token)
      const edited = old.status === 'replaced' || (prev !== undefined && current !== prev.detected)
      const id = `slot:${old.id}:${s.key}`
      slots.push({ id, key: s.key, token, was: prev?.detected, now: s.detected, current, edited, source: s.source, raw: s.raw })
      if (!edited) defaults.push(id)
    }
    if (slots.length) changes.push({ kind: 'changed', id: `changed:${old.id}`, component: old, next, slots })
    else unchanged++
  }
  for (const c of existing) if (!seen.has(c.id)) changes.push({ kind: 'removed', id: `remove:${c.id}`, component: c })

  return { scanId: scan.id, files, changes, unchanged, defaults, facts }
}

/** Every pick id in a diff, in display order */
export const pickIds = (diff: ImportDiff): string[] => diff.changes.flatMap((c) => (c.kind === 'changed' ? c.slots.map((s) => s.id) : [c.id]))

/**
 * Applies the picked items. Unpicked items leave the system as it is. Non-visual facts about a
 * matched component (props, variants, usage, line) always follow the new scan, since nobody edits
 * those by hand. The origin moves to the new scan, so the next compare starts from here.
 */
export function applyImport(ds: DesignSystem, diff: ImportDiff, scan: ScanResult, picked: Iterable<string>): DesignSystem {
  const pick = new Set(picked)
  let components = [...(ds.components ?? [])]
  let tokens = [...ds.componentTokens]
  const ids = new Set(components.map((c) => c.id))

  for (const ch of diff.changes) {
    if (ch.kind === 'removed') {
      if (!pick.has(ch.id)) continue
      components = components.filter((c) => c.id !== ch.component.id)
      tokens = tokens.filter((t) => !t.name.startsWith(`component.${ch.component.id}.`))
      ids.delete(ch.component.id)
    } else if (ch.kind === 'added') {
      if (!pick.has(ch.id)) continue
      // The new scan numbers ids on its own; keep them unique in this system
      let id = ch.component.id
      for (let n = 2; ids.has(id); n++) id = `${ch.component.id}-${n}`
      ids.add(id)
      const rename = (name: string) => name.replace(`component.${ch.component.id}.`, `component.${id}.`)
      components.push({ ...ch.component, id, slots: ch.component.slots.map((s) => ({ ...s, token: rename(s.token) })) })
      tokens.push(...ch.tokens.map((t) => ({ ...t, name: rename(t.name), id: rename(t.name).replace(/\./g, '-') })))
    } else {
      const { component: old } = ch
      const take = ch.slots.filter((s) => pick.has(s.id))
      const values = new Map(take.map((s) => [s.token, s.now]))
      const slots = [...old.slots]
      for (const s of take) {
        const at = slots.findIndex((x) => x.key === s.key)
        const slot: ComponentSlot = { key: s.key, token: s.token, detected: s.now, raw: s.raw, ...(s.source ? { source: s.source } : {}) }
        if (at >= 0) slots[at] = slot
        else slots.push(slot)
        if (!tokens.some((t) => t.name === s.token)) tokens.push({ id: s.token.replace(/\./g, '-'), name: s.token, value: s.now, description: `${SLOT_LABEL[s.key]} of ${old.name} (${old.sourceFile})` })
      }
      tokens = tokens.map((t) => (values.has(t.name) ? { ...t, value: values.get(t.name)! } : t))
      components = components.map((c) => (c.id === old.id ? { ...c, slots } : c))
    }
  }
  components = components.map((c) => (diff.facts[c.id] ? { ...c, ...diff.facts[c.id] } : c))

  return {
    ...ds,
    components,
    componentTokens: tokens,
    origin: ds.origin && { ...ds.origin, scanId: scan.id, files: scan.files.map((f) => ({ name: f.path, hash: f.hash })) },
  }
}

/** How many items are picked, by kind, for the apply button */
export function pickedCount(diff: ImportDiff, picked: Set<string>): number {
  return pickIds(diff).filter((id) => picked.has(id)).length
}
