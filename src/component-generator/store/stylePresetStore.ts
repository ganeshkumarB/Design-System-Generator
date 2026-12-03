/**
 * Reusable style presets: a variant's look (responsive style and state overrides) saved under a name so it
 * can be added to other components of the same root kind. Stored next to the component library in localStorage.
 */
import { useEffect, useState } from 'react'
import { newId } from '../../utils/id'
import type { NodeKind, ResponsiveStyle, StateOverrides } from '../types/component.types'

export interface StylePreset { id: string; name: string; kind: NodeKind; style: ResponsiveStyle; states: StateOverrides; createdAt: string }

const KEY = 'dsg.cg.presets.v1'
const listeners = new Set<() => void>()
let cache: StylePreset[] | null = null

function load(): StylePreset[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return Array.isArray(parsed) ? parsed.filter((p): p is StylePreset => !!p && typeof p === 'object' && typeof (p as StylePreset).id === 'string' && typeof (p as StylePreset).name === 'string' && typeof (p as StylePreset).style === 'object') : []
  } catch { return [] }
}
const all = () => (cache ??= load())
function persist(next: StylePreset[]) {
  cache = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* quota: presets stay in memory for the session */ }
  for (const fn of listeners) fn()
}

export const stylePresets = {
  list: (): StylePreset[] => all(),
  add(name: string, kind: NodeKind, style: ResponsiveStyle, states: StateOverrides): StylePreset {
    const preset: StylePreset = { id: newId('preset'), name: name.trim() || 'Preset', kind, style: structuredClone(style), states: structuredClone(states), createdAt: new Date().toISOString() }
    persist([preset, ...all()])
    return preset
  },
  remove(id: string) { persist(all().filter((p) => p.id !== id)) },
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
}

export function useStylePresets(): StylePreset[] {
  const [, bump] = useState(0)
  useEffect(() => stylePresets.subscribe(() => bump((n) => n + 1)), [])
  return stylePresets.list()
}
