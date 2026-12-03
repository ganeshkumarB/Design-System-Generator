/**
 * Discovery gallery: style options a designer browses before the editor opens. Every item builds a real
 * `ComponentDefinition`, so previews, validation and code generation run through the same engine as
 * anything built by hand. Items that match an existing template reuse it instead of redefining it.
 */
import type { ComponentDefinition, StateName } from '../types/component.types'

export type GalleryCategory = 'buttons' | 'navigation' | 'cards' | 'inputs' | 'other'

export const GALLERY_CATEGORIES: Array<{ id: GalleryCategory; name: string; description: string }> = [
  { id: 'buttons', name: 'Buttons', description: 'Shapes, fills and effects for actions' },
  { id: 'navigation', name: 'Navigation', description: 'Bars, rails and tab sets' },
  { id: 'cards', name: 'Cards', description: 'Surfaces for grouped content' },
  { id: 'inputs', name: 'Inputs', description: 'Text entry and search' },
  { id: 'other', name: 'Other', description: 'Badges, dropdowns, tables, modals, alerts, avatars, tooltips and pagination' },
]

export interface GalleryItem {
  /** Stable id used in `#/cg-builder?gallery=<id>` and stored on the definition as `galleryId` */
  id: string
  name: string
  category: GalleryCategory
  /** Sub-group inside "Other" (Badges, Alerts ...) */
  group?: string
  description: string
  /** Translucent and gradient styles need something behind them to read */
  backdrop?: 'mesh'
  /** State the gallery preview forces (tooltips only show on hover); the card says so */
  previewState?: Exclude<StateName, 'default'>
  /** One line shown under the preview when the style needs an action to be seen */
  previewNote?: string
  /** Existing template this item reuses, if any */
  templateId?: string
  build: () => ComponentDefinition
}
