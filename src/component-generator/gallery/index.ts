/** Gallery catalogue and lookups. Definitions are built once per item and cached; the builder always gets a fresh copy. */
import type { ComponentDefinition } from '../types/component.types'
import { buttonGallery } from './buttons'
import { navigationGallery } from './navigation'
import { cardGallery } from './cards'
import { inputGallery } from './inputs'
import { otherGallery } from './other'
import { GALLERY_CATEGORIES, type GalleryCategory, type GalleryItem } from './types'

export { GALLERY_CATEGORIES }
export type { GalleryCategory, GalleryItem }

/** Every gallery item in catalogue order */
export const GALLERY: GalleryItem[] = [...buttonGallery, ...navigationGallery, ...cardGallery, ...inputGallery, ...otherGallery]

export function galleryItemById(id: string): GalleryItem | undefined {
  return GALLERY.find((g) => g.id === id)
}

export const isGalleryCategory = (v: string | null | undefined): v is GalleryCategory => GALLERY_CATEGORIES.some((c) => c.id === v)

const previews = new Map<string, ComponentDefinition>()

/** Definition used for a gallery preview: built once, shared, never mutated */
export function galleryPreview(item: GalleryItem): ComponentDefinition {
  let def = previews.get(item.id)
  if (!def) { def = item.build(); previews.set(item.id, def) }
  return def
}

/** Items matching a category and a free-text query over name, description, category and group */
export function searchGallery(query: string, category: GalleryCategory | 'all'): GalleryItem[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return GALLERY.filter((g) => {
    if (category !== 'all' && g.category !== category) return false
    if (terms.length === 0) return true
    const categoryName = GALLERY_CATEGORIES.find((c) => c.id === g.category)?.name ?? ''
    const hay = `${g.name} ${g.description} ${categoryName} ${g.group ?? ''}`.toLowerCase()
    return terms.every((t) => hay.includes(t))
  })
}
