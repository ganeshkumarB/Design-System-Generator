/**
 * Creates and edits component definitions. Every function is pure and returns
 * a new definition; ids are generated with `newId`, slugs with `slugify`.
 */
import type { DesignSystem } from '../../types/designSystem'
import { newId, slugify } from '../../utils/id'
import type { A11yProps, Breakpoint, ComponentDefinition, ComponentDocs, ComponentNode, ContentProps, GenCategory, InteractionDef, NodeKind, PropDef, ResponsiveStyle, SizeDef, StateName, StateOverrides, StyleProps, VariantDef } from '../types/component.types'
import { GEN_CATEGORIES } from '../types/component.types'
import { createNode, DISABLED_STYLE, FOCUS_RING, flatten, isInteractiveKind, LOADING_STYLE, cloneNodeWithIds } from './componentComposer'
import { tokenRefsIn } from '../utils/tokenResolver'

/** Variant input without ids; `style` may be a base-layer `StyleProps` or a full responsive style */
export interface VariantInput { name: string; description?: string; style?: StyleProps | ResponsiveStyle; states?: StateOverrides }
export interface SizeInput { name: string; style: StyleProps }

export interface CreateComponentInput {
  name: string
  category: GenCategory
  /** Root node kind when `root` is not supplied (default `box`) */
  kind?: NodeKind
  root?: ComponentNode
  variants?: VariantInput[]
  sizes?: SizeInput[]
  description?: string
  tags?: string[]
  props?: PropDef[]
  templateId?: string
  composition?: boolean
  /** Slugs already in the library, so the new slug is unique */
  existingSlugs?: string[]
  /** Overrides the default state list derived from the root kind */
  states?: StateName[]
}

/** Slug unique against `existing` (`button`, `button-2`, `button-3` …) */
export function uniqueSlug(name: string, existing: string[]): string {
  const base = slugify(name)
  if (!existing.includes(base)) return base
  let n = 2
  while (existing.includes(`${base}-${n}`)) n++
  return `${base}-${n}`
}

/** `primary-button` → `PrimaryButton`; always starts with a letter */
export function pascalName(nameOrSlug: string): string {
  const pascal = slugify(nameOrSlug).split('-').filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join('')
  return /^[A-Za-z]/.test(pascal) ? pascal : `C${pascal}`
}

const isResponsive = (s: StyleProps | ResponsiveStyle): s is ResponsiveStyle => 'base' in s

/** Default states by kind: interactive kinds get the full set, static ones only default and hover */
export function defaultStatesFor(kind: NodeKind): StateName[] {
  return isInteractiveKind(kind) ? ['default', 'hover', 'focus', 'active', 'disabled', 'loading'] : ['default', 'hover']
}

/** Size scale for controls (height, padding, type) or for containers (padding, gap) */
export function defaultSizesFor(kind: NodeKind): SizeInput[] {
  if (isInteractiveKind(kind)) {
    return [
      { name: 'xs', style: { minHeight: 'calc({sizing.control-sm} - 4px)', padding: '0 {spacing.2}', gap: '{spacing.1}', typography: 'caption' } },
      { name: 'sm', style: { minHeight: '{sizing.control-sm}', padding: '0 {spacing.3}', gap: '{spacing.1}', typography: 'body-sm' } },
      { name: 'md', style: { minHeight: '{sizing.control-md}', padding: '0 {sizing.control-padding-x}', gap: '{sizing.control-gap}', typography: 'body' } },
      { name: 'lg', style: { minHeight: '{sizing.control-lg}', padding: '0 {spacing.5}', gap: '{spacing.2}', typography: 'body-lg' } },
      { name: 'xl', style: { minHeight: 'calc({sizing.control-lg} + 8px)', padding: '0 {spacing.6}', gap: '{spacing.3}', typography: 'body-lg' } },
    ]
  }
  return [
    { name: 'xs', style: { padding: '{spacing.2}', gap: '{spacing.2}' } },
    { name: 'sm', style: { padding: '{spacing.3}', gap: '{spacing.2}' } },
    { name: 'md', style: { padding: '{spacing.5}', gap: '{spacing.4}' } },
    { name: 'lg', style: { padding: '{spacing.6}', gap: '{spacing.5}' } },
    { name: 'xl', style: { padding: '{spacing.8}', gap: '{spacing.6}' } },
  ]
}

/** State overrides every interactive default variant starts with */
export function defaultStateOverrides(kind: NodeKind): StateOverrides {
  return isInteractiveKind(kind) ? { focus: { shadow: FOCUS_RING }, disabled: DISABLED_STYLE, loading: LOADING_STYLE } : {}
}

function toVariant(input: VariantInput, kind: NodeKind, index: number): VariantDef {
  const style: ResponsiveStyle = input.style ? (isResponsive(input.style) ? input.style : { base: input.style }) : { base: {} }
  const states = input.states ?? (index === 0 ? defaultStateOverrides(kind) : {})
  const v: VariantDef = { id: newId('var'), name: input.name, style, states }
  if (input.description) return { id: v.id, name: v.name, description: input.description, style, states }
  return v
}

/** A complete, valid definition from a few fields; docs are generated from the result */
export function createComponent(input: CreateComponentInput, ds?: DesignSystem): ComponentDefinition {
  const kind = input.root?.kind ?? input.kind ?? 'box'
  const root = input.root ?? createNode(kind)
  const variantInputs = input.variants?.length ? input.variants : [{ name: 'Default' }]
  const variants = variantInputs.map((v, i) => toVariant(v, kind, i))
  const sizeInputs = input.sizes?.length ? input.sizes : defaultSizesFor(kind)
  const sizes: SizeDef[] = sizeInputs.map((s) => ({ id: newId('size'), name: s.name, style: s.style }))
  const now = new Date().toISOString()
  const def: ComponentDefinition = {
    schemaVersion: 1,
    id: newId('cmp'),
    name: input.name.trim(),
    slug: uniqueSlug(input.name, input.existingSlugs ?? []),
    category: input.category,
    description: input.description ?? '',
    root,
    variants,
    defaultVariantId: variants[0].id,
    sizes,
    defaultSizeId: (sizes.find((s) => s.name === 'md') ?? sizes[0]).id,
    states: input.states ?? defaultStatesFor(kind),
    props: input.props ?? [],
    docs: { description: '', usage: '', accessibility: '', examples: '', edited: false },
    tags: input.tags ?? [],
    favorite: false,
    createdAt: now,
    updatedAt: now,
  }
  if (input.templateId) def.templateId = input.templateId
  if (input.composition) def.composition = true
  if (!def.description) def.description = defaultDescription(def)
  def.docs = generateDocs(def, ds)
  return def
}

/** Bump `updatedAt` */
export function touch(def: ComponentDefinition): ComponentDefinition {
  return { ...def, updatedAt: new Date().toISOString() }
}

// ---------------------------------------------------------------- variants

const uniqueName = (name: string, taken: string[]): string => {
  if (!taken.some((t) => t.toLowerCase() === name.toLowerCase())) return name
  let n = 2
  while (taken.some((t) => t.toLowerCase() === `${name} ${n}`.toLowerCase())) n++
  return `${name} ${n}`
}

/** Append a variant; when `from` names an existing variant its style and states are copied */
export function addVariant(def: ComponentDefinition, name: string, from?: string): ComponentDefinition {
  const source = from ? def.variants.find((v) => v.id === from) : undefined
  const v: VariantDef = {
    id: newId('var'), name: uniqueName(name.trim() || 'Variant', def.variants.map((x) => x.name)),
    style: source ? structuredClone(source.style) : { base: {} },
    states: source ? structuredClone(source.states) : defaultStateOverrides(def.root.kind),
  }
  return touch({ ...def, variants: [...def.variants, v] })
}

export function renameVariant(def: ComponentDefinition, variantId: string, name: string): ComponentDefinition {
  const trimmed = name.trim()
  if (!trimmed) return def
  return touch({ ...def, variants: def.variants.map((v) => (v.id === variantId ? { ...v, name: trimmed } : v)) })
}

/** Copy a variant right after the original as "<name> copy" */
export function duplicateVariant(def: ComponentDefinition, variantId: string): ComponentDefinition {
  const index = def.variants.findIndex((v) => v.id === variantId)
  if (index < 0) return def
  const source = def.variants[index]
  const copy: VariantDef = { ...structuredClone(source), id: newId('var'), name: uniqueName(`${source.name} copy`, def.variants.map((x) => x.name)) }
  const variants = [...def.variants]
  variants.splice(index + 1, 0, copy)
  return touch({ ...def, variants })
}

/** Remove a variant; the last one is kept and the default moves to the first remaining variant */
export function removeVariant(def: ComponentDefinition, variantId: string): ComponentDefinition {
  if (def.variants.length <= 1 || !def.variants.some((v) => v.id === variantId)) return def
  const variants = def.variants.filter((v) => v.id !== variantId)
  const defaultVariantId = def.defaultVariantId === variantId ? variants[0].id : def.defaultVariantId
  return touch({ ...def, variants, defaultVariantId })
}

export function setDefaultVariant(def: ComponentDefinition, variantId: string): ComponentDefinition {
  return def.variants.some((v) => v.id === variantId) ? touch({ ...def, defaultVariantId: variantId }) : def
}

/** Merge a style patch into one responsive layer of a variant; `undefined` values delete keys */
export function setVariantStyle(def: ComponentDefinition, variantId: string, layer: Breakpoint, patch: Partial<StyleProps>): ComponentDefinition {
  return touch({ ...def, variants: def.variants.map((v) => (v.id === variantId ? { ...v, style: patchLayer(v.style, layer, patch) } : v)) })
}

/** Merge a style patch into a variant's state override */
export function setVariantState(def: ComponentDefinition, variantId: string, state: Exclude<StateName, 'default'>, patch: Partial<StyleProps>): ComponentDefinition {
  return touch({ ...def, variants: def.variants.map((v) => (v.id === variantId ? { ...v, states: patchStates(v.states, state, patch) } : v)) })
}

function mergeStyle(base: StyleProps | undefined, patch: Partial<StyleProps>): StyleProps {
  const out: Record<string, unknown> = { ...(base ?? {}) }
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === '') delete out[k]
    else out[k] = v
  }
  return out as StyleProps
}

function patchLayer<T extends Partial<ResponsiveStyle>>(style: T | undefined, layer: Breakpoint, patch: Partial<StyleProps>): T & { base: StyleProps } {
  const current = (style ?? {}) as T
  const next = { ...current, base: current.base ?? {}, [layer]: mergeStyle(current[layer], patch) }
  if (layer !== 'base' && Object.keys(next[layer] as StyleProps).length === 0) delete (next as Partial<ResponsiveStyle>)[layer]
  return next
}

function patchStates(states: StateOverrides | undefined, state: Exclude<StateName, 'default'>, patch: Partial<StyleProps>): StateOverrides {
  const next: StateOverrides = { ...(states ?? {}), [state]: mergeStyle(states?.[state], patch) }
  if (Object.keys(next[state] ?? {}).length === 0) delete next[state]
  return next
}

// ------------------------------------------------------------------- sizes

export function addSize(def: ComponentDefinition, name: string, style: StyleProps = {}): ComponentDefinition {
  const size: SizeDef = { id: newId('size'), name: uniqueName(name.trim() || 'size', def.sizes.map((s) => s.name)), style }
  return touch({ ...def, sizes: [...def.sizes, size] })
}

export function renameSize(def: ComponentDefinition, sizeId: string, name: string): ComponentDefinition {
  const trimmed = name.trim()
  if (!trimmed) return def
  return touch({ ...def, sizes: def.sizes.map((s) => (s.id === sizeId ? { ...s, name: trimmed } : s)) })
}

/** Remove a size; the last one is kept and the default moves to the first remaining size */
export function removeSize(def: ComponentDefinition, sizeId: string): ComponentDefinition {
  if (def.sizes.length <= 1 || !def.sizes.some((s) => s.id === sizeId)) return def
  const sizes = def.sizes.filter((s) => s.id !== sizeId)
  return touch({ ...def, sizes, defaultSizeId: def.defaultSizeId === sizeId ? sizes[0].id : def.defaultSizeId })
}

export function setDefaultSize(def: ComponentDefinition, sizeId: string): ComponentDefinition {
  return def.sizes.some((s) => s.id === sizeId) ? touch({ ...def, defaultSizeId: sizeId }) : def
}

export function setSizeStyle(def: ComponentDefinition, sizeId: string, patch: Partial<StyleProps>): ComponentDefinition {
  return touch({ ...def, sizes: def.sizes.map((s) => (s.id === sizeId ? { ...s, style: mergeStyle(s.style, patch) } : s)) })
}

// ------------------------------------------------------------------- nodes

function mapNode(def: ComponentDefinition, nodeId: string, fn: (n: ComponentNode) => ComponentNode): ComponentDefinition {
  const visit = (n: ComponentNode): ComponentNode => {
    if (n.id === nodeId) return fn(n)
    return n.children ? { ...n, children: n.children.map(visit) } : n
  }
  return touch({ ...def, root: visit(def.root) })
}

export function setNodeStyle(def: ComponentDefinition, nodeId: string, layer: Breakpoint, patch: Partial<StyleProps>): ComponentDefinition {
  return mapNode(def, nodeId, (n) => ({ ...n, style: patchLayer(n.style, layer, patch) }))
}

export function setNodeState(def: ComponentDefinition, nodeId: string, state: Exclude<StateName, 'default'>, patch: Partial<StyleProps>): ComponentDefinition {
  return mapNode(def, nodeId, (n) => {
    const states = patchStates(n.states, state, patch)
    const next: ComponentNode = { ...n, states }
    if (Object.keys(states).length === 0) delete next.states
    return next
  })
}

export function setContent(def: ComponentDefinition, nodeId: string, patch: Partial<ContentProps>): ComponentDefinition {
  return mapNode(def, nodeId, (n) => {
    const content: Record<string, unknown> = { ...n.content }
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) delete content[k]
      else content[k] = v
    }
    return { ...n, content: content as ContentProps }
  })
}

export function setA11y(def: ComponentDefinition, nodeId: string, patch: Partial<A11yProps>): ComponentDefinition {
  return mapNode(def, nodeId, (n) => {
    const a11y: Record<string, unknown> = { ...(n.a11y ?? {}) }
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '') delete a11y[k]
      else a11y[k] = v
    }
    const next: ComponentNode = { ...n, a11y: a11y as A11yProps }
    if (Object.keys(a11y).length === 0) delete next.a11y
    return next
  })
}

export function setInteractions(def: ComponentDefinition, nodeId: string, interactions: InteractionDef[]): ComponentDefinition {
  return mapNode(def, nodeId, (n) => {
    const next: ComponentNode = { ...n, interactions: interactions.map((i) => ({ ...i, id: i.id || newId('ix') })) }
    if (!next.interactions?.length) delete next.interactions
    return next
  })
}

export function setProps(def: ComponentDefinition, props: PropDef[]): ComponentDefinition {
  return touch({ ...def, props: [...props] })
}

export function setStates(def: ComponentDefinition, states: StateName[]): ComponentDefinition {
  const unique = Array.from(new Set<StateName>(['default', ...states]))
  return touch({ ...def, states: unique })
}

export function renameComponent(def: ComponentDefinition, name: string, existingSlugs: string[] = []): ComponentDefinition {
  const trimmed = name.trim()
  if (!trimmed) return def
  const others = existingSlugs.filter((s) => s !== def.slug)
  return touch({ ...def, name: trimmed, slug: uniqueSlug(trimmed, others) })
}

/** New definition with fresh ids everywhere, named "<name> copy" and a unique slug */
export function duplicateComponent(def: ComponentDefinition, existingSlugs: string[] = []): ComponentDefinition {
  const variantMap: Record<string, string> = {}
  const sizeMap: Record<string, string> = {}
  const variants = def.variants.map((v) => { const id = newId('var'); variantMap[v.id] = id; return { ...structuredClone(v), id } })
  const sizes = def.sizes.map((s) => { const id = newId('size'); sizeMap[s.id] = id; return { ...structuredClone(s), id } })
  const idMap: Record<string, string> = {}
  const root = cloneNodeWithIds(def.root, idMap)
  const props = def.props.map((p) => {
    const [nodeId, ...rest] = p.bind.split('.')
    return { ...p, bind: idMap[nodeId] ? [idMap[nodeId], ...rest].join('.') : p.bind }
  })
  const name = `${def.name} copy`
  const now = new Date().toISOString()
  return {
    ...structuredClone(def), id: newId('cmp'), name, slug: uniqueSlug(name, existingSlugs), root, variants, sizes, props,
    defaultVariantId: variantMap[def.defaultVariantId] ?? variants[0].id, defaultSizeId: sizeMap[def.defaultSizeId] ?? sizes[0].id,
    favorite: false, createdAt: now, updatedAt: now,
  }
}

// -------------------------------------------------------------------- docs

const KIND_LABEL: Partial<Record<NodeKind, string>> = {
  button: 'button', 'icon-button': 'icon-only button', link: 'link', input: 'text field', textarea: 'multi-line text field', select: 'select', checkbox: 'checkbox', radio: 'radio button', toggle: 'switch',
  text: 'text block', heading: 'heading', icon: 'icon', image: 'image', avatar: 'avatar', badge: 'badge', divider: 'divider', spacer: 'spacer', card: 'card', stack: 'stack layout', grid: 'grid layout', box: 'container',
  tabs: 'tab list', breadcrumb: 'breadcrumb trail', pagination: 'pagination control', menu: 'menu', alert: 'alert', toast: 'toast notification', progress: 'progress indicator', skeleton: 'loading skeleton', table: 'data table', dialog: 'dialog', collapsible: 'collapsible section', dropdown: 'dropdown panel', ref: 'composition',
}

const USAGE_BY_KIND: Partial<Record<NodeKind, string[]>> = {
  button: ['Use one primary button per view; secondary and tertiary variants carry the remaining actions.', 'Label with a verb that names the outcome ("Save changes", not "OK").', 'Show the loading state on the button that started the request and keep its width stable.'],
  'icon-button': ['Only for actions whose icon is universally understood (close, search, more). Everything else needs a visible label.', 'Always provide an accessible label; it is also the tooltip text.'],
  link: ['Use for navigation, never to trigger an action; use a button for actions.', 'Link text should make sense out of context ("View invoice", not "Click here").'],
  input: ['Every field needs a visible label; placeholders disappear on input and are not labels.', 'Put hints above or below the field, and validation messages below it, next to the field they describe.'],
  textarea: ['Size the field to the expected length of the answer.', 'Pair with a visible label and, when there is a limit, a live character count.'],
  select: ['Use for 5 to 15 options; fewer fit radio buttons, more need a searchable combobox.', 'Always label the field; the default option should be a real value, not "Select…", unless the field is optional.'],
  checkbox: ['Use for independent on/off choices that take effect on submit.', 'A checkbox label states the positive case ("Send weekly digest").'],
  radio: ['Use for one choice among 2 to 5 mutually exclusive options, all visible.', 'Pre-select the safest option when there is one.'],
  toggle: ['Use for settings that take effect immediately; otherwise use a checkbox.', 'The label names the setting, not the current state.'],
  card: ['Group related content and the actions that belong to it; one primary action per card.', 'Keep cards in a collection consistent in structure so users can scan them.'],
  tabs: ['Use to switch between views of the same object; not for sequential steps or navigation between pages.', 'Keep labels short and keep the first tab the most common view.'],
  breadcrumb: ['Show the location in the hierarchy, not the browsing history.', 'The last item is the current page and is not a link.'],
  pagination: ['Use when the user needs to jump to a specific page; prefer "Load more" for feeds.', 'Keep the current page clearly marked.'],
  menu: ['Group related actions; separate destructive actions and put them last.', 'Menus open on click, not hover.'],
  alert: ['Reserve for information the user needs now; use a toast for confirmations.', 'Say what happened and what the user can do about it.'],
  toast: ['Confirm an action briefly, then dismiss; never put the only path to an action in a toast.', 'Keep it to one line and no more than one action.'],
  progress: ['Show determinate progress when the total is known; use an indeterminate indicator otherwise.'],
  table: ['Right-align numbers, left-align text, keep one unit per column.', 'Give every column a header and make row actions discoverable without hover.'],
  dialog: ['Use for decisions that block the task; everything else belongs inline.', 'Title names the decision, the primary action confirms it, and focus returns to the trigger on close.'],
  badge: ['Communicate status or count; a badge is never the only way to convey meaning (pair colour with text).'],
  avatar: ['Fall back to initials when there is no image, and always carry the person\'s name as the accessible label.'],
}

function defaultDescription(def: ComponentDefinition): string {
  const kind = KIND_LABEL[def.root.kind] ?? def.root.kind
  const category = GEN_CATEGORIES.find((c) => c.id === def.category)?.name.toLowerCase() ?? def.category
  const childKinds = Array.from(new Set(flatten(def.root).slice(1).map((n) => KIND_LABEL[n.kind] ?? n.kind)))
  const composed = childKinds.length ? ` composed of ${listJoin(childKinds)}` : ''
  return `${def.name} is a ${kind}${composed} in the ${category} category.`
}

const listJoin = (items: string[]): string => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`)

/** Documentation text derived from the definition; the caller keeps user edits by checking `docs.edited` */
export function generateDocs(def: ComponentDefinition, ds?: DesignSystem): ComponentDocs {
  const kind = def.root.kind
  const nodes = flatten(def.root)
  const description = [def.description || defaultDescription(def), `It ships ${def.variants.length} variant${def.variants.length === 1 ? '' : 's'} (${def.variants.map((v) => v.name).join(', ')}), ${def.sizes.length} size${def.sizes.length === 1 ? '' : 's'} (${def.sizes.map((s) => s.name).join(', ')}) and supports the ${listJoin(def.states)} state${def.states.length === 1 ? '' : 's'}.`].join(' ')

  const usageLines = [...(USAGE_BY_KIND[kind] ?? [])]
  for (const n of nodes.slice(1)) for (const line of USAGE_BY_KIND[n.kind] ?? []) if (!usageLines.includes(line)) usageLines.push(line)
  if (usageLines.length === 0) usageLines.push(`Use ${def.name} wherever the surrounding layout expects a ${KIND_LABEL[kind] ?? kind}; keep its content and spacing consistent with neighbouring components.`)
  if (def.variants.length > 1) usageLines.push(`Pick the variant by emphasis: "${def.variants.find((v) => v.id === def.defaultVariantId)?.name ?? def.variants[0].name}" is the default; the others exist for a reason, so use each one consistently.`)
  if (def.props.length) usageLines.push(`Configurable props: ${def.props.map((p) => `\`${p.name}\` (${p.type})`).join(', ')}.`)

  const a11y: string[] = []
  const iconOnly = nodes.filter((n) => (n.kind === 'icon-button' || (n.kind === 'button' && n.content.iconPlacement === 'only')))
  for (const n of iconOnly) a11y.push(n.a11y?.label ? `The icon-only button "${n.name ?? n.kind}" exposes the accessible name "${n.a11y.label}".` : `The icon-only button "${n.name ?? n.kind}" needs an accessible label (a11y.label); without it screen readers announce nothing useful.`)
  for (const n of nodes.filter((x) => x.kind === 'image')) a11y.push(n.content.alt || n.a11y?.label ? `Image "${n.name ?? 'image'}" has alternative text.` : `Image "${n.name ?? 'image'}" needs alternative text, or an empty alt when it is decorative.`)
  for (const n of nodes.filter((x) => ['input', 'textarea', 'select'].includes(x.kind))) a11y.push(n.content.label || n.a11y?.label ? `The ${KIND_LABEL[n.kind]} is labelled "${n.content.label ?? n.a11y?.label}" through a real <label> element.` : `The ${KIND_LABEL[n.kind]} has no label; add one so it is announced and clickable.`)
  if (isInteractiveKind(kind)) {
    const hasFocus = def.variants.every((v) => v.states.focus) || Boolean(def.root.states?.focus)
    a11y.push(hasFocus ? 'Keyboard focus is shown with a visible ring on every variant (:focus-visible).' : 'Some variants have no focus state; keyboard users will not see where they are.')
    a11y.push('Disabled controls are exempt from contrast requirements but must stay legible; they are removed from the tab order and announced as unavailable.')
    if (def.states.includes('loading')) a11y.push('While loading the control sets aria-busy="true" and keeps its label so the request stays announced.')
  }
  if (kind === 'tabs') a11y.push('Tabs use role="tablist"/"tab" with aria-selected; arrow keys move between tabs and only the active tab is in the tab order.')
  if (kind === 'dialog') a11y.push('The dialog uses the native <dialog> element so focus is trapped and Escape closes it.')
  if (nodes.some((n) => n.kind === 'badge' || n.kind === 'progress')) a11y.push('Status is never conveyed by colour alone; the text or aria value carries the meaning.')
  if (a11y.length === 0) a11y.push('Static content: make sure text contrast meets WCAG 2.2 AA (4.5:1 for body text) in both themes.')

  const refs = tokenRefsIn(def)
  const tokenNote = refs.length ? `Token dependencies (${refs.length}): ${refs.map((r) => `\`{${r}}\``).join(', ')}.` : 'This component uses no design tokens yet; prefer tokens over literals so it follows theme changes.'
  const themeNote = ds ? ` Values resolve against the "${ds.name}" system${ds.themes.length > 1 ? ` in ${ds.themes.length} themes` : ''}.` : ''
  const examples = [`<${pascalName(def.slug)} />`, ...def.variants.slice(0, 3).map((v) => `<${pascalName(def.slug)} variant="${slugify(v.name)}" />`), ...(def.states.includes('loading') ? [`<${pascalName(def.slug)} loading />`] : []), ...(def.states.includes('disabled') ? [`<${pascalName(def.slug)} disabled />`] : [])]

  return {
    description,
    usage: usageLines.map((l) => `- ${l}`).join('\n'),
    accessibility: a11y.map((l) => `- ${l}`).join('\n'),
    examples: `${examples.join('\n')}\n\n${tokenNote}${themeNote}`,
    edited: false,
  }
}

/** Regenerate docs unless the user edited them */
export function refreshDocs(def: ComponentDefinition, ds?: DesignSystem): ComponentDefinition {
  return def.docs.edited ? def : { ...def, docs: generateDocs(def, ds) }
}
