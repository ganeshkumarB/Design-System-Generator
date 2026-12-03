/**
 * Validation rules over a component definition and deterministic fixes for them.
 * Issue ids are stable for the same definition so the builder can keep a list in sync.
 *
 * Rules: name-missing, slug-collision, variants-empty, default-variant-missing, default-size-missing,
 * variant-duplicate-name, node-id-duplicate, style-invalid-display, style-invalid-value, token-unresolved,
 * style-invalid-gradient, a11y-missing-label, focus-state-missing, focus-indicator-removed, disabled-state-missing, responsive-* (from responsiveEngine),
 * ref-broken, ref-cycle, interaction-target-unknown, interaction-type-mismatch, prop-bind-unknown.
 */
import type { DesignSystem } from '../../types/designSystem'
import { getTheme } from '../../engine/resolve'
import { resolvePath } from '../../engine/tokenModel'
import { slugify } from '../../utils/id'
import type { ComponentDefinition, ComponentNode, GradientValue, InteractionType, NodeKind, ResponsiveStyle, StateOverrides, StyleProps, ValidationIssue, ValidationResult } from '../types/component.types'
import { DISABLED_STYLE, FOCUS_RING, flatten, hasRefCycle, isInteractiveKind, MAX_REF_DEPTH, removeNode } from './componentComposer'
import { validateResponsive } from './responsiveEngine'
import { knownTokenPaths, nearestTokenPath, refsInValue, replaceRefs } from '../utils/tokenResolver'

const DISPLAYS = ['flex', 'inline-flex', 'grid', 'block', 'inline-block']
/** Kinds whose accessible name must come from somewhere */
const LABELLED_FIELDS: NodeKind[] = ['input', 'textarea', 'select', 'checkbox', 'radio', 'toggle']
const NON_NEGATIVE: Array<keyof StyleProps> = ['padding', 'gap', 'width', 'height', 'minHeight', 'maxWidth', 'borderWidth', 'iconSize']
/** Interaction types with a required target kind */
const TARGET_KINDS: Partial<Record<InteractionType, NodeKind[]>> = {
  'switch-tab': ['tabs'], 'toggle-checked': ['checkbox', 'toggle', 'radio'], 'open-dialog': ['dialog'], 'set-value': ['input', 'textarea', 'select'], 'focus-field': ['input', 'textarea', 'select'],
}

interface StyleSite { path: string; style: StyleProps | undefined; target: 'variant' | 'node' | 'size'; id: string; layer?: string; state?: string }

function styleSites(def: ComponentDefinition): StyleSite[] {
  const sites: StyleSite[] = []
  const addResponsive = (style: Partial<ResponsiveStyle> | undefined, path: string, target: 'variant' | 'node', id: string) => {
    for (const layer of ['base', 'md', 'lg'] as const) if (style?.[layer]) sites.push({ path: `${path}.style.${layer}`, style: style[layer], target, id, layer })
  }
  const addStates = (states: StateOverrides | undefined, path: string, target: 'variant' | 'node', id: string) => {
    for (const [state, style] of Object.entries(states ?? {})) sites.push({ path: `${path}.states.${state}`, style, target, id, state })
  }
  for (const v of def.variants) { addResponsive(v.style, `variants.${v.id}`, 'variant', v.id); addStates(v.states, `variants.${v.id}`, 'variant', v.id) }
  for (const s of def.sizes) sites.push({ path: `sizes.${s.id}.style`, style: s.style, target: 'size', id: s.id })
  for (const n of flatten(def.root)) { addResponsive(n.style, `node.${n.id}`, 'node', n.id); addStates(n.states, `node.${n.id}`, 'node', n.id) }
  return sites
}

const UNITS = ['px', 'rem', 'em', '%', 'vh', 'vw', 'vmin', 'vmax', 'ch', 'ex', 'fr', 'ms', 's', 'deg', 'turn', 'dvh', 'svh', 'lvh']

/** Reasons a literal cannot be CSS: empty, unclosed braces, foreign characters, unbalanced parentheses, unknown units */
function invalidLiteral(value: string): string | null {
  if (value.trim() === '') return 'is empty'
  const opens = (value.match(/\{/g) ?? []).length
  const closes = (value.match(/\}/g) ?? []).length
  if (opens !== closes) return 'has an unclosed token reference'
  const plain = replaceRefs(value, () => '0px')
  if (/[^A-Za-z0-9 .,%#()/*+\-_'"!]/.test(plain)) return `"${value}" contains characters that are not valid in a CSS value`
  if ((plain.match(/\(/g) ?? []).length !== (plain.match(/\)/g) ?? []).length) return `"${value}" has unbalanced parentheses`
  for (const m of plain.matchAll(/(?:^|[\s,(])-?\d*\.?\d+([a-z%]+)/gi)) if (!UNITS.includes(m[1].toLowerCase())) return `"${m[0].trim()}" uses an unknown unit`
  return null
}

function nodeNeedsLabel(n: ComponentNode): string | null {
  const labelled = Boolean(n.a11y?.label?.trim())
  if (n.kind === 'icon-button' && !labelled) return 'Icon-only button has no accessible label; screen readers will announce "button"'
  if (n.kind === 'button' && n.content.iconPlacement === 'only' && !labelled && !n.content.label?.trim()) return 'Icon-only button has no accessible label'
  if (n.kind === 'image' && !n.content.alt?.trim() && !labelled) return 'Image has no alternative text (use alt, or an empty alt for decorative images)'
  if (LABELLED_FIELDS.includes(n.kind) && !n.content.label?.trim() && !labelled) return `${n.kind} has no label; add content.label or an accessible label`
  return null
}

/** Default accessible name used by the `add-label` fix */
export function suggestedLabel(n: ComponentNode): string {
  if (n.content.label?.trim()) return n.content.label.trim()
  if (n.content.title?.trim()) return n.content.title.trim()
  if (n.content.icon) return n.content.icon.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
  if (n.kind === 'image') return 'Image description'
  return n.name ?? 'Label'
}

/** Run every rule. `library` is keyed by component id and may include `def` itself. */
export function validateComponent(def: ComponentDefinition, ds: DesignSystem, library: Record<string, ComponentDefinition> = {}): ValidationResult {
  const issues: ValidationIssue[] = []
  const theme = getTheme(ds)
  const nodes = flatten(def.root)

  if (!def.name || !def.name.trim()) issues.push({ id: 'name-missing', severity: 'error', path: 'name', message: 'The component has no name', fix: { label: 'Name it "Untitled component"', action: 'set-name', payload: { name: 'Untitled component' } } })
  const collision = Object.values(library).find((c) => c.id !== def.id && c.slug === def.slug)
  if (collision) issues.push({ id: 'slug-collision', severity: 'error', path: 'slug', message: `Slug "${def.slug}" is already used by "${collision.name}"`, fix: { label: 'Rename to a unique slug', action: 'set-name', payload: { name: `${def.name} 2` } } })

  if (def.variants.length === 0) issues.push({ id: 'variants-empty', severity: 'error', path: 'variants', message: 'At least one variant is required' })
  else if (!def.variants.some((v) => v.id === def.defaultVariantId)) issues.push({ id: 'default-variant-missing', severity: 'error', path: 'defaultVariantId', message: 'The default variant does not exist' })
  if (def.sizes.length && !def.sizes.some((s) => s.id === def.defaultSizeId)) issues.push({ id: 'default-size-missing', severity: 'error', path: 'defaultSizeId', message: 'The default size does not exist' })

  const seenNames = new Map<string, string>()
  for (const v of def.variants) {
    const key = v.name.trim().toLowerCase()
    const first = seenNames.get(key)
    if (first) issues.push({ id: `variant-duplicate-name:${v.id}`, severity: 'error', path: `variants.${v.id}.name`, message: `Variant name "${v.name}" is already used; names become class names and must be unique`, fix: { label: `Rename to "${v.name} 2"`, action: 'rename-variant', payload: { variantId: v.id, name: `${v.name} 2` } } })
    else seenNames.set(key, v.id)
  }
  const seenIds = new Set<string>()
  for (const n of nodes) {
    if (seenIds.has(n.id)) issues.push({ id: `node-id-duplicate:${n.id}`, severity: 'error', path: `node.${n.id}`, message: `Node id "${n.id}" appears more than once` })
    seenIds.add(n.id)
  }

  // Style values and token references
  let known: string[] | null = null
  for (const site of styleSites(def)) {
    if (!site.style) continue
    for (const [key, raw] of Object.entries(site.style) as Array<[keyof StyleProps, unknown]>) {
      const path = `${site.path}.${key}`
      if (key === 'display' && typeof raw === 'string' && !DISPLAYS.includes(raw)) { issues.push({ id: `style-invalid-display:${path}`, severity: 'error', path, message: `Unknown display value "${raw}"` }); continue }
      if (key === 'gridColumns') { if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 1) issues.push({ id: `style-invalid-value:${path}`, severity: 'error', path, message: 'gridColumns must be a positive number' }); continue }
      if (key === 'wrap' || key === 'typography' || key === 'borderStyle' || key === 'textDecoration' || key === 'textAlign' || key === 'cursor' || key === 'justify' || key === 'align' || key === 'direction') continue
      if (key === 'backgroundGradient') {
        const g = raw as Partial<GradientValue> | null
        const stops = Array.isArray(g?.stops) ? g.stops : []
        if (!g || (g.type !== 'linear' && g.type !== 'radial')) issues.push({ id: `style-invalid-gradient:${path}`, severity: 'error', path, message: 'Gradient type must be linear or radial' })
        if (stops.length < 2) issues.push({ id: `style-invalid-gradient:${path}.stops`, severity: 'error', path, message: 'A gradient needs at least two colour stops' })
        if (g?.angle !== undefined && (typeof g.angle !== 'number' || !Number.isFinite(g.angle))) issues.push({ id: `style-invalid-gradient:${path}.angle`, severity: 'error', path, message: 'Gradient angle must be a number of degrees' })
        stops.forEach((stop, i) => {
          const color = typeof stop?.color === 'string' ? stop.color : ''
          const bad = invalidLiteral(color)
          if (bad) { issues.push({ id: `style-invalid-gradient:${path}.stops.${i}`, severity: 'error', path, message: `Gradient stop ${i + 1} ${bad}` }); return }
          if (stop.position !== undefined && (typeof stop.position !== 'number' || stop.position < 0 || stop.position > 100)) issues.push({ id: `style-invalid-gradient:${path}.stops.${i}.position`, severity: 'error', path, message: `Gradient stop ${i + 1} position must be between 0 and 100` })
          for (const ref of refsInValue(color)) if (!resolvePath(ds, theme, ref)) issues.push({ id: `token-unresolved:${path}.stops.${i}:${ref}`, severity: 'error', path, message: `Token "{${ref}}" in gradient stop ${i + 1} does not exist in "${ds.name}"` })
        })
        continue
      }
      if (typeof raw !== 'string') { issues.push({ id: `style-invalid-value:${path}`, severity: 'error', path, message: `${key} must be a token reference or a CSS literal` }); continue }
      const bad = invalidLiteral(raw)
      if (bad) { issues.push({ id: `style-invalid-value:${path}`, severity: 'error', path, message: `${key} ${bad}` }); continue }
      if (NON_NEGATIVE.includes(key) && /(^|\s)-\d/.test(replaceRefs(raw, () => '0px'))) issues.push({ id: `style-invalid-value:${path}`, severity: 'error', path, message: `${key} cannot be negative` })
      for (const ref of refsInValue(raw)) {
        if (resolvePath(ds, theme, ref)) continue
        known ??= knownTokenPaths(ds)
        const nearest = nearestTokenPath(ref, known)
        issues.push({
          id: `token-unresolved:${path}:${ref}`, severity: 'error', path, message: `Token "{${ref}}" does not exist in "${ds.name}"`,
          fix: nearest ? { label: `Replace with {${nearest}}`, action: 'replace-token', payload: { path, target: site.target, id: site.id, layer: site.layer ?? '', state: site.state ?? '', key, from: ref, to: nearest } } : undefined,
        })
      }
    }
  }

  // Accessible names
  for (const n of nodes) {
    const msg = nodeNeedsLabel(n)
    if (msg) issues.push({ id: `a11y-missing-label:${n.id}`, severity: 'error', path: `node.${n.id}.a11y.label`, message: msg, fix: { label: `Add label "${suggestedLabel(n)}"`, action: 'add-label', payload: { nodeId: n.id, label: suggestedLabel(n) } } })
  }

  // Interactive states
  if (isInteractiveKind(def.root.kind)) {
    const rootFocus = Boolean(def.root.states?.focus)
    const rootDisabled = Boolean(def.root.states?.disabled)
    for (const v of def.variants) {
      if (!v.states.focus && !rootFocus) issues.push({ id: `focus-state-missing:${v.id}`, severity: 'error', path: `variants.${v.id}.states.focus`, message: `Variant "${v.name}" has no focus state; keyboard users cannot see where they are`, fix: { label: 'Add focus ring', action: 'add-focus-state', payload: { variantId: v.id } } })
      if (!v.states.disabled && !rootDisabled && def.states.includes('disabled')) issues.push({ id: `disabled-state-missing:${v.id}`, severity: 'warning', path: `variants.${v.id}.states.disabled`, message: `Variant "${v.name}" has no disabled state; disabled controls will look enabled`, fix: { label: 'Add disabled style', action: 'add-disabled-state', payload: { variantId: v.id } } })
    }
  }

  // A focus override that switches the outline off must put another indicator in its place
  for (const site of styleSites(def)) {
    if (site.state !== 'focus' || !site.style) continue
    const off = (v: string | undefined) => v !== undefined && /^(none|0|0px)$/i.test(v.trim())
    if (!off(site.style.outline)) continue
    const replaced = (site.style.shadow !== undefined && !off(site.style.shadow)) || site.style.borderColor !== undefined
    if (replaced) continue
    issues.push({
      id: `focus-indicator-removed:${site.path}`, severity: 'warning', path: `${site.path}.outline`,
      message: 'The focus state removes the outline without a ring or border change in its place; keyboard users lose track of focus',
      fix: { label: 'Add focus ring', action: 'restore-focus-indicator', payload: { target: site.target, id: site.id } },
    })
  }

  issues.push(...validateResponsive(def))

  // Composition refs
  const refNodes = nodes.filter((n) => n.kind === 'ref')
  const cycle = refNodes.length > 0 && hasRefCycle(def, library)
  for (const n of refNodes) {
    if (!n.refId || !library[n.refId]) issues.push({ id: `ref-broken:${n.id}`, severity: 'error', path: `node.${n.id}.refId`, message: n.refId ? `Referenced component "${n.refId}" is not in the library` : 'Reference node points at no component', fix: { label: 'Remove reference', action: 'remove-ref', payload: { nodeId: n.id } } })
    else if (cycle && (n.refId === def.id || hasRefCycle(library[n.refId], { ...library, [def.id]: def }))) issues.push({ id: `ref-cycle:${n.id}`, severity: 'error', path: `node.${n.id}.refId`, message: `Reference to "${library[n.refId].name}" creates a cycle (compositions nest at most ${MAX_REF_DEPTH} levels)`, fix: { label: 'Remove reference', action: 'remove-ref', payload: { nodeId: n.id } } })
  }

  // Interactions
  const byId = new Map(nodes.map((n) => [n.id, n]))
  for (const n of nodes) {
    for (const ix of n.interactions ?? []) {
      if (ix.type === 'none') continue
      const targetId = ix.target ?? n.id
      const target = byId.get(targetId)
      if (!target) { issues.push({ id: `interaction-target-unknown:${ix.id}`, severity: 'error', path: `node.${n.id}.interactions.${ix.id}.target`, message: `Interaction "${ix.type}" targets unknown node "${targetId}"` }); continue }
      const allowed = TARGET_KINDS[ix.type]
      if (allowed && !allowed.includes(target.kind)) issues.push({ id: `interaction-type-mismatch:${ix.id}`, severity: 'warning', path: `node.${n.id}.interactions.${ix.id}.type`, message: `"${ix.type}" expects a ${allowed.join(' or ')} target, but "${target.name ?? target.kind}" is a ${target.kind}` })
      if ((ix.type === 'open-dropdown' || ix.type === 'expand-collapse') && ix.target && target.id === n.id) issues.push({ id: `interaction-type-mismatch:${ix.id}`, severity: 'warning', path: `node.${n.id}.interactions.${ix.id}.target`, message: `"${ix.type}" should target the panel it shows, not the trigger itself` })
    }
  }

  // Props
  for (const p of def.props) {
    const nodeId = p.bind.split('.')[0]
    if (!byId.has(nodeId)) issues.push({ id: `prop-bind-unknown:${p.name}`, severity: 'warning', path: `props.${p.name}.bind`, message: `Prop "${p.name}" is bound to unknown node "${nodeId}"` })
  }

  const errors = issues.filter((i) => i.severity === 'error').length
  return { issues, errors, warnings: issues.length - errors, valid: errors === 0 }
}

function mapNode(def: ComponentDefinition, nodeId: string, fn: (n: ComponentNode) => ComponentNode): ComponentDefinition {
  const visit = (n: ComponentNode): ComponentNode => (n.id === nodeId ? fn(n) : n.children ? { ...n, children: n.children.map(visit) } : n)
  return { ...def, root: visit(def.root) }
}

function setStateStyle(def: ComponentDefinition, variantId: string, state: keyof StateOverrides, style: StyleProps): ComponentDefinition {
  return { ...def, variants: def.variants.map((v) => (v.id === variantId ? { ...v, states: { ...v.states, [state]: { ...(v.states[state] ?? {}), ...style } } } : v)) }
}

function replaceInStyle(style: StyleProps | undefined, key: string, from: string, to: string): StyleProps | undefined {
  if (!style) return style
  const value = (style as Record<string, unknown>)[key]
  if (typeof value !== 'string') return style
  return { ...style, [key]: replaceRefs(value, (p) => (p === from ? `{${to}}` : `{${p}}`)) }
}

function editResponsiveLayer(style: Partial<ResponsiveStyle> | undefined, layer: string, fn: (s: StyleProps | undefined) => StyleProps | undefined): Partial<ResponsiveStyle> {
  const current = style ?? {}
  const next = fn(current[layer as keyof ResponsiveStyle])
  const out = { ...current } as Partial<ResponsiveStyle>
  if (next === undefined) delete out[layer as keyof ResponsiveStyle]
  else (out as Record<string, StyleProps>)[layer] = next
  if (!out.base) out.base = {}
  return out
}

/** Apply the fix attached to an issue. Unknown or inapplicable fixes return the definition unchanged. */
export function applyFix(def: ComponentDefinition, issue: ValidationIssue, _ds?: DesignSystem): ComponentDefinition {
  const fix = issue.fix
  if (!fix) return def
  const p = fix.payload ?? {}
  const stamp = (d: ComponentDefinition): ComponentDefinition => ({ ...d, updatedAt: new Date().toISOString() })
  switch (fix.action) {
    case 'set-name': {
      const name = (p.name ?? 'Untitled component').trim() || 'Untitled component'
      return stamp({ ...def, name, slug: slugify(name) })
    }
    case 'add-focus-state': return p.variantId ? stamp(setStateStyle(def, p.variantId, 'focus', { shadow: FOCUS_RING })) : def
    case 'restore-focus-indicator': {
      if (!p.id) return def
      if (p.target === 'variant') return stamp(setStateStyle(def, p.id, 'focus', { shadow: FOCUS_RING }))
      return stamp(mapNode(def, p.id, (n) => ({ ...n, states: { ...(n.states ?? {}), focus: { ...(n.states?.focus ?? {}), shadow: FOCUS_RING } } })))
    }
    case 'add-disabled-state': return p.variantId ? stamp(setStateStyle(def, p.variantId, 'disabled', DISABLED_STYLE)) : def
    case 'add-label': {
      if (!p.nodeId) return def
      return stamp(mapNode(def, p.nodeId, (n) => {
        const label = p.label ?? suggestedLabel(n)
        if (n.kind === 'image') return { ...n, content: { ...n.content, alt: label } }
        if (LABELLED_FIELDS.includes(n.kind) && !n.content.label) return { ...n, content: { ...n.content, label } }
        return { ...n, a11y: { ...(n.a11y ?? {}), label } }
      }))
    }
    case 'remove-ref': {
      if (!p.nodeId) return def
      if (p.nodeId === def.root.id) return stamp({ ...def, root: { ...def.root, kind: 'box', refId: undefined, refVariantId: undefined, refSizeId: undefined, children: def.root.children ?? [] } })
      return stamp(removeNode(def, p.nodeId))
    }
    case 'rename-variant': {
      if (!p.variantId) return def
      const taken = def.variants.filter((v) => v.id !== p.variantId).map((v) => v.name.toLowerCase())
      let name = p.name ?? `${def.variants.find((v) => v.id === p.variantId)?.name ?? 'Variant'} 2`
      let n = 2
      const base = name.replace(/ \d+$/, '')
      while (taken.includes(name.toLowerCase())) name = `${base} ${++n}`
      return stamp({ ...def, variants: def.variants.map((v) => (v.id === p.variantId ? { ...v, name } : v)) })
    }
    case 'replace-token': {
      const { target, id, layer, state, key, from, to } = p
      if (!target || !id || !key || !from || !to) return def
      const edit = (s: StyleProps | undefined) => replaceInStyle(s, key, from, to)
      if (target === 'size') return stamp({ ...def, sizes: def.sizes.map((s) => (s.id === id ? { ...s, style: edit(s.style) ?? s.style } : s)) })
      if (target === 'variant') return stamp({ ...def, variants: def.variants.map((v) => (v.id !== id ? v : state ? { ...v, states: { ...v.states, [state]: edit(v.states[state as keyof StateOverrides]) } } : { ...v, style: editResponsiveLayer(v.style, layer || 'base', edit) as ResponsiveStyle })) })
      return stamp(mapNode(def, id, (n) => (state ? { ...n, states: { ...(n.states ?? {}), [state]: edit(n.states?.[state as keyof StateOverrides]) } } : { ...n, style: editResponsiveLayer(n.style, layer || 'base', edit) })))
    }
    case 'fix-responsive': {
      const { target, id, layer, key, mode } = p
      if (!target || !id || !layer || !key) return def
      const apply = (style: Partial<ResponsiveStyle> | undefined): Partial<ResponsiveStyle> => {
        const current = style ?? { base: {} }
        const layerStyle = (current[layer as keyof ResponsiveStyle] ?? {}) as Record<string, unknown>
        if (mode === 'copy-to-base') return { ...current, base: { ...(current.base ?? {}), [key]: layerStyle[key] } as StyleProps }
        const { [key]: _removed, ...rest } = layerStyle
        return editResponsiveLayer(current, layer, () => (Object.keys(rest).length || layer === 'base' ? (rest as StyleProps) : undefined))
      }
      if (target === 'variant') return stamp({ ...def, variants: def.variants.map((v) => (v.id === id ? { ...v, style: apply(v.style) as ResponsiveStyle } : v)) })
      return stamp(mapNode(def, id, (n) => ({ ...n, style: apply(n.style) })))
    }
    default: return def
  }
}

/** Apply every fixable issue in order; the result is re-validated by the caller */
export function applyAllFixes(def: ComponentDefinition, result: ValidationResult, ds: DesignSystem): ComponentDefinition {
  return result.issues.reduce((d, issue) => applyFix(d, issue, ds), def)
}
