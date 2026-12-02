/**
 * Records token-level changes of the active system into the Figma change log
 * and the workspace activity timeline. Pages that apply imports or syncs call
 * `markNextChange` first so the record carries the right source; everything
 * else is a local edit.
 */
import { useEffect, useRef } from 'react'
import type { DesignSystem } from '../types/designSystem'
import type { ChangeRecord } from '../figma/types/figma.types'
import { ChangeLog, diffSystems } from '../figma'
import { logActivity, type ActivityInput, type ActivityKind } from '../workspace/activity'

let pending: { source: ChangeRecord['source']; action: string } | null = null

export function markNextChange(source: ChangeRecord['source'], action: string) {
  pending = { source, action }
}

export const changeLog = new ChangeLog()

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** A stretch of edits to the same system reads as one timeline entry */
const FOLD_MS = 5 * 60 * 1000

/**
 * Timeline entries for one batch of token changes: semantic values (stored per
 * theme as `path@theme`) are theme changes, everything else is a token change,
 * and anything that arrived through an import or a sync is filed as an import.
 */
export function timelineEntries(sys: DesignSystem, records: ChangeRecord[], meta: { source: ChangeRecord['source']; action: string }): ActivityInput[] {
  const local = meta.source === 'local-edit'
  const entry = (kind: ActivityKind, list: ChangeRecord[], noun: string, href: string): ActivityInput | null => {
    if (!list.length) return null
    const sample = [...new Set(list.map((r) => r.path.split('@')[0]))]
    return {
      kind: meta.source === 'import' || meta.source === 'sync' ? 'import' : kind,
      title: '',
      count: list.length,
      foldWithin: FOLD_MS,
      foldTitle: (c) => (local ? plural(c, `${noun} change`) : `${meta.action}: ${plural(c, `${noun} change`)}`),
      group: `${kind}:${meta.source}:${local ? '' : meta.action}`,
      detail: sample.length === 1 ? sample[0] : `${sample.slice(0, 3).join(', ')}${sample.length > 3 ? ` and ${sample.length - 3} more` : ''}`,
      href: sample.length === 1 && kind === 'tokens' ? `#/tokens?t=${encodeURIComponent(sample[0])}` : href,
      systemId: sys.id,
      systemName: sys.name,
    }
  }
  return [
    entry('tokens', records.filter((r) => !r.path.includes('@')), 'token', '#/figma-history'),
    entry('theme', records.filter((r) => r.path.includes('@')), 'theme value', '#/themes'),
  ].filter((e): e is ActivityInput => e !== null)
}

export function useChangeTracking(systems: DesignSystem[]) {
  const prev = useRef<Map<string, DesignSystem>>(new Map(systems.map((s) => [s.id, s])))
  useEffect(() => {
    const before = prev.current
    const next = new Map(systems.map((s) => [s.id, s]))
    for (const [id, sys] of next) {
      const old = before.get(id)
      if (!old || old === sys) continue
      const meta = pending ?? { source: 'local-edit' as const, action: 'Edited in the app' }
      const records = diffSystems(old, sys, meta.source, meta.action)
      if (records.length) { changeLog.append(records); for (const e of timelineEntries(sys, records, meta)) logActivity(e) }
    }
    pending = null
    prev.current = next
  }, [systems])
}
