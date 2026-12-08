import { useCallback, useMemo } from 'react'
import { useDesignSystem } from '../store/designSystemStore'
import { galleryItemById, type GalleryItem } from '../component-generator/gallery'
import type { ComponentStyleChoice } from '../types/designSystem'
import { catalogEntry } from './catalog'

const BUTTONS = ['btn-pill', 'btn-square', 'btn-rounded-rect', 'btn-gradient', 'btn-glow', 'btn-glass', 'btn-outline', 'btn-ghost', 'btn-soft', 'btn-raised']
const ALERTS = ['alert-soft', 'alert-accent', 'alert-solid']

/**
 * Which gallery styles are a style of which catalog component. Curated rather than searched: a text search
 * for "button" also finds tooltips, menus and pagers whose descriptions mention buttons. A component that is
 * not listed has no ready-made styles and uses the default.
 */
const STYLES_FOR: Record<string, readonly string[]> = {
  button: BUTTONS,
  'icon-button': ['btn-icon'],
  'split-button': ['btn-split'],
  link: ['btn-link'],
  card: ['card-minimal', 'card-bordered', 'card-elevated', 'card-glass', 'card-gradient', 'card-interactive', 'card-statistic', 'card-profile'],
  stat: ['card-statistic'],
  input: ['input-outlined', 'input-filled', 'input-underline', 'input-floating', 'input-rounded'],
  'search-field': ['input-search'],
  tabs: ['nav-underline-tabs', 'nav-segmented', 'nav-pill'],
  'segmented-control': ['nav-segmented'],
  'navigation-bar': ['nav-top', 'nav-floating', 'nav-pill'],
  sidebar: ['nav-sidebar', 'nav-vertical'],
  badge: ['badge-soft', 'badge-solid', 'badge-outline'],
  dropdown: ['dropdown-menu-button'],
  menu: ['dropdown-menu-button'],
  select: ['dropdown-select'],
  table: ['table-data'],
  modal: ['modal-confirm'],
  dialog: ['modal-confirm'],
  alert: ALERTS,
  banner: ALERTS,
  avatar: ['avatar-shapes', 'avatar-group', 'avatar-status'],
  tooltip: ['tooltip-icon', 'tooltip-below'],
  pagination: ['pagination-numbered', 'pagination-simple'],
}

/** Gallery styles offered for one catalog component, in gallery order */
export function stylesForComponent(catalogId: string): GalleryItem[] {
  return (STYLES_FOR[catalogId] ?? []).map((id) => galleryItemById(id)).filter((g): g is GalleryItem => !!g)
}

/** Drops choices for components that no longer exist or styles the gallery no longer has */
export function normaliseStyles(raw: Record<string, ComponentStyleChoice> | undefined): Record<string, ComponentStyleChoice> {
  const out: Record<string, ComponentStyleChoice> = {}
  for (const [id, c] of Object.entries(raw ?? {})) {
    if (catalogEntry(id) && c && typeof c.galleryId === 'string' && typeof c.variant === 'string' && galleryItemById(c.galleryId)) out[id] = { galleryId: c.galleryId, variant: c.variant }
  }
  return out
}

/**
 * The style chosen for each selected component. Kept on the system, like the selection itself,
 * so it is saved with it and survives regeneration, versions and backups.
 */
export function useComponentStyles() {
  const { active, updateActive } = useDesignSystem()
  const choices = useMemo(() => normaliseStyles(active.componentStyles), [active.componentStyles])
  /** Set or clear (undefined) the style for one component */
  const choose = useCallback((catalogId: string, choice: ComponentStyleChoice | undefined) => {
    updateActive((ds) => {
      const next = normaliseStyles(ds.componentStyles)
      if (choice) next[catalogId] = choice
      else delete next[catalogId]
      return { ...ds, componentStyles: next }
    })
  }, [updateActive])
  return { choices, choose }
}
