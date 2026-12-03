/**
 * Turns a component definition into source: a typed React component, a standalone
 * stylesheet that only references token variables, static HTML, Markdown docs and
 * the serialized definition. Output depends only on its inputs (no dates, no ids).
 *
 * Interactions compile to local `useState`/`useRef` handlers for the predefined
 * interaction types; user code is never embedded.
 */
import type { DesignSystem } from '../../types/designSystem'
import { slugify } from '../../utils/id'
import type { ComponentDefinition, ComponentNode, GeneratedCode, GeneratedFile, IconName, InteractionTrigger, NodeKind, PropDef, StateOverrides, StyleProps } from '../types/component.types'
import { FOCUS_RING, ICON_HOST_KINDS, flatten, isInteractiveKind, resolveRefs } from './componentComposer'
import { pascalName } from './componentFactory'
import { exportConfig } from '../../engine/exportConfig'

/** File name (without extension) for a component's React source, following the export settings */
export const componentFileBase = (slug: string) => (exportConfig().componentFileCase === 'kebab' ? slug : pascalName(slug))
import { breakpointsFor, effectiveStyle, usedLayers } from './responsiveEngine'
import { serializeComponent } from '../utils/componentSerializer'
import { boxSide, isGradient, styleToCssDeclarations, tokenToCssVar } from '../utils/tokenResolver'

// ----------------------------------------------------------------- element model

/** `jsx` is an expression without braces; `html` is the static fallback (null omits the attribute) */
type AttrValue = string | true | { jsx: string; html?: string | true | null }
type Child = El | { text: string } | { jsx: string; html: string } | { comment: string }
interface El { tag: string; jsxTag?: string; attrs: Record<string, AttrValue>; children: Child[]; selfClosing?: boolean }

const VOID_TAGS = new Set(['img', 'input', 'hr', 'br'])
const JSX_ATTR: Record<string, string> = { class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', autocomplete: 'autoComplete' }
/** Attributes React types as numbers; static values become `{n}` instead of `"n"` */
const NUMERIC_ATTRS = new Set(['tabindex', 'rows', 'cols', 'colspan', 'rowspan'])

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeJsxText = (s: string) => escapeText(s).replace(/\{/g, '&#123;').replace(/\}/g, '&#125;')
const jsStr = (s: string) => JSON.stringify(s)

function el(tag: string, attrs: Record<string, AttrValue | undefined | null | false> = {}, children: Child[] = [], jsxTag?: string): El {
  const clean: Record<string, AttrValue> = {}
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null && v !== false && v !== '') clean[k] = v
  const node: El = { tag, attrs: clean, children }
  if (jsxTag) node.jsxTag = jsxTag
  if (VOID_TAGS.has(tag) || (jsxTag && children.length === 0)) node.selfClosing = true
  return node
}
const text = (s: string): Child => ({ text: s })

function toJsx(node: El, indent: string): string {
  const tag = node.jsxTag ?? node.tag
  const attrs = Object.entries(node.attrs).map(([k, v]) => {
    const name = JSX_ATTR[k] ?? k
    if (v === true) return name
    if (typeof v === 'string') return NUMERIC_ATTRS.has(k) && /^-?\d+$/.test(v) ? `${name}={${v}}` : `${name}=${jsStr(v)}`
    return `${name}={${v.jsx}}`
  })
  const open = `<${tag}${attrs.length ? ' ' + attrs.join(' ') : ''}`
  if (node.selfClosing || node.children.length === 0) return `${indent}${open} />`
  const inner = node.children.map((c) => childJsx(c, indent + '  '))
  const inline = node.children.length === 1 && !('tag' in node.children[0]) && inner[0].trim().length < 60
  if (inline) return `${indent}${open}>${inner[0].trim()}</${tag}>`
  return `${indent}${open}>\n${inner.join('\n')}\n${indent}</${tag}>`
}
function childJsx(c: Child, indent: string): string {
  if ('tag' in c) return toJsx(c, indent)
  if ('text' in c) return `${indent}${escapeJsxText(c.text)}`
  if ('jsx' in c) return `${indent}{${c.jsx}}`
  return `${indent}{/* ${c.comment} */}`
}

function toHtml(node: El, indent: string): string {
  const attrs = Object.entries(node.attrs).flatMap(([k, v]) => {
    const value = typeof v === 'object' ? v.html : v
    if (value === null || value === undefined) return []
    return [value === true ? k : `${k}="${escapeAttr(value)}"`]
  })
  const open = `<${node.tag}${attrs.length ? ' ' + attrs.join(' ') : ''}>`
  if (VOID_TAGS.has(node.tag)) return `${indent}${open}`
  if (node.children.length === 0) return `${indent}${open}</${node.tag}>`
  const inner = node.children.map((c) => childHtml(c, indent + '  '))
  const inline = node.children.length === 1 && !('tag' in node.children[0])
  if (inline) return `${indent}${open}${inner[0].trim()}</${node.tag}>`
  return `${indent}${open}\n${inner.join('\n')}\n${indent}</${node.tag}>`
}
function childHtml(c: Child, indent: string): string {
  if ('tag' in c) return toHtml(c, indent)
  if ('text' in c) return `${indent}${escapeText(c.text)}`
  if ('jsx' in c) return `${indent}${escapeText(c.html)}`
  return `${indent}<!-- ${c.comment} -->`
}

// ------------------------------------------------------------------- icons

const ICON_COMPONENT: Partial<Record<IconName, string>> = { edit: 'SquarePen', 'alert-triangle': 'TriangleAlert', 'more-horizontal': 'Ellipsis' }
/** lucide-react component name for an icon id */
export function iconComponentName(icon: IconName): string {
  return ICON_COMPONENT[icon] ?? icon.split('-').map((p) => p[0].toUpperCase() + p.slice(1)).join('')
}

// ------------------------------------------------------------- generation state

interface StateVar { name: string; setter: string; init: string; type?: string }
interface Handler { event: 'onClick' | 'onChange' | 'onFocus' | 'onKeyDown'; body: string; enterOnly?: boolean }

interface Gen {
  def: ComponentDefinition
  slug: string
  pascal: string
  classOf: Map<string, string>
  domId: Map<string, string>
  bound: Map<string, Record<string, string>>
  states: StateVar[]
  refs: Array<{ name: string; type: string }>
  handlers: Map<string, Handler[]>
  /** Target node id → controlling expression per role */
  controls: Map<string, { open?: string; pressed?: string; checked?: string; activeTab?: string; value?: string; page?: string; ref?: string; tip?: string }>
  icons: Set<IconName>
  usesUseId: boolean
  usesKeyboardEvent: boolean
  usesTabKeyDown: boolean
  extraProps: Array<{ name: string; type: string; doc: string }>
}

/** Buttons and icon buttons may carry a tooltip bubble */
export const hasTooltip = (n: ComponentNode): boolean => (n.kind === 'button' || n.kind === 'icon-button') && Boolean(n.content.tooltip?.trim())
/** Inputs with a label drawn inside the field (single-line inputs without a leading icon) */
export const isFloatingLabel = (n: ComponentNode): boolean => n.kind === 'input' && n.content.labelMode === 'floating' && Boolean(n.content.label?.trim()) && !hasLeadingIcon(n)
/** Single-line inputs with an icon before the text */
export const hasLeadingIcon = (n: ComponentNode): boolean => n.kind === 'input' && Boolean(n.content.icon) && (n.content.iconPlacement ?? 'left') === 'left'

const TRIGGER_EVENT: Record<InteractionTrigger, Handler['event']> = { click: 'onClick', change: 'onChange', focus: 'onFocus', 'keydown-enter': 'onKeyDown' }

function allocName(gen: Gen, base: string): string {
  const taken = new Set([...gen.states.map((s) => s.name), ...gen.refs.map((r) => r.name), 'variant', 'size', 'state', 'disabled', 'loading', 'className', 'classes', 'dataState', 'uid', ...gen.def.props.map((p) => p.name)])
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}${n}`)) n++
  return `${base}${n}`
}
function addState(gen: Gen, base: string, init: string, type?: string): StateVar {
  const name = allocName(gen, base)
  const v: StateVar = { name, setter: `set${name[0].toUpperCase()}${name.slice(1)}`, init, type }
  gen.states.push(v)
  return v
}
function addRef(gen: Gen, base: string, type: string): string {
  const name = allocName(gen, base)
  gen.refs.push({ name, type })
  return name
}
function addHandler(gen: Gen, nodeId: string, h: Handler) {
  const list = gen.handlers.get(nodeId) ?? []
  list.push(h)
  gen.handlers.set(nodeId, list)
}
function control(gen: Gen, nodeId: string) {
  const c = gen.controls.get(nodeId) ?? {}
  gen.controls.set(nodeId, c)
  return c
}

function prepare(def: ComponentDefinition): Gen {
  const nodes = flatten(def.root)
  const slug = def.slug
  const gen: Gen = { def, slug, pascal: pascalName(def.slug), classOf: new Map(), domId: new Map(), bound: new Map(), states: [], refs: [], handlers: new Map(), controls: new Map(), icons: new Set(), usesUseId: false, usesKeyboardEvent: false, usesTabKeyDown: false, extraProps: [] }
  nodes.forEach((n, i) => {
    gen.classOf.set(n.id, i === 0 ? `cg-${slug}` : `cg-${slug}__${slugify(n.name ?? n.kind)}-${i}`)
    gen.domId.set(n.id, `${slug}-${i}`)
  })
  for (const p of def.props) {
    const [nodeId, ...rest] = p.bind.split('.')
    const field = rest.join('.')
    const map = gen.bound.get(nodeId) ?? {}
    map[field] = p.name
    gen.bound.set(nodeId, map)
  }
  const byId = new Map(nodes.map((n) => [n.id, n]))
  // Intrinsic state for kinds that are interactive by nature
  for (const n of nodes) {
    if (n.kind === 'tabs') { const v = addState(gen, 'activeTab', String(n.content.number ?? 0)); control(gen, n.id).activeTab = v.name; gen.usesTabKeyDown = true; gen.usesKeyboardEvent = true; gen.usesUseId = true }
    if (n.kind === 'pagination') { const v = addState(gen, 'page', String(n.content.number ?? 1)); control(gen, n.id).page = v.name }
    if (n.kind === 'toggle' && !n.interactions?.some((i) => i.type === 'toggle-checked')) { const v = addState(gen, 'checked', String(n.content.value === true)); control(gen, n.id).checked = v.name }
    if (n.kind === 'checkbox' || n.kind === 'radio') if (!n.interactions?.some((i) => i.type === 'toggle-checked')) { const v = addState(gen, 'checked', String(n.content.value === true)); control(gen, n.id).checked = v.name }
    if (n.kind === 'dialog') { const r = addRef(gen, 'dialogRef', 'HTMLDialogElement'); control(gen, n.id).ref = r }
    if (hasTooltip(n)) { const v = addState(gen, 'tipOpen', 'false'); control(gen, n.id).tip = v.name; gen.usesUseId = true; gen.usesKeyboardEvent = true }
  }
  // Declared interactions
  for (const n of nodes) {
    for (const ix of n.interactions ?? []) {
      if (ix.type === 'none') continue
      const targetId = ix.target ?? n.id
      const target = byId.get(targetId)
      if (!target) continue
      const event = TRIGGER_EVENT[ix.trigger]
      const enterOnly = ix.trigger === 'keydown-enter'
      switch (ix.type) {
        case 'toggle-pressed': {
          const c = control(gen, n.id)
          const v = c.pressed ? gen.states.find((s) => s.name === c.pressed)! : addState(gen, 'pressed', 'false')
          c.pressed = v.name
          addHandler(gen, n.id, { event, body: `${v.setter}((v) => !v)`, enterOnly })
          break
        }
        case 'toggle-checked': {
          const c = control(gen, targetId)
          const v = c.checked ? gen.states.find((s) => s.name === c.checked)! : addState(gen, 'checked', String(target.content.value === true))
          c.checked = v.name
          if (targetId !== n.id || (target.kind !== 'checkbox' && target.kind !== 'radio')) addHandler(gen, n.id, { event, body: `${v.setter}((v) => !v)`, enterOnly })
          break
        }
        case 'open-dropdown':
        case 'expand-collapse': {
          const c = control(gen, targetId)
          const v = c.open ? gen.states.find((s) => s.name === c.open)! : addState(gen, 'open', String(!target.hidden && targetId !== n.id))
          c.open = v.name
          gen.usesUseId = true
          addHandler(gen, n.id, { event, body: `${v.setter}((v) => !v)`, enterOnly })
          break
        }
        case 'switch-tab': {
          const c = control(gen, targetId)
          const v = c.activeTab ? gen.states.find((s) => s.name === c.activeTab)! : addState(gen, 'activeTab', '0')
          c.activeTab = v.name
          addHandler(gen, n.id, { event, body: `${v.setter}(${Number(ix.payload?.index ?? 0)})`, enterOnly })
          break
        }
        case 'open-dialog': {
          const c = control(gen, targetId)
          c.ref ??= addRef(gen, 'dialogRef', 'HTMLDialogElement')
          addHandler(gen, n.id, { event, body: `${c.ref}.current?.showModal()`, enterOnly })
          break
        }
        case 'focus-field': {
          const c = control(gen, targetId)
          c.ref ??= addRef(gen, 'fieldRef', target.kind === 'textarea' ? 'HTMLTextAreaElement' : target.kind === 'select' ? 'HTMLSelectElement' : 'HTMLInputElement')
          addHandler(gen, n.id, { event, body: `${c.ref}.current?.focus()`, enterOnly })
          break
        }
        case 'set-value': {
          const c = control(gen, targetId)
          const v = c.value ? gen.states.find((s) => s.name === c.value)! : addState(gen, 'value', jsStr(String(target.content.value ?? '')))
          c.value = v.name
          if (targetId !== n.id) addHandler(gen, n.id, { event, body: `${v.setter}(${jsStr(String(ix.payload?.value ?? ''))})`, enterOnly })
          break
        }
        case 'submit-form': {
          if (!gen.extraProps.some((p) => p.name === 'onSubmit')) gen.extraProps.push({ name: 'onSubmit', type: '() => void', doc: 'Called when the form is submitted' })
          addHandler(gen, n.id, { event, body: 'onSubmit?.()', enterOnly })
          break
        }
      }
    }
  }
  return gen
}

// ------------------------------------------------------------------ elements

const boundValue = (gen: Gen, node: ComponentNode, field: string, literal: string | undefined): AttrValue | undefined => {
  const prop = gen.bound.get(node.id)?.[`content.${field}`]
  if (prop) return { jsx: prop, html: literal ?? '' }
  return literal
}
const boundChild = (gen: Gen, node: ComponentNode, field: string, literal: string | undefined): Child | null => {
  const prop = gen.bound.get(node.id)?.[`content.${field}`]
  if (prop) return { jsx: prop, html: literal ?? '' }
  return literal ? text(literal) : null
}

function iconEl(gen: Gen, icon: IconName, cls: string): El {
  gen.icons.add(icon)
  return el('span', { class: cls, 'data-icon': icon, 'aria-hidden': 'true' }, [], iconComponentName(icon))
}

function handlerAttrs(gen: Gen, node: ComponentNode): Record<string, AttrValue> {
  const out: Record<string, AttrValue> = {}
  const byEvent = new Map<Handler['event'], Handler[]>()
  for (const h of gen.handlers.get(node.id) ?? []) byEvent.set(h.event, [...(byEvent.get(h.event) ?? []), h])
  for (const [event, list] of byEvent) {
    const plain = list.filter((h) => !h.enterOnly).map((h) => h.body)
    const enter = list.filter((h) => h.enterOnly).map((h) => h.body)
    const parts: string[] = []
    if (plain.length) parts.push(...plain)
    if (enter.length) parts.push(`if (e.key === 'Enter') { ${enter.join('; ')} }`)
    const needsEvent = enter.length > 0
    out[event] = { jsx: parts.length === 1 && !needsEvent ? `() => ${parts[0]}` : `(${needsEvent ? 'e' : ''}) => { ${parts.join('; ')} }`, html: null }
  }
  return out
}

function commonAttrs(gen: Gen, node: ComponentNode, isRoot: boolean, labelled: boolean): Record<string, AttrValue | undefined | false> {
  const cls = gen.classOf.get(node.id)!
  const c = gen.controls.get(node.id)
  const attrs: Record<string, AttrValue | undefined | false> = { class: isRoot ? { jsx: 'classes', html: `${cls} ${cls}--${slugify(defaultVariant(gen.def).name)} ${cls}--${slugify(defaultSize(gen.def).name)}` } : cls }
  if (isRoot) { attrs['data-state'] = { jsx: 'dataState', html: 'default' }; attrs['aria-busy'] = { jsx: 'loading || undefined', html: null } }
  if (node.a11y?.role) attrs.role = node.a11y.role
  if (node.a11y?.label && !labelled) attrs['aria-label'] = node.a11y.label
  if (node.a11y?.describedBy) attrs['aria-describedby'] = node.a11y.describedBy
  if (node.a11y?.live) attrs['aria-live'] = node.a11y.live
  const hiddenProp = gen.bound.get(node.id)?.hidden
  if (c?.open) { attrs.hidden = { jsx: `!${c.open}`, html: node.hidden ? true : null }; attrs.id = { jsx: `\`\${uid}-${gen.domId.get(node.id)}\``, html: gen.domId.get(node.id)! } }
  else if (hiddenProp) attrs.hidden = { jsx: hiddenProp, html: node.hidden ? true : null }
  else if (node.hidden) attrs.hidden = true
  if (c?.ref) attrs.ref = { jsx: c.ref, html: null }
  Object.assign(attrs, handlerAttrs(gen, node))
  return attrs
}

/** aria-expanded/aria-controls for a trigger that opens another node */
function triggerAttrs(gen: Gen, node: ComponentNode): Record<string, AttrValue> {
  const out: Record<string, AttrValue> = {}
  for (const ix of node.interactions ?? []) {
    if ((ix.type === 'open-dropdown' || ix.type === 'expand-collapse') && ix.target && ix.target !== node.id) {
      const openVar = gen.controls.get(ix.target)?.open
      if (openVar) { out['aria-expanded'] = { jsx: openVar, html: 'false' }; out['aria-controls'] = { jsx: `\`\${uid}-${gen.domId.get(ix.target)}\``, html: gen.domId.get(ix.target)! } }
    }
    if (ix.type === 'open-dialog') out['aria-haspopup'] = 'dialog'
  }
  const pressed = gen.controls.get(node.id)?.pressed
  if (pressed) out['aria-pressed'] = { jsx: pressed, html: 'false' }
  return out
}

const defaultVariant = (def: ComponentDefinition) => def.variants.find((v) => v.id === def.defaultVariantId) ?? def.variants[0]
const defaultSize = (def: ComponentDefinition) => def.sizes.find((s) => s.id === def.defaultSizeId) ?? def.sizes[0]

function labelWithIcons(gen: Gen, node: ComponentNode, cls: string): Child[] {
  const children: Child[] = []
  const placement = node.content.iconPlacement ?? (node.content.icon ? 'left' : 'none')
  const icon = node.content.icon
  if (icon && (placement === 'left' || placement === 'only')) children.push(iconEl(gen, icon, `${cls}-icon`))
  if (placement !== 'only') { const label = boundChild(gen, node, 'label', node.content.label); if (label) children.push(label) }
  if (icon && placement === 'right') children.push(iconEl(gen, icon, `${cls}-icon`))
  return children
}

function buildNode(gen: Gen, node: ComponentNode, isRoot: boolean): Child {
  const cls = gen.classOf.get(node.id)!
  const c = gen.controls.get(node.id) ?? {}
  const kids = (node.children ?? []).map((ch) => buildNode(gen, ch, false))
  const disabledAttr: AttrValue | undefined = isRoot ? { jsx: 'disabled || undefined', html: null } : undefined
  const ariaDisabled: AttrValue | undefined = isRoot ? { jsx: 'disabled || undefined', html: null } : undefined
  const iconOnly = node.content.iconPlacement === 'only' || node.kind === 'icon-button'

  switch (node.kind) {
    case 'button':
    case 'icon-button': {
      const children = node.kind === 'icon-button' ? (node.content.icon ? [iconEl(gen, node.content.icon, `${cls}-icon`)] : []) : labelWithIcons(gen, node, cls)
      const button = el('button', { type: 'button', ...commonAttrs(gen, node, isRoot, !iconOnly && Boolean(node.content.label)), ...triggerAttrs(gen, node), disabled: disabledAttr }, [...children, ...kids])
      if (!c.tip) return button
      const setter = gen.states.find((s) => s.name === c.tip)!.setter
      const tipId: AttrValue = { jsx: `\`\${uid}-${gen.domId.get(node.id)}-tip\``, html: `${gen.domId.get(node.id)}-tip` }
      button.attrs['aria-describedby'] = tipId
      const bubble = el('span', { class: `${cls}-tip`, role: 'tooltip', id: tipId, 'data-placement': node.content.tooltipPlacement ?? 'top', hidden: { jsx: `!(${c.tip} || state === 'hover' || state === 'focus')`, html: true } }, [boundChild(gen, node, 'tooltip', node.content.tooltip)!])
      return el('span', {
        class: `${cls}-tipwrap`,
        onMouseEnter: { jsx: `() => ${setter}(true)`, html: null }, onMouseLeave: { jsx: `() => ${setter}(false)`, html: null },
        onFocus: { jsx: `() => ${setter}(true)`, html: null }, onBlur: { jsx: `() => ${setter}(false)`, html: null },
        onKeyDown: { jsx: `(e: KeyboardEvent<HTMLSpanElement>) => { if (e.key === 'Escape') ${setter}(false) }`, html: null },
      }, [button, bubble])
    }
    case 'link': return el('a', { href: boundValue(gen, node, 'href', node.content.href ?? '#'), ...commonAttrs(gen, node, isRoot, Boolean(node.content.label)), 'aria-disabled': ariaDisabled }, [...labelWithIcons(gen, node, cls), ...kids])
    case 'input':
    case 'textarea':
    case 'select': {
      const inputId = { jsx: `\`\${uid}-${gen.domId.get(node.id)}\``, html: gen.domId.get(node.id)! }
      gen.usesUseId = true
      const controlAttrs: Record<string, AttrValue | undefined | false> = { ...commonAttrs(gen, node, isRoot, Boolean(node.content.label)), id: inputId, disabled: disabledAttr }
      if (!node.content.label && node.a11y?.label) controlAttrs['aria-label'] = node.a11y.label
      let controlEl: El
      if (node.kind === 'select') {
        controlEl = el('select', controlAttrs, (node.content.items ?? []).map((item) => el('option', { value: item }, [text(item)])))
      } else {
        const valueAttrs: Record<string, AttrValue | undefined> = c.value
          ? { value: { jsx: c.value, html: null }, onChange: { jsx: `(e) => ${gen.states.find((s) => s.name === c.value)!.setter}(e.target.value)`, html: null } }
          : { defaultValue: node.content.value !== undefined ? boundValue(gen, node, 'value', String(node.content.value)) : undefined }
        // A floating label needs an empty placeholder so `:placeholder-shown` tells empty from filled
        const placeholder = isFloatingLabel(node) ? ' ' : boundValue(gen, node, 'placeholder', node.content.placeholder)
        controlEl = node.kind === 'textarea'
          ? el('textarea', { ...controlAttrs, placeholder, rows: '3', ...valueAttrs })
          : el('input', { type: 'text', ...controlAttrs, placeholder, ...valueAttrs })
        if (c.value && node.kind === 'textarea') { controlEl.selfClosing = true }
      }
      const field: El = hasLeadingIcon(node) ? el('span', { class: `${cls}-field` }, [iconEl(gen, node.content.icon!, `${cls}-icon`), controlEl]) : controlEl
      if (!node.content.label) return field
      const labelChild = boundChild(gen, node, 'label', node.content.label)!
      if (isFloatingLabel(node)) return el('label', { class: `${cls}-wrap`, for: inputId, 'data-label': 'floating' }, [controlEl, el('span', { class: `${cls}-label` }, [labelChild])])
      return el('label', { class: `${cls}-wrap`, for: inputId }, [el('span', { class: `${cls}-label` }, [labelChild]), field])
    }
    case 'checkbox':
    case 'radio': {
      const checkedAttrs: Record<string, AttrValue | undefined> = c.checked
        ? { checked: { jsx: c.checked, html: node.content.value === true ? true : null }, onChange: { jsx: `(e) => ${gen.states.find((s) => s.name === c.checked)!.setter}(e.target.checked)`, html: null } }
        : { defaultChecked: node.content.value === true ? true : undefined }
      const { class: _c, ...rest } = commonAttrs(gen, node, isRoot, true)
      const input = el('input', { type: node.kind, class: `${cls}-control`, ...checkedAttrs, disabled: disabledAttr, ...(node.a11y?.label && !node.content.label ? { 'aria-label': node.a11y.label } : {}) })
      const label = boundChild(gen, node, 'label', node.content.label)
      return el('label', { class: isRoot ? rest.class ?? cls : cls, ...rest }, [input, ...(label ? [el('span', {}, [label])] : []), ...kids])
    }
    case 'toggle': {
      const checked = c.checked ? { jsx: c.checked, html: node.content.value === true ? 'true' : 'false' } : (node.content.value === true ? 'true' : 'false')
      const setter = c.checked ? gen.states.find((s) => s.name === c.checked)!.setter : null
      const { class: _c, onClick: _click, ...rest } = commonAttrs(gen, node, isRoot, true)
      const button = el('button', { type: 'button', role: 'switch', class: `${cls}-control`, 'aria-checked': checked, onClick: setter ? { jsx: `() => ${setter}((v) => !v)`, html: null } : undefined, disabled: disabledAttr, ...(node.a11y?.label && !node.content.label ? { 'aria-label': node.a11y.label } : {}) }, [el('span', { class: `${cls}-thumb`, 'aria-hidden': 'true' })])
      const label = boundChild(gen, node, 'label', node.content.label)
      return el('label', { class: isRoot ? rest.class ?? cls : cls, ...rest }, [button, ...(label ? [el('span', {}, [label])] : []), ...kids])
    }
    case 'text': {
      const field = node.content.label !== undefined ? 'label' : node.content.description !== undefined ? 'description' : 'title'
      const value = node.content[field] as string | undefined
      const child = boundChild(gen, node, field, value)
      return el(field === 'description' ? 'p' : 'span', commonAttrs(gen, node, isRoot, true), [...(child ? [child] : []), ...kids])
    }
    case 'heading': {
      const level = node.content.level ?? 3
      const child = boundChild(gen, node, node.content.title !== undefined ? 'title' : 'label', node.content.title ?? node.content.label)
      return el(`h${level}`, commonAttrs(gen, node, isRoot, true), [...(child ? [child] : []), ...kids])
    }
    case 'icon': {
      if (!node.content.icon) return { comment: 'icon without a name' }
      const icon = iconEl(gen, node.content.icon, cls)
      Object.assign(icon.attrs, commonAttrs(gen, node, isRoot, false), { 'aria-hidden': 'true' })
      icon.attrs.class = cls
      return icon
    }
    case 'image': {
      const alt = node.content.alt ?? node.a11y?.label ?? ''
      return el('img', { src: boundValue(gen, node, 'src', node.content.src ?? ''), alt: boundValue(gen, node, 'alt', alt) ?? '', ...commonAttrs(gen, node, isRoot, true), loading: 'lazy' })
    }
    case 'avatar': {
      const name = node.content.alt ?? node.a11y?.label ?? node.content.initials ?? 'Avatar'
      const children: Child[] = node.content.src ? [el('img', { src: node.content.src, alt: '' })] : [boundChild(gen, node, 'initials', node.content.initials) ?? text('')]
      return el('span', { ...commonAttrs(gen, node, isRoot, true), role: 'img', 'aria-label': boundValue(gen, node, 'alt', name) }, [...children.filter((ch) => !('text' in ch) || ch.text), ...kids])
    }
    case 'badge': return el('span', { ...commonAttrs(gen, node, isRoot, true), 'data-tone': node.content.tone ?? 'neutral' }, [...labelWithIcons(gen, node, cls), ...kids])
    case 'divider': return el('hr', commonAttrs(gen, node, isRoot, true))
    case 'spacer': return el('span', { ...commonAttrs(gen, node, isRoot, true), 'aria-hidden': 'true' })
    case 'card': return el('article', commonAttrs(gen, node, isRoot, true), kids)
    case 'stack':
    case 'grid':
    case 'box':
    case 'dropdown': return el('div', commonAttrs(gen, node, isRoot, true), kids)
    case 'tabs': {
      const items = node.content.items ?? []
      const active = c.activeTab!
      const setter = gen.states.find((s) => s.name === active)!.setter
      const current = Number(node.content.number ?? 0)
      const tabs = items.map((item, i) => el('button', {
        type: 'button', role: 'tab', id: { jsx: `\`\${uid}-tab-${i}\``, html: `${gen.domId.get(node.id)}-tab-${i}` }, 'aria-selected': { jsx: `${active} === ${i}`, html: i === current ? 'true' : 'false' },
        'aria-controls': { jsx: `\`\${uid}-panel\``, html: `${gen.domId.get(node.id)}-panel` }, tabindex: { jsx: `${active} === ${i} ? 0 : -1`, html: i === current ? '0' : '-1' },
        onClick: { jsx: `() => ${setter}(${i})`, html: null }, onKeyDown: { jsx: 'onTabKeyDown', html: null },
      }, [text(item)]))
      const list = el('div', { ...commonAttrs(gen, node, isRoot, Boolean(node.a11y?.label)), role: 'tablist', 'aria-label': node.a11y?.label ?? 'Tabs' }, tabs)
      const panel = el('div', { role: 'tabpanel', id: { jsx: `\`\${uid}-panel\``, html: `${gen.domId.get(node.id)}-panel` }, 'aria-labelledby': { jsx: `\`\${uid}-tab-\${${active}}\``, html: `${gen.domId.get(node.id)}-tab-${current}` }, class: `${cls}-panel`, tabindex: '0' }, [{ jsx: `${jsStr(items.length ? '' : 'No tabs')}${items.length ? `[${items.map(jsStr).join(', ')}][${active}]` : ''}`, html: items[current] ?? '' }, ...kids])
      return isRoot ? el('div', { class: `${cls}-group` }, [list, panel]) : el('div', { class: `${cls}-group` }, [list, panel])
    }
    case 'breadcrumb': {
      const items = node.content.items ?? []
      const lis = items.map((item, i) => el('li', {}, [i === items.length - 1 ? el('span', { 'aria-current': 'page' }, [text(item)]) : el('a', { href: '#' }, [text(item)])]))
      return el('nav', { ...commonAttrs(gen, node, isRoot, Boolean(node.a11y?.label)), 'aria-label': node.a11y?.label ?? 'Breadcrumb' }, [el('ol', {}, lis), ...kids])
    }
    case 'pagination': {
      const items = node.content.items ?? []
      const page = c.page!
      const setter = gen.states.find((s) => s.name === page)!.setter
      const current = Number(node.content.number ?? 1)
      const count = items.length
      const prev = el('li', {}, [el('button', { type: 'button', 'aria-label': 'Previous page', onClick: { jsx: `() => ${setter}((p) => Math.max(1, p - 1))`, html: null }, disabled: { jsx: `${page} <= 1`, html: current <= 1 ? true : null } }, [iconEl(gen, 'chevron-right', `${cls}-icon ${cls}-icon--prev`)])])
      const next = el('li', {}, [el('button', { type: 'button', 'aria-label': 'Next page', onClick: { jsx: `() => ${setter}((p) => Math.min(${count}, p + 1))`, html: null }, disabled: { jsx: `${page} >= ${count}`, html: current >= count ? true : null } }, [iconEl(gen, 'chevron-right', `${cls}-icon`)])])
      const pages = items.map((item, i) => el('li', {}, [el('button', { type: 'button', 'aria-current': { jsx: `${page} === ${i + 1} ? 'page' : undefined`, html: current === i + 1 ? 'page' : null }, 'aria-label': `Page ${item}`, onClick: { jsx: `() => ${setter}(${i + 1})`, html: null } }, [text(item)])]))
      return el('nav', { ...commonAttrs(gen, node, isRoot, Boolean(node.a11y?.label)), 'aria-label': node.a11y?.label ?? 'Pagination' }, [el('ul', {}, [prev, ...pages, next]), ...kids])
    }
    case 'menu': {
      const items = (node.content.items ?? []).map((item, i) => el('button', { type: 'button', role: 'menuitem', tabindex: i === 0 ? '0' : '-1' }, [text(item)]))
      return el('div', { ...commonAttrs(gen, node, isRoot, Boolean(node.a11y?.label)), role: 'menu', 'aria-label': node.a11y?.label ?? 'Menu' }, [...items, ...kids])
    }
    case 'alert':
    case 'toast': {
      const body: Child[] = []
      const title = boundChild(gen, node, 'title', node.content.title)
      const description = boundChild(gen, node, 'description', node.content.description)
      if (title) body.push(el('strong', { class: `${cls}-title` }, [title]))
      if (description) body.push(el('p', {}, [description]))
      const children: Child[] = []
      if (node.content.icon && node.content.iconPlacement !== 'none') children.push(iconEl(gen, node.content.icon, `${cls}-icon`))
      if (body.length) children.push(el('div', { class: `${cls}-body` }, body))
      const roleAttrs = node.kind === 'alert' ? { role: 'alert' } : { role: 'status', 'aria-live': 'polite' }
      return el('div', { ...commonAttrs(gen, node, isRoot, true), ...roleAttrs, 'data-tone': node.content.tone ?? 'info' }, [...children, ...kids])
    }
    case 'progress': {
      const value = Number(node.content.number ?? 0)
      const bound = gen.bound.get(node.id)?.['content.number']
      const now: AttrValue = bound ? { jsx: bound, html: String(value) } : String(value)
      const width: AttrValue = bound ? { jsx: `{ width: \`\${${bound}}%\` }`, html: `width: ${value}%` } : { jsx: `{ width: '${value}%' }`, html: `width: ${value}%` }
      return el('div', { ...commonAttrs(gen, node, isRoot, Boolean(node.content.label)), role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': now, 'aria-label': node.content.label ?? node.a11y?.label, 'data-tone': node.content.tone }, [el('span', { class: `${cls}-bar`, style: width })])
    }
    case 'skeleton': return el('div', { ...commonAttrs(gen, node, isRoot, true), 'aria-hidden': 'true' })
    case 'table': {
      const head = el('thead', {}, [el('tr', {}, (node.content.items ?? []).map((h) => el('th', { scope: 'col' }, [text(h)])))])
      const body = el('tbody', {}, (node.content.rows ?? []).map((row) => el('tr', {}, row.map((cell) => el('td', {}, [text(cell)])))))
      return el('table', commonAttrs(gen, node, isRoot, true), [...(node.content.title ? [el('caption', {}, [text(node.content.title)])] : []), head, body])
    }
    case 'dialog': {
      const title = boundChild(gen, node, 'title', node.content.title)
      const children: Child[] = title ? [el('h2', { class: `${cls}-title`, id: { jsx: `\`\${uid}-title\``, html: `${gen.domId.get(node.id)}-title` } }, [title])] : []
      gen.usesUseId = true
      return el('dialog', { ...commonAttrs(gen, node, isRoot, Boolean(title)), 'aria-labelledby': title ? { jsx: `\`\${uid}-title\``, html: `${gen.domId.get(node.id)}-title` } : undefined }, [...children, ...kids])
    }
    case 'collapsible': {
      const summary = boundChild(gen, node, 'label', node.content.label ?? 'Details')!
      return el('details', commonAttrs(gen, node, isRoot, true), [el('summary', { class: `${cls}-summary` }, [summary]), ...kids])
    }
    case 'ref': return { comment: `Missing component ${node.refId ?? ''}`.trim() }
  }
}

// -------------------------------------------------------------------- React

const propType = (p: PropDef): string => (p.type === 'enum' ? (p.options?.length ? p.options.map(jsStr).join(' | ') : 'string') : p.type)
const propDefault = (p: PropDef): string => (typeof p.default === 'string' ? jsStr(p.default) : String(p.default))

function reactSource(gen: Gen, tree: Child): string {
  const { def, pascal } = gen
  const variants = def.variants.map((v) => slugify(v.name))
  const sizes = def.sizes.map((s) => slugify(s.name))
  const states = def.states
  const reactImports: string[] = []
  if (gen.states.length) reactImports.push('useState')
  if (gen.refs.length) reactImports.push('useRef')
  if (gen.usesUseId) reactImports.push('useId')
  const icons = Array.from(gen.icons).map(iconComponentName).sort()
  const lines: string[] = []
  lines.push(`/**`, ` * ${def.name} — generated by Design System Generator from the "${def.slug}" definition.`, ` * Styles live in ./${def.slug}.css and reference the system's tokens (tokens.css); edit the definition, not this file.`, ` */`)
  if (reactImports.length) lines.push(`import { ${reactImports.join(', ')} } from 'react'`)
  if (gen.usesKeyboardEvent) lines.push(`import type { KeyboardEvent } from 'react'`)
  if (icons.length) lines.push(`import { ${icons.join(', ')} } from 'lucide-react'`)
  lines.push(`import './${def.slug}.css'`, '')
  lines.push(`export type ${pascal}Variant = ${variants.map(jsStr).join(' | ')}`)
  lines.push(`export type ${pascal}Size = ${sizes.map(jsStr).join(' | ')}`)
  lines.push(`export type ${pascal}State = ${states.map(jsStr).join(' | ')}`, '')
  lines.push(`export interface ${pascal}Props {`)
  lines.push(`  /** Visual variant; defaults to "${slugify(defaultVariant(def).name)}" */`, `  variant?: ${pascal}Variant`)
  lines.push(`  /** Size; defaults to "${slugify(defaultSize(def).name)}" */`, `  size?: ${pascal}Size`)
  lines.push(`  /** Forces a visual state for previews and documentation */`, `  state?: ${pascal}State`)
  lines.push(`  disabled?: boolean`, `  /** Sets aria-busy and the loading style */`, `  loading?: boolean`, `  className?: string`)
  for (const p of def.props) { if (p.description) lines.push(`  /** ${p.description} */`); lines.push(`  ${p.name}?: ${propType(p)}`) }
  for (const p of gen.extraProps) lines.push(`  /** ${p.doc} */`, `  ${p.name}?: ${p.type}`)
  lines.push('}', '')
  const params = [`variant = ${jsStr(slugify(defaultVariant(def).name))}`, `size = ${jsStr(slugify(defaultSize(def).name))}`, 'state', 'disabled = false', 'loading = false', 'className', ...def.props.map((p) => `${p.name} = ${propDefault(p)}`), ...gen.extraProps.map((p) => p.name)]
  lines.push(`export function ${pascal}({ ${params.join(', ')} }: ${pascal}Props) {`)
  if (gen.usesUseId) lines.push(`  const uid = useId()`)
  for (const s of gen.states) lines.push(`  const [${s.name}, ${s.setter}] = useState${s.type ? `<${s.type}>` : ''}(${s.init})`)
  for (const r of gen.refs) lines.push(`  const ${r.name} = useRef<${r.type}>(null)`)
  if (gen.usesTabKeyDown) {
    const setter = gen.states.find((s) => s.name.startsWith('activeTab'))!.setter
    lines.push(
      `  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {`,
      `    const tabs = Array.from(e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])`,
      `    const i = tabs.indexOf(e.currentTarget)`,
      `    const next = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1`,
      `    if (next < 0) return`,
      `    e.preventDefault()`,
      `    ${setter}(next)`,
      `    tabs[next]?.focus()`,
      `  }`,
    )
  }
  lines.push(`  const dataState: ${pascal}State = state ?? (disabled ? 'disabled' : loading ? 'loading' : 'default')`)
  lines.push(`  const classes = [${jsStr(`cg-${def.slug}`)}, \`cg-${def.slug}--\${variant}\`, \`cg-${def.slug}--\${size}\`, disabled ? 'is-disabled' : undefined, className].filter(Boolean).join(' ')`)
  lines.push('  return (')
  lines.push(childJsx(tree, '    '))
  lines.push('  )', '}', '')
  return lines.join('\n')
}

// ---------------------------------------------------------------------- CSS

function rule(selector: string, decls: Record<string, string>, indent = ''): string | null {
  const entries = Object.entries(decls)
  if (!entries.length) return null
  return `${indent}${selector} {\n${entries.map(([k, v]) => `${indent}  ${k}: ${v};`).join('\n')}\n${indent}}`
}

const STATE_SELECTORS: Record<keyof StateOverrides, (s: string) => string> = {
  hover: (s) => `${s}:hover, ${s}[data-state="hover"]`,
  focus: (s) => `${s}:focus-visible, ${s}[data-state="focus"]`,
  active: (s) => `${s}:active, ${s}[data-state="active"]`,
  disabled: (s) => `${s}:disabled, ${s}.is-disabled, ${s}[data-state="disabled"]`,
  loading: (s) => `${s}[aria-busy="true"], ${s}[data-state="loading"]`,
}
const STATE_ORDER: Array<keyof StateOverrides> = ['hover', 'focus', 'active', 'loading', 'disabled']

/**
 * Declarations for one style layer of a node of `kind`. `transition` is taken out and collected in `motion`
 * (emitted under `prefers-reduced-motion: no-preference`), and icon hosts do not take the icon size as their own box.
 */
function declsFor(style: StyleProps, kind: NodeKind, ds: DesignSystem | undefined, selector: string, motion: Array<[string, string]>): Record<string, string> {
  const decls = styleToCssDeclarations(style, { vars: true, ds })
  if (style.iconSize !== undefined && ICON_HOST_KINDS.includes(kind)) {
    if (style.width === undefined) delete decls.width
    if (style.height === undefined) delete decls.height
  }
  if (decls.transition !== undefined) { motion.push([selector, decls.transition]); delete decls.transition }
  return decls
}

function stateRules(selector: string, states: StateOverrides | undefined, ds: DesignSystem | undefined, indent: string, kind: NodeKind, motion: Array<[string, string]>): string[] {
  const out: string[] = []
  for (const state of STATE_ORDER) {
    const style = states?.[state]
    if (!style) continue
    const decls = declsFor(style, kind, ds, STATE_SELECTORS[state](selector), motion)
    if (state === 'focus' && decls['box-shadow'] && decls['box-shadow'] !== 'none' && decls.outline === undefined) decls.outline = 'none'
    const r = rule(STATE_SELECTORS[state](selector), decls, indent)
    if (r) out.push(r)
  }
  return out
}

function helperRules(gen: Gen, nodes: ComponentNode[], ds: DesignSystem | undefined, motion: Array<[string, string]>): string[] {
  const out: string[] = []
  const ring = tokenToCssVar(FOCUS_RING)
  const focus = (sel: string, radius = 'var(--radius-sm)') => rule(`${sel}:focus-visible`, { outline: 'none', 'box-shadow': ring, 'border-radius': radius })!
  const label = styleToCssDeclarations({ typography: 'label' }, { vars: true, ds })
  for (const n of nodes) {
    const cls = `.${gen.classOf.get(n.id)!}`
    if (hasTooltip(n)) {
      out.push(
        rule(`${cls}-tipwrap`, { position: 'relative', display: 'inline-flex' })!,
        rule(`${cls}-tip`, { ...styleToCssDeclarations({ typography: 'caption' }, { vars: true, ds }), position: 'absolute', left: '50%', bottom: 'calc(100% + var(--spacing-2))', transform: 'translateX(-50%)', 'z-index': 'var(--z-tooltip)', padding: 'var(--spacing-1) var(--spacing-2)', 'border-radius': 'var(--tooltip-radius)', background: 'var(--color-background-inverse)', color: 'var(--color-text-inverse)', 'white-space': 'nowrap', 'pointer-events': 'none' })!,
        rule(`${cls}-tip[data-placement="bottom"]`, { bottom: 'auto', top: 'calc(100% + var(--spacing-2))' })!,
      )
    }
    switch (n.kind) {
      case 'button': case 'icon-button': case 'link': out.push(rule(`${cls} > svg`, { flex: '0 0 auto', width: 'var(--cg-icon-size, var(--sizing-icon-sm))', height: 'var(--cg-icon-size, var(--sizing-icon-sm))' })!); break
      case 'input': case 'textarea': case 'select':
        if (isFloatingLabel(n)) {
          const look = effectiveStyle(gen.def, n, { variantId: gen.def.defaultVariantId, sizeId: gen.def.defaultSizeId, state: 'default', viewportWidth: 0 }, ds)
          out.push(
            rule(`${cls}-wrap[data-label="floating"]`, { position: 'relative', display: 'block', width: '100%' })!,
            rule(`${cls}-wrap[data-label="floating"] ${cls}-label`, { ...styleToCssDeclarations({ typography: look.typography ?? 'body' }, { vars: true, ds }), position: 'absolute', top: '50%', left: tokenToCssVar(boxSide(look.padding, 'left') ?? '{spacing.3}'), transform: 'translateY(-50%)', 'transform-origin': 'left top', color: 'var(--color-text-tertiary)', 'pointer-events': 'none' })!,
            rule(`${cls}:focus + ${cls}-label, ${cls}:not(:placeholder-shown) + ${cls}-label`, { top: 'var(--spacing-1)', transform: 'scale(0.75)' })!,
            rule(`${cls}:focus + ${cls}-label`, { color: 'var(--color-interactive-primary)' })!,
          )
          motion.push([`${cls}-wrap[data-label="floating"] ${cls}-label`, 'top 150ms ease, transform 150ms ease, color 150ms ease'])
        } else if (n.content.label) out.push(rule(`${cls}-wrap`, { display: 'grid', gap: 'var(--spacing-1)', width: '100%' })!, rule(`${cls}-label`, { ...label, color: 'var(--color-text-secondary)' })!)
        if (hasLeadingIcon(n)) out.push(
          rule(`${cls}-field`, { position: 'relative', display: 'flex', 'align-items': 'center', width: '100%' })!,
          rule(`${cls}-icon`, { position: 'absolute', left: 'var(--spacing-3)', width: 'var(--sizing-icon-sm)', height: 'var(--sizing-icon-sm)', color: 'var(--color-text-tertiary)', 'pointer-events': 'none' })!,
          rule(`${cls}-field > ${cls}`, { 'padding-left': 'calc(var(--spacing-3) * 2 + var(--sizing-icon-sm))' })!,
        )
        out.push(rule(`${cls}::placeholder`, { color: 'var(--color-text-tertiary)' })!)
        break
      case 'checkbox': case 'radio': out.push(rule(`${cls}-control`, { width: 'var(--sizing-icon-sm)', height: 'var(--sizing-icon-sm)', margin: '0', 'accent-color': 'var(--color-interactive-primary)' })!, focus(`${cls}-control`)); break
      case 'toggle':
        out.push(
          rule(`${cls}-control`, { position: 'relative', display: 'inline-flex', 'align-items': 'center', width: 'calc(var(--sizing-control-sm) + 4px)', height: 'calc(var(--sizing-control-sm) / 2 + 4px)', padding: '2px', border: '0', 'border-radius': 'var(--radius-full)', background: 'var(--color-interactive-neutral)', cursor: 'pointer' })!,
          rule(`${cls}-control[aria-checked="true"]`, { background: 'var(--color-interactive-primary)' })!,
          rule(`${cls}-thumb`, { display: 'block', width: 'calc(var(--sizing-control-sm) / 2)', height: 'calc(var(--sizing-control-sm) / 2)', 'border-radius': 'var(--radius-full)', background: 'var(--color-surface-default)', 'box-shadow': 'var(--shadow-xs)' })!,
          rule(`${cls}-control[aria-checked="true"] ${cls}-thumb`, { transform: 'translateX(calc(var(--sizing-control-sm) / 2))' })!,
          focus(`${cls}-control`, 'var(--radius-full)'),
        )
        break
      case 'tabs':
        if (n.content.tabStyle === 'pill') out.push(
          rule(`${cls} [role="tab"]`, { appearance: 'none', background: 'transparent', border: '0', 'border-radius': 'var(--radius-full)', padding: 'var(--spacing-1) var(--spacing-3)', color: 'inherit', font: 'inherit', cursor: 'pointer' })!,
          rule(`${cls} [role="tab"]:hover`, { background: 'var(--color-background-muted)', color: 'var(--color-text-primary)' })!,
          rule(`${cls} [role="tab"][aria-selected="true"]`, { background: 'var(--color-interactive-primary)', color: 'var(--color-text-on-primary)' })!,
          focus(`${cls} [role="tab"]`, 'var(--radius-full)'),
        )
        else if (n.content.tabStyle === 'segmented') out.push(
          rule(`${cls} [role="tab"]`, { appearance: 'none', flex: '1 1 auto', background: 'transparent', border: '0', 'border-radius': 'var(--radius-sm)', padding: 'var(--spacing-1) var(--spacing-3)', color: 'inherit', font: 'inherit', cursor: 'pointer' })!,
          rule(`${cls} [role="tab"]:hover`, { color: 'var(--color-text-primary)' })!,
          rule(`${cls} [role="tab"][aria-selected="true"]`, { background: 'var(--color-surface-default)', color: 'var(--color-text-primary)', 'box-shadow': 'var(--shadow-xs)' })!,
          focus(`${cls} [role="tab"]`),
        )
        else out.push(
          rule(`${cls} [role="tab"]`, { appearance: 'none', background: 'transparent', border: '0', 'border-bottom': 'var(--border-strong) solid transparent', 'margin-bottom': 'calc(var(--border-default) * -1)', padding: 'var(--spacing-2) var(--spacing-3)', color: 'inherit', font: 'inherit', cursor: 'pointer' })!,
          rule(`${cls} [role="tab"][aria-selected="true"]`, { color: 'var(--color-interactive-primary)', 'border-bottom-color': 'var(--color-interactive-primary)' })!,
          focus(`${cls} [role="tab"]`),
        )
        out.push(
          rule(`${cls}-panel`, { padding: 'var(--spacing-4) 0', color: 'var(--color-text-primary)' })!,
          focus(`${cls}-panel`),
        )
        break
      case 'breadcrumb':
        out.push(
          rule(`${cls} ol`, { display: 'flex', 'align-items': 'center', 'flex-wrap': 'wrap', gap: 'inherit', 'list-style': 'none', margin: '0', padding: '0' })!,
          rule(`${cls} li + li::before`, { content: '"/"', 'margin-inline-end': 'var(--spacing-2)', color: 'var(--color-text-tertiary)' })!,
          rule(`${cls} a`, { color: 'var(--color-text-link)', 'text-decoration': 'none' })!,
          rule(`${cls} a:hover`, { 'text-decoration': 'underline' })!,
          focus(`${cls} a`),
          rule(`${cls} [aria-current="page"]`, { color: 'var(--color-text-primary)' })!,
        )
        break
      case 'pagination':
        out.push(
          rule(`${cls} ul`, { display: 'flex', 'align-items': 'center', gap: 'inherit', 'list-style': 'none', margin: '0', padding: '0' })!,
          rule(`${cls} button`, { display: 'inline-flex', 'align-items': 'center', 'justify-content': 'center', 'min-width': 'var(--sizing-control-sm)', height: 'var(--sizing-control-sm)', padding: '0 var(--spacing-2)', border: 'var(--border-default) solid transparent', 'border-radius': 'var(--radius-md)', background: 'transparent', color: 'inherit', font: 'inherit', cursor: 'pointer' })!,
          rule(`${cls} button:hover`, { background: 'var(--color-background-muted)' })!,
          rule(`${cls} button[aria-current="page"]`, { background: 'var(--color-interactive-primary)', 'border-color': 'var(--color-interactive-primary)', color: 'var(--color-text-on-primary)' })!,
          rule(`${cls} button:disabled`, { color: 'var(--color-disabled-text)', cursor: 'not-allowed' })!,
          focus(`${cls} button`, 'var(--radius-md)'),
          rule(`${cls} svg`, { width: 'var(--sizing-icon-sm)', height: 'var(--sizing-icon-sm)' })!,
          rule(`${cls}-icon--prev`, { transform: 'scaleX(-1)' })!,
        )
        break
      case 'menu':
        out.push(
          rule(`${cls} [role="menuitem"]`, { display: 'flex', 'align-items': 'center', gap: 'var(--spacing-2)', width: '100%', 'min-height': 'var(--sizing-control-sm)', padding: '0 var(--spacing-3)', border: '0', 'border-radius': 'var(--radius-sm)', background: 'transparent', color: 'inherit', font: 'inherit', 'text-align': 'left', cursor: 'pointer' })!,
          rule(`${cls} [role="menuitem"]:hover`, { background: 'var(--color-background-muted)' })!,
          focus(`${cls} [role="menuitem"]`),
        )
        break
      case 'alert': case 'toast':
        out.push(rule(`${cls}-body`, { display: 'grid', gap: 'var(--spacing-1)', 'min-width': '0' })!, rule(`${cls}-body p`, { margin: '0' })!, rule(`${cls}-title`, { 'font-weight': 'var(--text-label-weight)' })!, rule(`${cls}-icon`, { flex: '0 0 auto', width: 'var(--sizing-icon-md)', height: 'var(--sizing-icon-md)' })!)
        break
      case 'progress': out.push(rule(`${cls}-bar`, { display: 'block', height: '100%', background: 'currentColor', 'border-radius': 'inherit' })!); break
      case 'avatar': out.push(rule(`${cls} img`, { width: '100%', height: '100%', 'object-fit': 'cover', 'border-radius': 'inherit' })!); break
      case 'badge': out.push(rule(`${cls} svg`, { width: 'var(--sizing-icon-sm)', height: 'var(--sizing-icon-sm)' })!); break
      case 'table':
        out.push(rule(`${cls}`, { 'border-collapse': 'separate', 'border-spacing': '0', overflow: 'hidden' })!, rule(`${cls} th, ${cls} td`, { padding: 'var(--spacing-2) var(--spacing-3)', 'text-align': 'left', 'border-bottom': 'var(--border-default) solid var(--color-border-subtle)' })!, rule(`${cls} th`, { color: 'var(--color-text-secondary)', 'font-weight': 'var(--text-label-weight)', background: 'var(--color-background-subtle)' })!, rule(`${cls} tbody tr:last-child td`, { 'border-bottom': '0' })!)
        break
      case 'dialog':
        out.push(rule(`${cls}:not([open])`, { display: 'none' })!, rule(`${cls}::backdrop`, { background: 'rgb(0 0 0 / var(--opacity-backdrop))' })!, rule(`${cls}-title`, { ...styleToCssDeclarations({ typography: 'h3' }, { vars: true, ds }), margin: '0' })!)
        break
      case 'collapsible': out.push(rule(`${cls}-summary`, { cursor: 'pointer', 'font-weight': 'var(--text-label-weight)' })!, focus(`${cls}-summary`))
        break
      default: break
    }
  }
  return out
}

function cssSource(gen: Gen, ds: DesignSystem | undefined): string {
  const { def } = gen
  const nodes = flatten(def.root)
  const root = `.cg-${def.slug}`
  const bps = breakpointsFor(ds)
  const blocks: string[] = []
  blocks.push(`/* ${def.name} (${root})\n * Generated by Design System Generator. Every value points at a token variable:\n * load tokens.css (Tokens → Export → CSS) before this file.\n * Variants: ${def.variants.map((v) => `${root}--${slugify(v.name)}`).join(', ')}\n * Sizes: ${def.sizes.map((s) => `${root}--${slugify(s.name)}`).join(', ')}\n */`)
  blocks.push(rule(`${root}, ${root} *, ${root} *::before, ${root} *::after`, { 'box-sizing': 'border-box' })!)
  const motion: Array<[string, string]> = []
  const rootKind = def.root.kind
  for (const n of nodes) {
    const sel = `.${gen.classOf.get(n.id)!}`
    const r = rule(sel, declsFor(n.style?.base ?? {}, n.kind, ds, sel, motion))
    if (r) blocks.push(r)
    blocks.push(...stateRules(sel, n.states, ds, '', n.kind, motion))
  }
  for (const v of def.variants) {
    const sel = `${root}--${slugify(v.name)}`
    const r = rule(sel, declsFor(v.style.base, rootKind, ds, sel, motion))
    if (r) blocks.push(r)
    blocks.push(...stateRules(sel, v.states, ds, '', rootKind, motion))
  }
  for (const s of def.sizes) {
    const sel = `${root}--${slugify(s.name)}`
    const r = rule(sel, declsFor(s.style, rootKind, ds, sel, motion))
    if (r) blocks.push(r)
  }
  blocks.push(...helperRules(gen, nodes, ds, motion))
  blocks.push(rule(`${root} [hidden]`, { display: 'none !important' })!)
  for (const layer of usedLayers(def)) {
    const inner: string[] = []
    for (const n of nodes) { const sel = `.${gen.classOf.get(n.id)!}`; const r = rule(sel, declsFor(n.style?.[layer] ?? {}, n.kind, ds, sel, motion), '  '); if (r) inner.push(r) }
    for (const v of def.variants) { const sel = `${root}--${slugify(v.name)}`; const r = rule(sel, declsFor(v.style[layer] ?? {}, rootKind, ds, sel, motion), '  '); if (r) inner.push(r) }
    if (inner.length) blocks.push(`@media (min-width: ${bps[layer]}px) {\n${inner.join('\n')}\n}`)
  }
  const interactive = nodes.filter((n) => isInteractiveKind(n.kind)).map((n) => `.${gen.classOf.get(n.id)!}`)
  // Motion only for users who allow it: the default control transition first, then transitions set in the definition
  const motionRules: string[] = []
  if (interactive.length) motionRules.push(rule(interactive.join(', '), { transition: 'background-color 150ms ease, border-color 150ms ease, color 150ms ease, box-shadow 150ms ease' }, '  ')!)
  for (const [sel, value] of motion) motionRules.push(rule(sel, { transition: value }, '  ')!)
  if (motionRules.length) blocks.push(`@media (prefers-reduced-motion: no-preference) {\n${motionRules.join('\n')}\n}`)
  return blocks.join('\n\n') + '\n'
}

// --------------------------------------------------------------------- docs

function docsSource(gen: Gen, def: ComponentDefinition): string {
  const { pascal } = gen
  const table = (header: string[], rows: string[][]) => [`| ${header.join(' | ')} |`, `| ${header.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`)].join('\n')
  const variantRows = def.variants.map((v) => [v.name, `\`cg-${def.slug}--${slugify(v.name)}\``, v.id === def.defaultVariantId ? 'Yes' : '', v.description ?? ''])
  const sizeRows = def.sizes.map((s) => [s.name, `\`cg-${def.slug}--${slugify(s.name)}\``, s.id === def.defaultSizeId ? 'Yes' : ''])
  const stateRows = def.states.map((s) => [s, s === 'default' ? 'Resting look' : s === 'hover' ? '`:hover` or `data-state="hover"`' : s === 'focus' ? '`:focus-visible` or `data-state="focus"`' : s === 'active' ? '`:active` or `data-state="active"`' : s === 'disabled' ? '`disabled` prop, `:disabled` or `.is-disabled`' : '`loading` prop sets `aria-busy="true"`'])
  const propRows = [
    ['variant', `\`${pascal}Variant\``, `\`"${slugify(defaultVariant(def).name)}"\``, 'Visual variant'],
    ['size', `\`${pascal}Size\``, `\`"${slugify(defaultSize(def).name)}"\``, 'Size'],
    ['state', `\`${pascal}State\``, '—', 'Forces a visual state (previews)'],
    ['disabled', '`boolean`', '`false`', 'Disables the control'],
    ['loading', '`boolean`', '`false`', 'Shows the loading state and sets aria-busy'],
    ['className', '`string`', '—', 'Extra class names on the root'],
    ...def.props.map((p) => [p.name, `\`${propType(p)}\``, `\`${propDefault(p)}\``, p.description ?? `Bound to \`${p.bind}\``]),
    ...gen.extraProps.map((p) => [p.name, `\`${p.type}\``, '—', p.doc]),
  ]
  const tokens = tokenList(def)
  return [
    `# ${def.name}`, '', def.docs.description || def.description, '',
    '## Usage', '', def.docs.usage || '_No usage notes yet._', '',
    '## Variants', '', table(['Variant', 'Class', 'Default', 'Notes'], variantRows), '',
    '## Sizes', '', table(['Size', 'Class', 'Default'], sizeRows), '',
    '## States', '', table(['State', 'How to trigger'], stateRows), '',
    '## Props', '', table(['Prop', 'Type', 'Default', 'Description'], propRows), '',
    '## Accessibility', '', def.docs.accessibility || '_No accessibility notes yet._', '',
    '## Token dependencies', '', tokens.length ? tokens.map((t) => `- \`{${t}}\` → \`var(--${t.replace(/\./g, '-')})\``).join('\n') : '_This component uses no tokens._', '',
    '## Example', '', '```tsx', `import { ${pascal} } from './${pascal}'`, '', ...(def.docs.examples.split('\n\n')[0] || `<${pascal} />`).split('\n'), '```', '',
  ].join('\n')
}

function tokenList(def: ComponentDefinition): string[] {
  const out: string[] = []
  const scan = (v: string) => { for (const m of v.matchAll(/\{([a-z0-9.-]+)\}/gi)) if (!out.includes(m[1])) out.push(m[1]) }
  const visit = (s: StyleProps | undefined) => { for (const v of Object.values(s ?? {})) { if (typeof v === 'string') scan(v); else if (isGradient(v)) for (const stop of v.stops) scan(stop.color) } }
  for (const v of def.variants) { visit(v.style.base); visit(v.style.md); visit(v.style.lg); for (const s of Object.values(v.states)) visit(s) }
  for (const s of def.sizes) visit(s.style)
  for (const n of flatten(def.root)) { visit(n.style?.base); visit(n.style?.md); visit(n.style?.lg); for (const s of Object.values(n.states ?? {})) visit(s) }
  return out.sort()
}

// ------------------------------------------------------------------- public

/** React, CSS, HTML, docs and JSON for one definition; `ref` nodes are expanded through `library` first */
export function generateCode(def: ComponentDefinition, ds?: DesignSystem, library: Record<string, ComponentDefinition> = {}): GeneratedCode {
  const expanded = resolveRefs(def, library)
  const gen = prepare(expanded)
  const tree = buildNode(gen, expanded.root, true)
  const react = reactSource(gen, tree)
  const css = cssSource(gen, ds)
  const htmlBody = 'tag' in tree ? toHtml(tree, '') : childHtml(tree, '')
  const html = `<!-- ${def.name}: default variant "${defaultVariant(def).name}", size "${defaultSize(def).name}". Load tokens.css and ${def.slug}.css. -->\n${htmlBody}\n`
  const docs = docsSource(gen, expanded)
  const json = serializeComponent(def)
  const files: GeneratedFile[] = [
    { filename: `${componentFileBase(def.slug)}.tsx`, language: 'tsx', content: react },
    { filename: `${def.slug}.css`, language: 'css', content: css },
    { filename: `${def.slug}.html`, language: 'html', content: html },
    { filename: `${def.slug}.md`, language: 'markdown', content: docs },
    { filename: `${def.slug}.json`, language: 'json', content: json },
  ]
  return { react, css, html, docs, files }
}

/** Barrel `index.ts` for a folder of generated components, sorted by slug */
export function generateLibraryIndex(defs: ComponentDefinition[]): string {
  const sorted = [...defs].sort((a, b) => a.slug.localeCompare(b.slug))
  if (!sorted.length) return '// No components yet\nexport {}\n'
  return [
    '// Generated by Design System Generator; one file per component next to this index.',
    ...sorted.map((d) => { const p = pascalName(d.slug); const f = componentFileBase(d.slug); return `export { ${p} } from './${f}'\nexport type { ${p}Props, ${p}Variant, ${p}Size, ${p}State } from './${f}'` }),
    '',
  ].join('\n')
}
