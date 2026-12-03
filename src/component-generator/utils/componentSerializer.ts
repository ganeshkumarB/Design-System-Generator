/**
 * JSON import/export for component definitions. Export is a plain envelope
 * (`$format`, `$formatVersion`); import validates the shape, fills defaults for
 * fields older files may lack, regenerates colliding ids and uniquifies slugs.
 */
import { newId, slugify } from '../../utils/id'
import type { ComponentDefinition, ComponentDocs, ComponentNode, GenCategory, SizeDef, StateName, StyleProps, VariantDef } from '../types/component.types'
import { GEN_CATEGORIES, STATE_NAMES } from '../types/component.types'

export const COMPONENT_FORMAT = 'dsg-component'
export const LIBRARY_FORMAT = 'dsg-component-library'
export const FORMAT_VERSION = 1

export interface ComponentEnvelope { $format: typeof COMPONENT_FORMAT; $formatVersion: number; exportedAt?: string; component: ComponentDefinition }
export interface LibraryEnvelope { $format: typeof LIBRARY_FORMAT; $formatVersion: number; exportedAt?: string; components: ComponentDefinition[] }

export type ParseResult = { ok: true; components: ComponentDefinition[]; warnings: string[] } | { ok: false; error: string }

/** Stable JSON: keys in insertion order, 2-space indent */
export function serializeComponent(def: ComponentDefinition): string {
  const envelope: ComponentEnvelope = { $format: COMPONENT_FORMAT, $formatVersion: FORMAT_VERSION, component: def }
  return JSON.stringify(envelope, null, 2)
}

export function serializeLibrary(defs: ComponentDefinition[]): string {
  const envelope: LibraryEnvelope = { $format: LIBRARY_FORMAT, $formatVersion: FORMAT_VERSION, components: defs }
  return JSON.stringify(envelope, null, 2)
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isString = (v: unknown): v is string => typeof v === 'string'

function checkNode(raw: unknown, path: string, ids: Set<string>, warnings: string[]): ComponentNode | string {
  if (!isRecord(raw)) return `${path} is not an object`
  if (!isString(raw.id) || !raw.id) return `${path}.id is missing`
  if (!isString(raw.kind) || !raw.kind) return `${path}.kind is missing`
  if (raw.content !== undefined && !isRecord(raw.content)) return `${path}.content must be an object`
  let id: string = raw.id
  if (ids.has(id)) { warnings.push(`Duplicate node id "${id}" was regenerated`); id = newId('node'); raw.id = id }
  ids.add(id)
  const node = { ...raw, content: isRecord(raw.content) ? raw.content : {} } as unknown as ComponentNode
  if (raw.style !== undefined && !isRecord(raw.style)) return `${path}.style must be an object`
  if (node.style && !isRecord((node.style as Record<string, unknown>).base)) {
    // Legacy flat style → base layer
    const flat = node.style as Record<string, unknown>
    if (!('md' in flat) && !('lg' in flat)) { node.style = { base: flat as StyleProps }; warnings.push(`${path}.style had no base layer; wrapped it`) }
    else node.style = { ...(node.style as object), base: {} }
  }
  if (raw.children !== undefined) {
    if (!Array.isArray(raw.children)) return `${path}.children must be an array`
    const children: ComponentNode[] = []
    for (let i = 0; i < raw.children.length; i++) {
      const c = checkNode(raw.children[i], `${path}.children[${i}]`, ids, warnings)
      if (typeof c === 'string') return c
      children.push(c)
    }
    node.children = children
  }
  return node
}

function checkVariant(raw: unknown, path: string): VariantDef | string {
  if (!isRecord(raw)) return `${path} is not an object`
  if (!isString(raw.id) || !raw.id) return `${path}.id is missing`
  if (!isString(raw.name)) return `${path}.name is missing`
  const style = isRecord(raw.style) ? raw.style : { base: {} }
  const responsive = { ...style, base: isRecord(style.base) ? style.base : {} } as VariantDef['style']
  const states = isRecord(raw.states) ? (raw.states as VariantDef['states']) : {}
  // Key order matches the factory so a round trip serializes to identical text
  return isString(raw.description) ? { id: raw.id, name: raw.name, description: raw.description, style: responsive, states } : { id: raw.id, name: raw.name, style: responsive, states }
}

function checkSize(raw: unknown, path: string): SizeDef | string {
  if (!isRecord(raw)) return `${path} is not an object`
  if (!isString(raw.id) || !raw.id) return `${path}.id is missing`
  if (!isString(raw.name)) return `${path}.name is missing`
  return { id: raw.id, name: raw.name, style: isRecord(raw.style) ? (raw.style as SizeDef['style']) : {} }
}

const DEFAULT_DOCS: ComponentDocs = { description: '', usage: '', accessibility: '', examples: '', edited: false }

/** Validate one raw definition, filling defaults; returns an error string when the shape is unusable */
export function normalizeComponent(raw: unknown, warnings: string[], label = 'component'): ComponentDefinition | string {
  if (!isRecord(raw)) return `${label} is not an object`
  if (!isString(raw.name) || !raw.name.trim()) return `${label}.name is missing`
  const root = checkNode(raw.root, `${label}.root`, new Set(), warnings)
  if (typeof root === 'string') return root
  if (!Array.isArray(raw.variants) || raw.variants.length === 0) return `${label}.variants must be a non-empty array`
  const variants: VariantDef[] = []
  for (let i = 0; i < raw.variants.length; i++) {
    const v = checkVariant(raw.variants[i], `${label}.variants[${i}]`)
    if (typeof v === 'string') return v
    variants.push(v)
  }
  let defaultVariantId = isString(raw.defaultVariantId) ? raw.defaultVariantId : ''
  if (!variants.some((v) => v.id === defaultVariantId)) { warnings.push(`${label}: default variant not found, using "${variants[0].name}"`); defaultVariantId = variants[0].id }
  const sizes: SizeDef[] = []
  if (Array.isArray(raw.sizes)) for (let i = 0; i < raw.sizes.length; i++) {
    const s = checkSize(raw.sizes[i], `${label}.sizes[${i}]`)
    if (typeof s === 'string') return s
    sizes.push(s)
  }
  if (sizes.length === 0) { sizes.push({ id: newId('size'), name: 'md', style: {} }); warnings.push(`${label}: no sizes, added "md"`) }
  let defaultSizeId = isString(raw.defaultSizeId) ? raw.defaultSizeId : ''
  if (!sizes.some((s) => s.id === defaultSizeId)) defaultSizeId = (sizes.find((s) => s.name === 'md') ?? sizes[0]).id
  const category = GEN_CATEGORIES.some((c) => c.id === raw.category) ? (raw.category as GenCategory) : 'custom'
  if (category !== raw.category) warnings.push(`${label}: unknown category "${String(raw.category)}", using "custom"`)
  const states = Array.isArray(raw.states) ? (raw.states.filter((s): s is StateName => (STATE_NAMES as string[]).includes(s as string))) : []
  if (!states.includes('default')) states.unshift('default')
  const now = new Date().toISOString()
  const docs = isRecord(raw.docs) ? { ...DEFAULT_DOCS, ...(raw.docs as Partial<ComponentDocs>) } : DEFAULT_DOCS
  const def: ComponentDefinition = {
    schemaVersion: 1,
    id: isString(raw.id) && raw.id ? raw.id : newId('cmp'),
    name: raw.name.trim(),
    slug: isString(raw.slug) && raw.slug ? slugify(raw.slug) : slugify(raw.name),
    category,
    description: isString(raw.description) ? raw.description : '',
    root,
    variants,
    defaultVariantId,
    sizes,
    defaultSizeId,
    states,
    props: Array.isArray(raw.props) ? (raw.props.filter((p) => isRecord(p) && isString(p.name) && isString(p.bind)) as ComponentDefinition['props']) : [],
    docs,
    tags: Array.isArray(raw.tags) ? raw.tags.filter(isString) : [],
    favorite: raw.favorite === true,
    createdAt: isString(raw.createdAt) ? raw.createdAt : now,
    updatedAt: isString(raw.updatedAt) ? raw.updatedAt : now,
  }
  if (isString(raw.templateId)) def.templateId = raw.templateId
  if (isString(raw.galleryId)) def.galleryId = raw.galleryId
  if (raw.composition === true) def.composition = true
  return def
}

/**
 * Parse exported JSON: a component envelope, a library envelope, a bare definition or an array of them.
 * Slugs are made unique against `existingSlugs` and each other; ids colliding inside the file are regenerated.
 */
export function parseComponentJson(text: string, existingSlugs: string[] = []): ParseResult {
  let data: unknown
  try { data = JSON.parse(text) } catch { return { ok: false, error: 'The file is not valid JSON' } }
  const warnings: string[] = []
  let rawList: unknown[]
  if (isRecord(data) && data.$format === COMPONENT_FORMAT) rawList = [data.component]
  else if (isRecord(data) && data.$format === LIBRARY_FORMAT) rawList = Array.isArray(data.components) ? data.components : []
  else if (Array.isArray(data)) rawList = data
  else if (isRecord(data) && 'root' in data && 'variants' in data) rawList = [data]
  else return { ok: false, error: 'Not a component export: expected a "dsg-component" or "dsg-component-library" file' }
  if (isRecord(data) && typeof data.$formatVersion === 'number' && data.$formatVersion > FORMAT_VERSION) warnings.push(`File format ${data.$formatVersion} is newer than this app understands (${FORMAT_VERSION}); unknown fields were ignored`)
  if (rawList.length === 0) return { ok: false, error: 'The file contains no components' }

  const components: ComponentDefinition[] = []
  const slugs = [...existingSlugs]
  const ids = new Set<string>()
  for (let i = 0; i < rawList.length; i++) {
    const result = normalizeComponent(rawList[i], warnings, rawList.length === 1 ? 'component' : `components[${i}]`)
    if (typeof result === 'string') return { ok: false, error: result }
    if (ids.has(result.id)) { warnings.push(`Duplicate component id "${result.id}" was regenerated`); result.id = newId('cmp') }
    ids.add(result.id)
    if (slugs.includes(result.slug)) {
      let n = 2
      while (slugs.includes(`${result.slug}-${n}`)) n++
      warnings.push(`Slug "${result.slug}" already exists; imported as "${result.slug}-${n}"`)
      result.slug = `${result.slug}-${n}`
    }
    slugs.push(result.slug)
    components.push(result)
  }
  return { ok: true, components, warnings }
}
