/** Helpers shared by the gallery definitions. Every visual value is a token reference or a literal built from them. */
import type { ComponentDefinition, GenCategory, StateOverrides, StyleProps } from '../types/component.types'
import { createComponent, refreshDocs, renameComponent, type CreateComponentInput, type SizeInput } from '../engine/componentFactory'
import { createNode, DISABLED_STYLE, FOCUS_RING, LOADING_STYLE, type NodeOverrides } from '../engine/componentComposer'
import { templateById } from '../templates'
import type { GalleryCategory, GalleryItem } from './types'

const GEN_CATEGORY: Record<GalleryCategory, GenCategory> = { buttons: 'buttons', navigation: 'navigation', cards: 'cards', inputs: 'inputs', other: 'data-display' }

type ItemOptions = Partial<Pick<GalleryItem, 'group' | 'backdrop' | 'previewState' | 'previewNote'>> & { genCategory?: GenCategory }

/** A new gallery style; `build` returns the factory input and the result is stamped with the gallery id */
export function style(id: string, name: string, category: GalleryCategory, description: string, build: () => Omit<CreateComponentInput, 'name' | 'category'>, options: ItemOptions = {}): GalleryItem {
  const { genCategory, ...rest } = options
  return {
    id, name, category, description, ...rest,
    build: (): ComponentDefinition => ({ ...createComponent({ ...build(), name, category: genCategory ?? GEN_CATEGORY[category] }), galleryId: id }),
  }
}

/** A gallery entry backed by an existing template, shown under the gallery's name for that style */
export function fromTemplate(id: string, templateId: string, name: string, category: GalleryCategory, description: string, options: ItemOptions = {}): GalleryItem {
  const { genCategory: _unused, ...rest } = options
  return {
    id, name, category, description, templateId, ...rest,
    build: (): ComponentDefinition => {
      const template = templateById(templateId)
      if (!template) throw new Error(`Gallery item "${id}" points at unknown template "${templateId}"`)
      const def = template.build()
      return { ...refreshDocs(renameComponent(def, name)), galleryId: id }
    },
  }
}

/** `color-mix()` of a colour token with transparency, for glass fills, hairlines and glows */
export const mix = (token: string, percent: number) => `color-mix(in srgb, {${token}} ${percent}%, transparent)`

export const FOCUS: StyleProps = { shadow: FOCUS_RING }

/** Full state set for an interactive variant */
export const interactive = (hover: StyleProps, active?: StyleProps, extra: StateOverrides = {}): StateOverrides => ({ hover, active: active ?? hover, focus: FOCUS, disabled: DISABLED_STYLE, loading: LOADING_STYLE, ...extra })

/** Button root without the kind's own hover and active colours, so each variant owns every state */
export function buttonRoot(label: string, overrides: NodeOverrides = {}) {
  const node = createNode('button', { name: 'Button', ...overrides, content: { label, iconPlacement: 'none', ...(overrides.content ?? {}) } })
  delete node.states
  return node
}

export const FIELD_SIZES: SizeInput[] = [
  { name: 'sm', style: { minHeight: '{input.height-sm}', typography: 'body-sm' } },
  { name: 'md', style: { minHeight: '{input.height-md}', typography: 'body' } },
  { name: 'lg', style: { minHeight: '{input.height-lg}', typography: 'body-lg' } },
]

export const BADGE_SIZES: SizeInput[] = [
  { name: 'sm', style: { typography: 'caption', padding: '0 {spacing.2}', minHeight: 'calc({sizing.control-sm} - 12px)' } },
  { name: 'md', style: { typography: 'body-sm', padding: '0 {spacing.2}', minHeight: 'calc({sizing.control-sm} - 8px)' } },
  { name: 'lg', style: { typography: 'body', padding: '0 {spacing.3}', minHeight: '{sizing.control-sm}' } },
]

export const labelProp = (nodeId: string, value: string) => ({ name: 'label', type: 'string' as const, default: value, bind: `${nodeId}.content.label`, description: 'Visible label' })
