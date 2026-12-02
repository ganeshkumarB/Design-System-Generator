/**
 * Records token-level changes of the active system into the Figma change log.
 * Pages that apply imports or syncs call `markNextChange` first so the record
 * carries the right source; everything else is a local edit.
 */
import { useEffect, useRef } from 'react'
import type { DesignSystem } from '../types/designSystem'
import type { ChangeRecord } from '../figma/types/figma.types'
import { ChangeLog, diffSystems } from '../figma'

let pending: { source: ChangeRecord['source']; action: string } | null = null

export function markNextChange(source: ChangeRecord['source'], action: string) {
  pending = { source, action }
}

export const changeLog = new ChangeLog()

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
      if (records.length) changeLog.append(records)
    }
    pending = null
    prev.current = next
  }, [systems])
}
