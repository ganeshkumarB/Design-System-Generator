import { useCallback, useMemo } from 'react'
import { useDesignSystem } from '../store/designSystemStore'
import { normaliseSelection, startingSets, type StartingSet } from './catalog'

/**
 * The components the active design system includes. Kept on the system itself, so it is
 * saved with it, travels with backups and versions, and survives navigation and reloads.
 */
export function useComponentSelection() {
  const { active, updateActive } = useDesignSystem()
  const ids = useMemo(() => normaliseSelection(active.componentSelection), [active.componentSelection])
  const selected = useMemo(() => new Set(ids), [ids])
  const sets = useMemo(() => startingSets(active.input?.category), [active.input?.category])
  /** The set the selection started from, when it is one this system still offers */
  const base: StartingSet | undefined = sets.find((s) => s.id === active.componentStartingSet)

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
  /** Replace the selection with a starting set and remember it, so later edits read as changes to it */
  const applySet = useCallback((set: StartingSet) => {
    updateActive((ds) => ({ ...ds, componentSelection: [...set.ids], componentStartingSet: set.id }))
  }, [updateActive])

  return { ids, selected, toggle, setMany, sets, base, applySet }
}
