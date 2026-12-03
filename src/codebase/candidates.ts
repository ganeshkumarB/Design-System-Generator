/**
 * Everything the design system can offer in place of a product component:
 * its built-in components, the user's saved custom components, and the
 * gallery styles. One list, so comparison and search agree on what exists.
 */
import type { ComponentDefinition } from '../component-generator/types/component.types'
import { componentCatalog } from '../engine/componentCatalog'
import { GALLERY, galleryPreview } from '../component-generator/gallery'
import type { DsCandidate } from './intelligence'

export interface GalleryLike { id: string; name: string; category: string; variants: string[] }

export function designSystemCandidates(custom: ComponentDefinition[], gallery: GalleryLike[]): DsCandidate[] {
  return [
    ...componentCatalog().map((c): DsCandidate => ({ id: `ds:${c.id}`, name: c.name, source: 'design-system', category: c.category, variants: [...c.variants, ...c.sizes], href: `#/components?c=${encodeURIComponent(c.id)}` })),
    ...custom.map((c): DsCandidate => ({ id: `custom:${c.id}`, name: c.name, source: 'custom', category: c.category, variants: c.variants.map((v) => v.name), href: `#/cg-builder?id=${encodeURIComponent(c.id)}` })),
    ...gallery.map((g): DsCandidate => ({ id: `gallery:${g.id}`, name: g.name, source: 'gallery', category: g.category, variants: g.variants, href: `#/cg-builder?gallery=${encodeURIComponent(g.id)}` })),
  ]
}

export const CANDIDATE_SOURCE_LABEL: Record<DsCandidate['source'], string> = { 'design-system': 'Design system', custom: 'Custom component', gallery: 'Gallery style' }

/** Gallery styles in the shape the comparison needs. Built on first use: every item builds a full definition. */
let galleryCache: GalleryLike[] | null = null
export function galleryCandidates(): GalleryLike[] {
  galleryCache ??= GALLERY.map((g) => ({ id: g.id, name: g.name, category: g.group ?? g.category, variants: galleryPreview(g).variants.map((v) => v.name) }))
  return galleryCache
}
