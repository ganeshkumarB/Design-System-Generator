/**
 * Recently used and favourite search results. Stored as small snapshots so they
 * can be listed before the index is ready; the palette swaps in the live item
 * when it still exists and hides the ones that no longer do.
 */
import { readJson, writeJson } from '../workspace/storage'
import type { SearchItem } from './searchIndex'

export const RECENT_KEY = 'dsg.search.recent.v1'
export const FAVORITES_KEY = 'dsg.search.favorites.v1'
export const MAX_RECENT = 8
export const MAX_FAVORITES = 30

export type Pin = Pick<SearchItem, 'id' | 'kind' | 'title' | 'subtitle' | 'href' | 'projectId' | 'swatch'>

const toPin = ({ id, kind, title, subtitle, href, projectId, swatch }: SearchItem): Pin => ({ id, kind, title, subtitle, href, projectId, swatch })
const isPin = (v: unknown): v is Pin => !!v && typeof v === 'object' && typeof (v as Pin).id === 'string' && typeof (v as Pin).kind === 'string' && typeof (v as Pin).title === 'string'
const load = (key: string): Pin[] => { const v = readJson<unknown>(key, []); return Array.isArray(v) ? v.filter(isPin) : [] }

export const loadRecent = () => load(RECENT_KEY)
export const loadFavorites = () => load(FAVORITES_KEY)

/** Most recent first, no repeats */
export function withRecent(list: Pin[], item: SearchItem): Pin[] {
  return [toPin(item), ...list.filter((p) => p.id !== item.id)].slice(0, MAX_RECENT)
}

/** Adds the item, or removes it if it is already a favourite. Newest first. */
export function toggledFavorite(list: Pin[], item: SearchItem): Pin[] {
  return list.some((p) => p.id === item.id) ? list.filter((p) => p.id !== item.id) : [toPin(item), ...list].slice(0, MAX_FAVORITES)
}

export const saveRecent = (list: Pin[]) => writeJson(RECENT_KEY, list)
export const saveFavorites = (list: Pin[]) => writeJson(FAVORITES_KEY, list)

/** Pins that still exist in the index, as their live items; while `pending` (data still loading) unknown pins are kept as stored */
export function resolvePins(pins: Pin[], byId: Map<string, SearchItem>, pending: (pin: Pin) => boolean): SearchItem[] {
  const out: SearchItem[] = []
  for (const p of pins) {
    const live = byId.get(p.id)
    if (live) out.push(live)
    else if (pending(p)) out.push(p)
  }
  return out
}
