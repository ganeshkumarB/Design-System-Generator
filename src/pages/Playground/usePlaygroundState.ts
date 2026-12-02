import { useCallback, useEffect, useMemo, useState } from 'react'
import { findComponent, type ComponentDef, type PlayProps, type PropValue } from '../../components/ui-library'
import type { CanvasBg } from '../Components/PlaygroundCard'

const KEY = 'dsg.playground.v1'

interface Stored {
  componentId: string | null
  /** Props per component so switching components keeps each configuration */
  propsById: Record<string, PlayProps>
  canvas: CanvasBg
  compare: boolean
}

const EMPTY: Stored = { componentId: null, propsById: {}, canvas: 'canvas', compare: false }

function load(): Stored {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return EMPTY
    const p = JSON.parse(raw) as Partial<Stored>
    return {
      componentId: typeof p.componentId === 'string' ? p.componentId : null,
      propsById: p.propsById && typeof p.propsById === 'object' ? p.propsById : {},
      canvas: p.canvas === 'surface' ? 'surface' : 'canvas',
      compare: Boolean(p.compare),
    }
  } catch {
    return EMPTY
  }
}

/** Playground configuration persisted in localStorage so a refresh lands on the same setup */
export function usePlaygroundState() {
  const [stored, setStored] = useState<Stored>(load)

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(stored)) } catch { /* storage full or blocked: the session still works */ }
  }, [stored])

  const rememberComponent = useCallback((id: string) => setStored((s) => (s.componentId === id ? s : { ...s, componentId: id })), [])
  const setCanvas = useCallback((canvas: CanvasBg) => setStored((s) => ({ ...s, canvas })), [])
  const setCompare = useCallback((compare: boolean) => setStored((s) => ({ ...s, compare })), [])

  const propsFor = useCallback((def: ComponentDef): PlayProps => {
    const saved = stored.propsById[def.id]
    // Drop keys a newer component definition no longer knows
    if (!saved) return def.defaults
    const out: PlayProps = { ...def.defaults }
    for (const k of Object.keys(saved)) if (k in def.defaults) out[k] = saved[k]
    return out
  }, [stored.propsById])

  const setProp = useCallback((def: ComponentDef, key: string, value: PropValue) => {
    setStored((s) => {
      const current = s.propsById[def.id] ?? def.defaults
      return { ...s, propsById: { ...s.propsById, [def.id]: { ...current, [key]: value } } }
    })
  }, [])

  const reset = useCallback((def: ComponentDef) => {
    setStored((s) => {
      if (!(def.id in s.propsById)) return s
      const propsById = { ...s.propsById }
      delete propsById[def.id]
      return { ...s, propsById }
    })
  }, [])

  const rememberedId = useMemo(() => findComponent(stored.componentId)?.id ?? null, [stored.componentId])

  return { rememberedId, rememberComponent, canvas: stored.canvas, setCanvas, compare: stored.compare, setCompare, propsFor, setProp, reset }
}
