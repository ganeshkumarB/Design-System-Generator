/**
 * Pure tree operations over a component's node tree, node defaults per kind,
 * and `ref` expansion so renderers and code generation only ever see plain trees.
 * Every function returns new objects; inputs are never mutated.
 */
import { newId } from '../../utils/id'
import type { ComponentDefinition, ComponentNode, ContentProps, NodeKind, ResponsiveStyle, StateOverrides, StyleProps } from '../types/component.types'

/** Focus ring used by every interactive default; a literal with embedded token refs because `shadow` is one value */
export const FOCUS_RING = '0 0 0 2px {color.focus.ring-offset}, 0 0 0 4px {color.focus.ring}'
export const DISABLED_STYLE: StyleProps = { background: '{color.disabled.bg}', color: '{color.disabled.text}', borderColor: '{color.disabled.border}', cursor: 'not-allowed', shadow: 'none' }
export const LOADING_STYLE: StyleProps = { cursor: 'default', opacity: '{opacity.disabled}' }

/** Kinds that take focus and therefore need focus and disabled states */
export const INTERACTIVE_KINDS: NodeKind[] = ['button', 'icon-button', 'link', 'input', 'textarea', 'select', 'checkbox', 'radio', 'toggle', 'tabs', 'menu', 'pagination']
export const isInteractiveKind = (kind: NodeKind) => INTERACTIVE_KINDS.includes(kind)
/** Kinds whose `iconSize` sizes the icon inside them, not the element's own box */
export const ICON_HOST_KINDS: NodeKind[] = ['button', 'link', 'badge', 'input', 'alert', 'toast']
/** Kinds that can hold children */
export const CONTAINER_KINDS: NodeKind[] = ['card', 'stack', 'grid', 'box', 'dialog', 'collapsible', 'dropdown', 'alert', 'toast']
export const isContainerKind = (kind: NodeKind) => CONTAINER_KINDS.includes(kind)

const CONTROL_BASE: StyleProps = {
  display: 'inline-flex', align: 'center', justify: 'center', gap: '{button.gap}', minHeight: '{sizing.control-md}', padding: '0 {button.padding-x}',
  borderWidth: '{border.default}', borderStyle: 'solid', radius: '{button.radius}', typography: 'body', fontWeight: '{text.label.weight}', cursor: 'pointer',
}
const FIELD_BASE: StyleProps = {
  display: 'flex', align: 'center', width: '100%', minHeight: '{input.height-md}', padding: '0 {spacing.3}', background: '{color.surface.default}', color: '{color.text.primary}',
  borderWidth: '{border.default}', borderColor: '{color.border.default}', borderStyle: 'solid', radius: '{input.radius}', typography: 'body',
}
const FIELD_STATES: StateOverrides = { hover: { borderColor: '{color.border.strong}' }, focus: { borderColor: '{color.interactive.primary}', shadow: FOCUS_RING }, disabled: DISABLED_STYLE }
const BUTTON_STATES: StateOverrides = { hover: { background: '{color.interactive.primary-hover}' }, active: { background: '{color.interactive.primary-active}' }, focus: { shadow: FOCUS_RING }, disabled: DISABLED_STYLE, loading: LOADING_STYLE }

interface KindDefaults { content: ContentProps; style: StyleProps; states?: StateOverrides; name: string; children?: () => ComponentNode[] }

/** Author-facing defaults per node kind; every visual value is a token */
const KIND_DEFAULTS: Record<NodeKind, () => KindDefaults> = {
  button: () => ({ name: 'Button', content: { label: 'Button', iconPlacement: 'none' }, style: { ...CONTROL_BASE, background: '{color.interactive.primary}', color: '{color.text.on-primary}', borderColor: '{color.interactive.primary}' }, states: BUTTON_STATES }),
  'icon-button': () => ({ name: 'Icon button', content: { icon: 'plus', iconPlacement: 'only' }, style: { ...CONTROL_BASE, padding: '0', width: '{sizing.control-md}', height: '{sizing.control-md}', background: '{color.interactive.neutral}', color: '{color.text.primary}', borderColor: '{color.border.default}', iconSize: '{sizing.icon-md}' }, states: { hover: { background: '{color.interactive.neutral-hover}' }, focus: { shadow: FOCUS_RING }, disabled: DISABLED_STYLE } }),
  link: () => ({ name: 'Link', content: { label: 'Learn more', href: '#', iconPlacement: 'none' }, style: { display: 'inline-flex', align: 'center', gap: '{spacing.1}', color: '{color.text.link}', typography: 'body', cursor: 'pointer' }, states: { hover: { color: '{color.interactive.primary-hover}' }, focus: { shadow: FOCUS_RING, radius: '{radius.sm}' } } }),
  input: () => ({ name: 'Input', content: { label: 'Label', placeholder: 'Placeholder' }, style: FIELD_BASE, states: FIELD_STATES }),
  textarea: () => ({ name: 'Textarea', content: { label: 'Message', placeholder: 'Write something' }, style: { ...FIELD_BASE, minHeight: 'calc({input.height-md} * 2.5)', padding: '{spacing.2} {spacing.3}', align: 'start' }, states: FIELD_STATES }),
  select: () => ({ name: 'Select', content: { label: 'Choose', items: ['Option A', 'Option B', 'Option C'], icon: 'chevron-down', iconPlacement: 'right' }, style: FIELD_BASE, states: FIELD_STATES }),
  checkbox: () => ({ name: 'Checkbox', content: { label: 'Checkbox', value: false }, style: { display: 'inline-flex', align: 'center', gap: '{spacing.2}', color: '{color.text.primary}', typography: 'body', cursor: 'pointer' }, states: { focus: { shadow: FOCUS_RING, radius: '{radius.sm}' }, disabled: { color: '{color.disabled.text}', cursor: 'not-allowed' } } }),
  radio: () => ({ name: 'Radio', content: { label: 'Option', value: false }, style: { display: 'inline-flex', align: 'center', gap: '{spacing.2}', color: '{color.text.primary}', typography: 'body', cursor: 'pointer' }, states: { focus: { shadow: FOCUS_RING, radius: '{radius.sm}' }, disabled: { color: '{color.disabled.text}', cursor: 'not-allowed' } } }),
  toggle: () => ({ name: 'Toggle', content: { label: 'Enabled', value: false }, style: { display: 'inline-flex', align: 'center', gap: '{spacing.3}', color: '{color.text.primary}', typography: 'body', cursor: 'pointer' }, states: { focus: { shadow: FOCUS_RING, radius: '{radius.full}' }, disabled: { color: '{color.disabled.text}', cursor: 'not-allowed' } } }),
  text: () => ({ name: 'Text', content: { label: 'Text' }, style: { color: '{color.text.secondary}', typography: 'body' } }),
  heading: () => ({ name: 'Heading', content: { title: 'Heading', level: 3 }, style: { color: '{color.text.primary}', typography: 'h3', margin: '0' } }),
  icon: () => ({ name: 'Icon', content: { icon: 'star' }, style: { display: 'inline-flex', iconSize: '{sizing.icon-md}', color: 'currentColor', flex: '0 0 auto' } }),
  image: () => ({ name: 'Image', content: { src: '', alt: 'Image description' }, style: { display: 'block', width: '100%', background: '{color.background.muted}', radius: '{radius.md}' } }),
  avatar: () => ({ name: 'Avatar', content: { initials: 'AB', alt: 'Avatar' }, style: { display: 'inline-flex', align: 'center', justify: 'center', width: '{sizing.touch-target}', height: '{sizing.touch-target}', radius: '{radius.full}', background: '{color.interactive.primary-subtle}', color: '{color.text.link}', typography: 'label', flex: '0 0 auto' } }),
  badge: () => ({ name: 'Badge', content: { label: 'Badge', tone: 'neutral' }, style: { display: 'inline-flex', align: 'center', gap: '{spacing.1}', padding: '0 {spacing.2}', minHeight: 'calc({sizing.control-sm} - 12px)', radius: '{badge.radius}', background: '{color.background.muted}', color: '{color.text.secondary}', typography: 'caption', fontWeight: '{text.label.weight}' } }),
  divider: () => ({ name: 'Divider', content: {}, style: { display: 'block', width: '100%', height: '{border.hairline}', background: '{color.border.subtle}', margin: '0' } }),
  spacer: () => ({ name: 'Spacer', content: {}, style: { display: 'block', flex: '1 1 auto', minHeight: '{spacing.4}' } }),
  card: () => ({ name: 'Card', content: {}, style: { display: 'flex', direction: 'column', gap: '{spacing.4}', padding: '{card.padding}', background: '{color.surface.default}', color: '{color.text.primary}', borderWidth: '{border.default}', borderColor: '{color.border.default}', borderStyle: 'solid', radius: '{card.radius}', shadow: '{card.shadow}' } }),
  stack: () => ({ name: 'Stack', content: {}, style: { display: 'flex', direction: 'column', gap: '{spacing.3}', align: 'stretch' } }),
  grid: () => ({ name: 'Grid', content: {}, style: { display: 'grid', gridColumns: 2, gap: '{spacing.4}' } }),
  box: () => ({ name: 'Box', content: {}, style: { display: 'block' } }),
  tabs: () => ({ name: 'Tabs', content: { items: ['Overview', 'Activity', 'Settings'], number: 0 }, style: { display: 'flex', gap: '{spacing.1}', borderWidth: '0 0 {border.default} 0', borderColor: '{color.border.default}', borderStyle: 'solid', color: '{color.text.secondary}', typography: 'label' }, states: { focus: { shadow: FOCUS_RING }, disabled: { color: '{color.disabled.text}' } } }),
  breadcrumb: () => ({ name: 'Breadcrumb', content: { items: ['Home', 'Projects', 'Current page'] }, style: { display: 'flex', align: 'center', gap: '{spacing.2}', color: '{color.text.secondary}', typography: 'body-sm' } }),
  pagination: () => ({ name: 'Pagination', content: { items: ['1', '2', '3', '4', '5'], number: 1 }, style: { display: 'inline-flex', align: 'center', gap: '{spacing.1}', color: '{color.text.primary}', typography: 'body-sm' }, states: { focus: { shadow: FOCUS_RING }, disabled: { color: '{color.disabled.text}' } } }),
  menu: () => ({ name: 'Menu', content: { items: ['Edit', 'Duplicate', 'Delete'] }, style: { display: 'flex', direction: 'column', gap: '{spacing.1}', padding: '{spacing.1}', minHeight: '{sizing.control-md}', background: '{color.surface.raised}', color: '{color.text.primary}', borderWidth: '{border.default}', borderColor: '{color.border.default}', borderStyle: 'solid', radius: '{menu.radius}', shadow: '{menu.shadow}', typography: 'body' }, states: { focus: { shadow: FOCUS_RING }, disabled: { color: '{color.disabled.text}' } } }),
  alert: () => ({ name: 'Alert', content: { title: 'Heads up', description: 'Something needs your attention.', tone: 'info', icon: 'info', iconPlacement: 'left' }, style: { display: 'flex', align: 'start', gap: '{spacing.3}', padding: '{spacing.3} {spacing.4}', background: '{color.feedback.info-bg}', color: '{color.text.primary}', borderWidth: '{border.default}', borderColor: '{color.feedback.info-border}', borderStyle: 'solid', radius: '{radius.md}', typography: 'body-sm' } }),
  toast: () => ({ name: 'Toast', content: { title: 'Saved', description: 'Your changes are live.', tone: 'success', icon: 'circle-check', iconPlacement: 'left' }, style: { display: 'flex', align: 'start', gap: '{spacing.3}', padding: '{spacing.3} {spacing.4}', maxWidth: '{container.sm}', background: '{color.background.inverse}', color: '{color.text.inverse}', radius: '{radius.md}', shadow: '{shadow.lg}', typography: 'body-sm' } }),
  progress: () => ({ name: 'Progress', content: { label: 'Progress', number: 60, tone: 'primary' }, style: { display: 'block', width: '100%', height: '{spacing.2}', background: '{color.background.muted}', radius: '{radius.full}', color: '{color.interactive.primary}' } }),
  skeleton: () => ({ name: 'Skeleton', content: {}, style: { display: 'block', width: '100%', height: '{spacing.4}', background: '{color.background.muted}', radius: '{radius.sm}', opacity: '{opacity.skeleton}' } }),
  table: () => ({ name: 'Table', content: { items: ['Name', 'Status', 'Updated'], rows: [['Alpha', 'Active', 'Today'], ['Beta', 'Paused', 'Yesterday']] }, style: { display: 'block', width: '100%', color: '{color.text.primary}', borderWidth: '{border.default}', borderColor: '{color.border.default}', borderStyle: 'solid', radius: '{table.radius}', typography: 'body-sm' } }),
  dialog: () => ({ name: 'Dialog', content: { title: 'Dialog title' }, style: { display: 'flex', direction: 'column', gap: '{spacing.4}', padding: '{spacing.6}', maxWidth: '{container.sm}', background: '{color.surface.overlay}', color: '{color.text.primary}', borderWidth: '0', radius: '{dialog.radius}', shadow: '{dialog.shadow}' } }),
  collapsible: () => ({ name: 'Collapsible', content: { label: 'Show details' }, style: { display: 'block', color: '{color.text.primary}', typography: 'body' } }),
  dropdown: () => ({ name: 'Dropdown panel', content: {}, style: { display: 'flex', direction: 'column', gap: '{spacing.1}', padding: '{spacing.1}', background: '{color.surface.raised}', borderWidth: '{border.default}', borderColor: '{color.border.default}', borderStyle: 'solid', radius: '{menu.radius}', shadow: '{menu.shadow}' } }),
  ref: () => ({ name: 'Component', content: {}, style: {} }),
}

export interface NodeOverrides extends Partial<Omit<ComponentNode, 'id' | 'kind' | 'content' | 'style'>> {
  id?: string
  content?: Partial<ContentProps>
  /** Base-layer style patch (merged over the kind default) or a full responsive style */
  style?: StyleProps | Partial<ResponsiveStyle>
}

const isResponsive = (s: StyleProps | Partial<ResponsiveStyle>): s is Partial<ResponsiveStyle> => 'base' in s || 'md' in s || 'lg' in s

/** A node of `kind` with sensible token-based defaults; `overrides.style` patches the base layer */
export function createNode(kind: NodeKind, overrides: NodeOverrides = {}): ComponentNode {
  const d = KIND_DEFAULTS[kind]()
  const { style: styleOverride, content, states, children, ...rest } = overrides
  const style: Partial<ResponsiveStyle> = styleOverride && isResponsive(styleOverride)
    ? { ...styleOverride, base: { ...d.style, ...(styleOverride.base ?? {}) } }
    : { base: { ...d.style, ...((styleOverride as StyleProps | undefined) ?? {}) } }
  const node: ComponentNode = { id: overrides.id ?? newId('node'), kind, name: d.name, content: { ...d.content, ...(content ?? {}) }, style, ...rest }
  const mergedStates = { ...(d.states ?? {}), ...(states ?? {}) }
  if (Object.keys(mergedStates).length) node.states = mergedStates
  if (children) node.children = children
  else if (isContainerKind(kind) && kind !== 'alert' && kind !== 'toast' && kind !== 'collapsible') node.children = []
  return node
}

/** A node that renders a saved component */
export function makeRefNode(componentId: string, variantId?: string, sizeId?: string, overrides: NodeOverrides = {}): ComponentNode {
  const node = createNode('ref', overrides)
  node.refId = componentId
  if (variantId) node.refVariantId = variantId
  if (sizeId) node.refSizeId = sizeId
  return node
}

/** Depth-first node by id */
export function findNode(root: ComponentNode, id: string): ComponentNode | null {
  if (root.id === id) return root
  for (const c of root.children ?? []) { const f = findNode(c, id); if (f) return f }
  return null
}

/** Parent of a node, or null for the root and unknown ids */
export function parentOf(root: ComponentNode, id: string): ComponentNode | null {
  for (const c of root.children ?? []) {
    if (c.id === id) return root
    const p = parentOf(c, id)
    if (p) return p
  }
  return null
}

/** Every node in depth-first order, root first */
export function flatten(root: ComponentNode): ComponentNode[] {
  const out: ComponentNode[] = [root]
  for (const c of root.children ?? []) out.push(...flatten(c))
  return out
}

/** Deep copy with structural sharing broken everywhere */
export const cloneNode = (node: ComponentNode): ComponentNode => structuredClone(node)

/** Deep copy with fresh ids on every node; returns the mapping of old → new ids */
export function cloneNodeWithIds(node: ComponentNode, idMap: Record<string, string> = {}): ComponentNode {
  const clone = structuredClone(node)
  const relabel = (n: ComponentNode) => {
    const next = newId('node')
    idMap[n.id] = next
    n.id = next
    for (const c of n.children ?? []) relabel(c)
  }
  relabel(clone)
  const retarget = (n: ComponentNode) => {
    if (n.interactions) for (const i of n.interactions) if (i.target && idMap[i.target]) i.target = idMap[i.target]
    for (const c of n.children ?? []) retarget(c)
  }
  retarget(clone)
  return clone
}

function mapTree(root: ComponentNode, fn: (node: ComponentNode) => ComponentNode): ComponentNode {
  const mapped = fn(root)
  if (!mapped.children) return mapped
  return { ...mapped, children: mapped.children.map((c) => mapTree(c, fn)) }
}

const withRoot = (def: ComponentDefinition, root: ComponentNode): ComponentDefinition => ({ ...def, root })

/** Insert `node` under `parentId` at `index` (end by default). Unknown parent or non-container → unchanged */
export function addChild(def: ComponentDefinition, parentId: string, node: ComponentNode, index?: number): ComponentDefinition {
  const parent = findNode(def.root, parentId)
  if (!parent || (!isContainerKind(parent.kind) && parent.id !== def.root.id)) return def
  return withRoot(def, mapTree(def.root, (n) => {
    if (n.id !== parentId) return n
    const children = [...(n.children ?? [])]
    const at = index === undefined ? children.length : Math.max(0, Math.min(index, children.length))
    children.splice(at, 0, node)
    return { ...n, children }
  }))
}

/** Remove a node; the root can never be removed */
export function removeNode(def: ComponentDefinition, id: string): ComponentDefinition {
  if (id === def.root.id) return def
  return withRoot(def, mapTree(def.root, (n) => (n.children?.some((c) => c.id === id) ? { ...n, children: n.children.filter((c) => c.id !== id) } : n)))
}

/** Replace a node's fields; `children` in the patch replaces the whole list */
export function updateNode(def: ComponentDefinition, id: string, patch: Partial<Omit<ComponentNode, 'id'>>): ComponentDefinition {
  return withRoot(def, mapTree(def.root, (n) => (n.id === id ? { ...n, ...patch, id: n.id } : n)))
}

/** Move a node under another parent at `index`; refuses the root, unknown ids and moving a node into its own subtree */
export function moveNode(def: ComponentDefinition, id: string, newParentId: string, index: number): ComponentDefinition {
  if (id === def.root.id) return def
  const node = findNode(def.root, id)
  const target = findNode(def.root, newParentId)
  if (!node || !target || findNode(node, newParentId)) return def
  const oldParent = parentOf(def.root, id)
  let adjusted = index
  if (oldParent && oldParent.id === newParentId) {
    const oldIndex = oldParent.children!.findIndex((c) => c.id === id)
    if (oldIndex < index) adjusted = index - 1
  }
  const removed = removeNode(def, id)
  return addChild(removed, newParentId, node, adjusted)
}

/** Reorder a child inside one parent */
export function reorderChild(def: ComponentDefinition, parentId: string, from: number, to: number): ComponentDefinition {
  const parent = findNode(def.root, parentId)
  if (!parent?.children || from < 0 || from >= parent.children.length || from === to) return def
  return withRoot(def, mapTree(def.root, (n) => {
    if (n.id !== parentId || !n.children) return n
    const children = [...n.children]
    const [moved] = children.splice(from, 1)
    children.splice(Math.max(0, Math.min(to, children.length)), 0, moved)
    return { ...n, children }
  }))
}

/** Copy a node (fresh ids) right after the original; the root duplicates its first level into itself */
export function duplicateNode(def: ComponentDefinition, id: string): ComponentDefinition {
  const node = findNode(def.root, id)
  if (!node) return def
  const copy = cloneNodeWithIds(node)
  if (copy.name) copy.name = `${copy.name} copy`
  const parent = parentOf(def.root, id)
  if (!parent) return addChild(def, def.root.id, copy)
  const index = parent.children!.findIndex((c) => c.id === id) + 1
  return addChild(def, parent.id, copy, index)
}

/** Placeholder shown where a composition would recurse forever */
export const CIRCULAR_LABEL = 'Circular reference'
export const MAX_REF_DEPTH = 4

function expand(node: ComponentNode, library: Record<string, ComponentDefinition>, depth: number, stack: string[]): ComponentNode {
  if (node.kind !== 'ref') {
    return node.children ? { ...node, children: node.children.map((c) => expand(c, library, depth, stack)) } : node
  }
  const refId = node.refId ?? ''
  const target = library[refId]
  if (!target) return node
  if (depth >= MAX_REF_DEPTH || stack.includes(refId)) {
    return { id: node.id, kind: 'text', name: CIRCULAR_LABEL, content: { label: CIRCULAR_LABEL }, style: { base: { color: '{color.text.error}', typography: 'caption' } }, refId }
  }
  const variant = target.variants.find((v) => v.id === node.refVariantId) ?? target.variants.find((v) => v.id === target.defaultVariantId) ?? target.variants[0]
  const size = target.sizes.find((s) => s.id === node.refSizeId) ?? target.sizes.find((s) => s.id === target.defaultSizeId)
  const root = structuredClone(target.root)
  const prefix = (n: ComponentNode) => { n.id = `${node.id}:${n.id}`; for (const c of n.children ?? []) prefix(c) }
  prefix(root)
  const style: Partial<ResponsiveStyle> = {
    base: { ...(root.style?.base ?? {}), ...(variant?.style.base ?? {}), ...(size?.style ?? {}), ...(node.style?.base ?? {}) },
  }
  const md = { ...(root.style?.md ?? {}), ...(variant?.style.md ?? {}), ...(node.style?.md ?? {}) }
  const lg = { ...(root.style?.lg ?? {}), ...(variant?.style.lg ?? {}), ...(node.style?.lg ?? {}) }
  if (Object.keys(md).length) style.md = md
  if (Object.keys(lg).length) style.lg = lg
  const states: StateOverrides = { ...(root.states ?? {}) }
  for (const [k, v] of Object.entries(variant?.states ?? {}) as Array<[keyof StateOverrides, StyleProps]>) states[k] = { ...(states[k] ?? {}), ...v }
  for (const [k, v] of Object.entries(node.states ?? {}) as Array<[keyof StateOverrides, StyleProps]>) states[k] = { ...(states[k] ?? {}), ...v }
  const expanded: ComponentNode = {
    ...root, id: node.id, name: node.name ?? target.name, style, refId, refVariantId: variant?.id, refSizeId: size?.id,
    a11y: { ...(root.a11y ?? {}), ...(node.a11y ?? {}) }, hidden: node.hidden ?? root.hidden,
  }
  if (Object.keys(states).length) expanded.states = states
  if (node.interactions?.length) expanded.interactions = [...(root.interactions ?? []), ...node.interactions]
  if (!Object.keys(expanded.a11y!).length) delete expanded.a11y
  const nextStack = [...stack, refId]
  return expanded.children ? { ...expanded, children: expanded.children.map((c) => expand(c, library, depth + 1, nextStack)) } : expanded
}

/**
 * Replace every `ref` node with a clone of the referenced component's root, with the requested (or default)
 * variant and size folded into node-level style. Cycles and nesting deeper than `MAX_REF_DEPTH` become a
 * `text` node reading "Circular reference" (the validator reports them). Unknown refs are left untouched.
 */
export function resolveRefs(def: ComponentDefinition, library: Record<string, ComponentDefinition>, depth = 0): ComponentDefinition {
  return withRoot(def, expand(def.root, library, depth, [def.id]))
}

/** Component ids a definition references directly (not through nested compositions) */
export function directRefIds(def: ComponentDefinition): string[] {
  return flatten(def.root).filter((n) => n.kind === 'ref' && n.refId).map((n) => n.refId!)
}

/** True when following refs from `def` through the library returns to `def` */
export function hasRefCycle(def: ComponentDefinition, library: Record<string, ComponentDefinition>): boolean {
  const visit = (id: string, seen: Set<string>): boolean => {
    if (seen.has(id)) return id === def.id
    const target = id === def.id ? def : library[id]
    if (!target) return false
    seen.add(id)
    return directRefIds(target).some((next) => next === def.id || visit(next, new Set(seen)))
  }
  return visit(def.id, new Set())
}
