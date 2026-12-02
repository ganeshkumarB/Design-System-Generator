import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ComponentDefinition } from '../../component-generator/types/component.types'
import type { CanvasState } from '../../component-generator/builder/ComponentCanvas'
import { componentLibrary, useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import { createComponent, templateById, touch, uniqueSlug } from '../../component-generator/engine'
import { useDesignSystem } from '../../store/designSystemStore'
import { readQueryParamOnce } from '../../hooks/useQueryParam'

const DRAFT_KEY = 'dsg.cg.draft.v1'

/** Builder state: the working definition (autosaved as a draft), canvas settings, selection and library access */
export function useBuilder(opts: { composition?: boolean } = {}) {
  const { active } = useDesignSystem()
  const lib = useComponentLibrary()
  const [def, setDefState] = useState<ComponentDefinition>(() => {
    const id = readQueryParamOnce('id')
    const tpl = readQueryParamOnce('template')
    if (id) { const saved = componentLibrary.get(id); if (saved) return saved }
    if (tpl) { const t = templateById(tpl); if (t) return t.build() }
    try { const raw = localStorage.getItem(DRAFT_KEY); if (raw) return JSON.parse(raw) as ComponentDefinition } catch { /* fresh */ }
    return opts.composition ? (templateById('profile-card')?.build() ?? createComponent({ name: 'New composition', category: 'custom', kind: 'stack' })) : createComponent({ name: 'New component', category: 'buttons', kind: 'button' })
  })
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => (componentLibrary.get(def.id) ? JSON.stringify(componentLibrary.get(def.id)) : ''))
  const [selectedNodeId, setSelectedNodeId] = useState<string>(def.root.id)
  const [canvas, setCanvasState] = useState<CanvasState>({ variantId: def.defaultVariantId, sizeId: def.defaultSizeId, state: 'default', viewport: 'desktop', zoom: 1, background: 'canvas', themeId: active.activeThemeId, compare: false })

  useEffect(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(def)) } catch { /* ignore */ } }, [def])
  useEffect(() => {
    // Keep canvas selections valid when variants/sizes change
    setCanvasState((c) => ({ ...c, variantId: def.variants.some((v) => v.id === c.variantId) ? c.variantId : def.defaultVariantId, sizeId: def.sizes.some((s) => s.id === c.sizeId) ? c.sizeId : def.defaultSizeId, state: def.states.includes(c.state) ? c.state : 'default' }))
  }, [def.variants, def.sizes, def.states, def.defaultVariantId, def.defaultSizeId])

  const setDef = useCallback((next: ComponentDefinition) => setDefState(touch(next)), [])
  const setCanvas = useCallback((patch: Partial<CanvasState>) => setCanvasState((c) => ({ ...c, ...patch })), [])
  const load = useCallback((next: ComponentDefinition) => { setDefState(next); setSelectedNodeId(next.root.id); setSavedSnapshot(componentLibrary.get(next.id) ? JSON.stringify(componentLibrary.get(next.id)) : '') }, [])
  const isSaved = !!componentLibrary.get(def.id)
  const dirty = JSON.stringify(def) !== savedSnapshot

  const save = useCallback(() => {
    const existing = componentLibrary.get(def.id)
    const slugs = lib.components.filter((c) => c.id !== def.id).map((c) => c.slug)
    const next = { ...def, slug: existing?.slug === def.slug ? def.slug : uniqueSlug(def.name, slugs), updatedAt: new Date().toISOString() }
    componentLibrary.upsert(next)
    setDefState(next)
    setSavedSnapshot(JSON.stringify(next))
    return next
  }, [def, lib.components])

  const library = useMemo(() => lib.byId, [lib.byId])
  return { def, setDef, load, selectedNodeId, setSelectedNodeId, canvas, setCanvas, save, isSaved, dirty, library, saved: lib.components, ds: active }
}
