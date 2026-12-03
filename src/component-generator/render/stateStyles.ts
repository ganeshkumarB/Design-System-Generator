/**
 * Scoped stylesheet for the live renderer. Node styles are inline, so real `:hover`, `:focus-visible`
 * and `:active` feedback needs rules that beat them: each state override becomes one `!important`
 * rule scoped to this renderer instance. The values are the same resolved tokens the forced-state
 * preview uses, and the selectors mirror what the code generator emits.
 */
import type { DesignSystem, Theme } from '../../types/designSystem'
import type { ComponentDefinition, ComponentNode, RenderContext, StyleProps } from '../types/component.types'
import { ICON_HOST_KINDS, effectiveStyle, flatten, layerStyle, resolveStyle } from '../engine'

const FIELD_KINDS = ['input', 'textarea', 'select']
const PSEUDO = { hover: ':hover:not(:disabled)', focus: ':focus-visible', active: ':active:not(:disabled)' } as const
const SAFE_ID = /^[\w:.-]+$/
/** Values that could close the rule or the style element are dropped, never escaped */
const UNSAFE_VALUE = /[{}<>;]/

/** Resolved declarations for a node; icon hosts do not take the icon size as their own box */
export function nodeDeclarations(ds: DesignSystem, theme: Theme, node: ComponentNode, style: StyleProps): Record<string, string> {
  const map = resolveStyle(ds, theme, style)
  if (style.iconSize !== undefined && ICON_HOST_KINDS.includes(node.kind)) {
    if (style.width === undefined) delete map.width
    if (style.height === undefined) delete map.height
  }
  return map
}

const block = (selector: string, decls: Record<string, string>, important: boolean): string | null => {
  const body = Object.entries(decls).filter(([, v]) => !UNSAFE_VALUE.test(v)).map(([k, v]) => `${k}: ${v}${important ? ' !important' : ''};`)
  return body.length ? `${selector} { ${body.join(' ')} }` : null
}

/** CSS text for one renderer instance; `scope` is the value of its `data-cg` attribute */
export function buildStateCss(def: ComponentDefinition, ds: DesignSystem, theme: Theme, ctx: Pick<RenderContext, 'variantId' | 'sizeId' | 'state' | 'viewportWidth'>, scope: string): string {
  if (!SAFE_ID.test(scope)) return ''
  const variant = def.variants.find((v) => v.id === ctx.variantId) ?? def.variants.find((v) => v.id === def.defaultVariantId) ?? def.variants[0]
  const rules: string[] = []
  const motion: string[] = []
  for (const node of flatten(def.root)) {
    if (!SAFE_ID.test(node.id)) continue
    const isRoot = node.id === def.root.id
    const target = `[data-cg="${scope}"] [data-node="${node.id}"]${FIELD_KINDS.includes(node.kind) ? ' .cg-control' : ''}`
    const base = effectiveStyle(def, node, ctx, ds)
    if (base.transition) { const r = block(target, { transition: resolveStyle(ds, theme, { transition: base.transition }).transition }, false); if (r) motion.push(r) }
    // A forced state is already inline; pseudo-class rules would fight it
    if (ctx.state !== 'default') continue
    for (const state of ['hover', 'focus', 'active'] as const) {
      const delta = layerStyle(layerStyle({}, node.states?.[state]), isRoot ? variant?.states[state] : undefined)
      if (Object.keys(delta).length === 0) continue
      const decls = nodeDeclarations(ds, theme, node, delta)
      delete decls.transition
      if (state === 'focus' && decls['box-shadow'] && decls['box-shadow'] !== 'none' && decls.outline === undefined) decls.outline = 'none'
      const r = block(`${target}${PSEUDO[state]}`, decls, true)
      if (r) rules.push(r)
    }
  }
  if (motion.length) rules.push(`@media (prefers-reduced-motion: no-preference) { ${motion.join(' ')} }`)
  return rules.join('\n')
}
