import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ComponentDefinition } from '../../component-generator/types/component.types'
import type { CanvasState } from '../../component-generator/builder/ComponentCanvas'
import { componentLibrary, useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import { createComponent, flatten, templateById, touch, uniqueSlug } from '../../component-generator/engine'
import { galleryItemById } from '../../component-generator/gallery'
import { slugify } from '../../utils/id'
import { useDesignSystem } from '../../store/designSystemStore'
import { usePreviewTheme } from '../../components/common/previewTheme'
import { readQueryParamOnce } from '../../hooks/useQueryParam'

const DRAFT_KEY = 'dsg.cg.draft.v1'

/** Translucent styles are unreadable on a flat canvas, so they open on the coloured backdrop */
function needsBackdrop(def: ComponentDefinition): boolean {
  const uses = (s: { backdropFilter?: string } | undefined) => Boolean(s?.backdropFilter)
  return def.variants.some((v) => uses(v.style.base) || uses(v.style.md) || uses(v.style.lg)) || flatten(def.root).some((n) => uses(n.style?.base))
}

/** Builder state: the working definition (autosaved as a draft), canvas settings, selection and library access */
export function useBuilder(opts: { composition?: boolean } = {}) {
  const { active } = useDesignSystem()
  const lib = useComponentLibrary()
  // Deep links: `?id=<saved id>`, `?gallery=<gallery id>` (optionally `&variant=<variant slug>`) and `?template=<template id>`.
  // `?template=` also accepts a gallery id so either parameter opens a gallery style.
  const [initial] = useState<{ def: ComponentDefinition; variant: string | null }>(() => {
    const id = readQueryParamOnce('id')
    const gallery = readQueryParamOnce('gallery')
    const tpl = readQueryParamOnce('template')
    const variant = readQueryParamOnce('variant')
    const start = (): ComponentDefinition => {
      if (id) { const saved = componentLibrary.get(id); if (saved) return saved }
      if (gallery) { const g = galleryItemById(gallery); if (g) return g.build() }
      if (tpl) { const t = templateById(tpl); if (t) return t.build(); const g = galleryItemById(tpl); if (g) return g.build() }
      try { const raw = localStorage.getItem(DRAFT_KEY); if (raw) return JSON.parse(raw) as ComponentDefinition } catch { /* fresh */ }
      return opts.composition ? (templateById('profile-card')?.build() ?? createComponent({ name: 'New composition', category: 'custom', kind: 'stack' })) : createComponent({ name: 'New component', category: 'buttons', kind: 'button' })
    }
    return { def: start(), variant }
  })
  const [def, setDefState] = useState<ComponentDefinition>(initial.def)
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => (componentLibrary.get(def.id) ? JSON.stringify(componentLibrary.get(def.id)) : ''))
  const [selectedNodeId, setSelectedNodeId] = useState<string>(def.root.id)
  const startTheme = usePreviewTheme(active)
  const [canvas, setCanvasState] = useState<CanvasState>(() => ({ variantId: def.variants.find((v) => slugify(v.name) === initial.variant)?.id ?? def.defaultVariantId, sizeId: def.defaultSizeId, state: 'default', viewport: 'desktop', zoom: 1, background: needsBackdrop(def) ? 'mesh' : 'canvas', themeId: startTheme.id, compare: false }))

  useEffect(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(def)) } catch { /* ignore */ } }, [def])
  useEffect(() => {
    // Keep canvas selections valid when variants/sizes change
    setCanvasState((c) => ({ ...c, variantId: def.variants.some((v) => v.id === c.variantId) ? c.variantId : def.defaultVariantId, sizeId: def.sizes.some((s) => s.id === c.sizeId) ? c.sizeId : def.defaultSizeId, state: def.states.includes(c.state) ? c.state : 'default' }))
  }, [def.variants, def.sizes, def.states, def.defaultVariantId, def.defaultSizeId])

  const setDef = useCallback((next: ComponentDefinition) => setDefState(touch(next)), [])
  const setCanvas = useCallback((patch: Partial<CanvasState>) => setCanvasState((c) => ({ ...c, ...patch })), [])
  const load = useCallback((next: ComponentDefinition) => { setDefState(next); setSelectedNodeId(next.root.id); setSavedSnapshot(componentLibrary.get(next.id) ? JSON.stringify(componentLibrary.get(next.id)) : ''); setCanvasState((c) => ({ ...c, variantId: next.defaultVariantId, sizeId: next.defaultSizeId, state: 'default', background: needsBackdrop(next) ? 'mesh' : c.background === 'mesh' ? 'canvas' : c.background })) }, [])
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
