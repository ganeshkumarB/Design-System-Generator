/**
 * Category corrections people make, per scanned source (so they survive re-scans of the same project)
 * and per component id. Kept in localStorage, included in workspace backups like every `dsg.` key.
 */
import { useSyncExternalStore } from 'react'
import { readJson, writeJson, type WriteResult } from '../workspace/storage'
import type { CategoryId, CategoryOverrides } from './classify'

const KEY = 'dsg.codebase.categories.v1'
type All = Record<string, CategoryOverrides>
const EMPTY: CategoryOverrides = {}

let cache: All | null = null
const listeners = new Set<() => void>()
const all = (): All => (cache ??= readJson<All>(KEY, {}))

export const categoryStore = {
  get: (source: string): CategoryOverrides => all()[source] ?? EMPTY,
  /** `null` removes the correction and returns the component to its detected category */
  set(source: string, componentId: string, value: CategoryId | 'none' | null): WriteResult {
    const mine = { ...(all()[source] ?? {}) }
    if (value === null) delete mine[componentId]; else mine[componentId] = value
    const next = { ...all(), [source]: mine }
    if (!Object.keys(mine).length) delete next[source]
    const result = writeJson(KEY, next)
    if (result.ok) { cache = next; for (const l of listeners) l() }
    return result
  },
  subscribe(l: () => void): () => void { listeners.add(l); return () => { listeners.delete(l) } },
  /** For tests and after a workspace restore */
  reset() { cache = null; for (const l of listeners) l() },
}

export function useCategoryOverrides(source: string): CategoryOverrides {
  return useSyncExternalStore(categoryStore.subscribe, () => categoryStore.get(source), () => EMPTY)
}
