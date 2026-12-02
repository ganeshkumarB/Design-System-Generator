/** Templates the user saved from a built-in one, kept in localStorage */
import { useSyncExternalStore } from 'react'
import { readJson, writeJson } from '../workspace/storage'
import type { SystemTemplate } from './systemTemplates'

const KEY = 'dsg.templates.v1'

const valid = (t: unknown): t is SystemTemplate => !!t && typeof t === 'object' && typeof (t as SystemTemplate).id === 'string' && typeof (t as SystemTemplate).name === 'string' && !!(t as SystemTemplate).input && Array.isArray((t as SystemTemplate).radius)

function load(): SystemTemplate[] {
  const raw = readJson<unknown>(KEY, [])
  return Array.isArray(raw) ? raw.filter(valid).map((t) => ({ ...t, custom: true })) : []
}

let templates = load()
const listeners = new Set<() => void>()

function commit(next: SystemTemplate[]): boolean {
  templates = next
  listeners.forEach((l) => l())
  return writeJson(KEY, next).ok
}

export const userTemplates = {
  list: () => templates,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
  /** Returns false when the browser had no room to store it (it stays available for this session) */
  save: (tpl: SystemTemplate) => commit(templates.some((t) => t.id === tpl.id) ? templates.map((t) => (t.id === tpl.id ? tpl : t)) : [tpl, ...templates]),
  remove: (id: string) => commit(templates.filter((t) => t.id !== id)),
}

export function useUserTemplates(): SystemTemplate[] {
  return useSyncExternalStore(userTemplates.subscribe, userTemplates.list, userTemplates.list)
}
