/**
 * Saved custom components, persisted in localStorage as JSON. Definitions are
 * small (no images), so a few hundred fit comfortably. Pages subscribe through
 * the hook; every write notifies.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { logActivity } from '../../workspace/activity'
import type { ComponentDefinition, GenCategory } from '../types/component.types'

const KEY = 'dsg.components.v1'
const listeners = new Set<() => void>()

function load(): ComponentDefinition[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter((c): c is ComponentDefinition => !!c && typeof c === 'object' && 'root' in c && 'variants' in c) : []
  } catch {
    return []
  }
}

let cache: ComponentDefinition[] | null = null
const all = () => (cache ??= load())

function persist(next: ComponentDefinition[]) {
  cache = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* quota: the library stays in memory for the session */ }
  for (const fn of listeners) fn()
}

export const componentLibrary = {
  list: (): ComponentDefinition[] => all(),
  get: (id: string) => all().find((c) => c.id === id),
  bySlug: (slug: string) => all().find((c) => c.slug === slug),
  upsert(def: ComponentDefinition) {
    const exists = all().some((c) => c.id === def.id)
    const next = exists ? all().map((c) => (c.id === def.id ? def : c)) : [def, ...all()]
    persist(next)
    // Saving the same component repeatedly while building reads as one entry
    logActivity({ kind: 'component', title: exists ? `Updated component ${def.name}` : `Created component ${def.name}`, href: `#/cg-builder?id=${def.id}`, group: `component:${def.id}:${exists ? 'update' : 'create'}`, foldWithin: 5 * 60 * 1000 })
  },
  remove(id: string) {
    const def = all().find((c) => c.id === id)
    persist(all().filter((c) => c.id !== id))
    if (def) logActivity({ kind: 'component', title: `Deleted component ${def.name}`, href: '#/cg-library' })
  },
  setFavorite(id: string, favorite: boolean) { persist(all().map((c) => (c.id === id ? { ...c, favorite } : c))) },
  replaceAll(defs: ComponentDefinition[]) { persist(defs) },
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
}

export interface LibraryFilter { query: string; category: GenCategory | 'all'; favoritesOnly: boolean }

export function useComponentLibrary() {
  const [, bump] = useState(0)
  useEffect(() => componentLibrary.subscribe(() => bump((n) => n + 1)), [])
  const components = componentLibrary.list()
  const filter = useCallback((f: LibraryFilter) => {
    const q = f.query.trim().toLowerCase()
    return components.filter((c) => (f.category === 'all' || c.category === f.category) && (!f.favoritesOnly || c.favorite) && (!q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q) || c.tags.some((t) => t.toLowerCase().includes(q))))
  }, [components])
  const byId = useMemo(() => Object.fromEntries(components.map((c) => [c.id, c])), [components])
  return { components, byId, filter, upsert: componentLibrary.upsert, remove: componentLibrary.remove, setFavorite: componentLibrary.setFavorite }
}
