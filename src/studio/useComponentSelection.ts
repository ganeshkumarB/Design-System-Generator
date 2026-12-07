import { useCallback, useMemo } from 'react'
import { useDesignSystem } from '../store/designSystemStore'
import { normaliseSelection } from './catalog'

/**
 * The components the active design system includes. Kept on the system itself, so it is
 * saved with it, travels with backups and versions, and survives navigation and reloads.
 */
export function useComponentSelection() {
  const { active, updateActive } = useDesignSystem()
  const ids = useMemo(() => normaliseSelection(active.componentSelection), [active.componentSelection])
  const selected = useMemo(() => new Set(ids), [ids])

  const write = useCallback((change: (current: Set<string>) => void) => {
    updateActive((ds) => {
      const next = new Set(normaliseSelection(ds.componentSelection))
      change(next)
      return { ...ds, componentSelection: normaliseSelection([...next]) }
    })
  }, [updateActive])

  const toggle = useCallback((id: string) => write((s) => { if (s.has(id)) s.delete(id); else s.add(id) }), [write])
  /** Select or clear several at once (a category, the search results, everything in view) */
  const setMany = useCallback((list: readonly string[], on: boolean) => write((s) => { for (const id of list) if (on) s.add(id); else s.delete(id) }), [write])

  return { ids, selected, toggle, setMany }
}
