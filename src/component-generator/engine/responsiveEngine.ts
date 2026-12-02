/**
 * Mobile-first responsive layers. `base` always applies; `md` and `lg` apply
 * from the matching `ds.layout.breakpoints` width upwards and override earlier layers.
 */
import type { DesignSystem } from '../../types/designSystem'
import type { Breakpoint, ComponentDefinition, ComponentNode, RenderContext, ResponsiveStyle, StateName, StyleProps, ValidationIssue, VariantDef } from '../types/component.types'

export interface Breakpoints { md: number; lg: number }

export const DEFAULT_BREAKPOINTS: Breakpoints = { md: 768, lg: 1024 }

/** `md` and `lg` widths from the system's breakpoints, falling back to 768/1024 */
export function breakpointsFor(ds: Pick<DesignSystem, 'layout'> | undefined): Breakpoints {
  const find = (name: string) => ds?.layout?.breakpoints?.find((b) => b.name === name)?.value
  return { md: find('md') ?? DEFAULT_BREAKPOINTS.md, lg: find('lg') ?? DEFAULT_BREAKPOINTS.lg }
}

/** Layers that apply at a viewport width, in application order */
export function activeLayers(width: number, bps: Breakpoints = DEFAULT_BREAKPOINTS): Breakpoint[] {
  const layers: Breakpoint[] = ['base']
  if (width >= bps.md) layers.push('md')
  if (width >= bps.lg) layers.push('lg')
  return layers
}

/** Flatten a responsive style for one width; later layers override earlier ones */
export function mergeResponsive(style: Partial<ResponsiveStyle> | undefined, width: number, bps: Breakpoints = DEFAULT_BREAKPOINTS): StyleProps {
  if (!style) return {}
  let out: StyleProps = {}
  for (const layer of activeLayers(width, bps)) out = { ...out, ...(style[layer] ?? {}) }
  return out
}

const pickVariant = (def: ComponentDefinition, id: string): VariantDef | undefined => def.variants.find((v) => v.id === id) ?? def.variants.find((v) => v.id === def.defaultVariantId) ?? def.variants[0]

/**
 * Style a node renders with in a preview context. Order, later wins:
 * node base style → (root only) variant style → (root only) size style → node state → (root only) variant state.
 * The variant owns the root's look, so its values beat the root node's own defaults in every layer;
 * child nodes only ever see their own style and states. Every non-default state applies on top of
 * the default look, so `disabled` never inherits `hover` values.
 */
export function effectiveStyle(def: ComponentDefinition, node: ComponentNode, ctx: Pick<RenderContext, 'variantId' | 'sizeId' | 'state' | 'viewportWidth'>, ds?: DesignSystem): StyleProps {
  const bps = breakpointsFor(ds)
  const isRoot = node.id === def.root.id
  let style: StyleProps = mergeResponsive(node.style, ctx.viewportWidth, bps)
  const state: StateName = ctx.state
  if (isRoot) {
    const variant = pickVariant(def, ctx.variantId)
    const size = def.sizes.find((s) => s.id === ctx.sizeId) ?? def.sizes.find((s) => s.id === def.defaultSizeId)
    if (variant) style = { ...style, ...mergeResponsive(variant.style, ctx.viewportWidth, bps) }
    if (size) style = { ...style, ...size.style }
    if (state !== 'default' && node.states?.[state]) style = { ...style, ...node.states[state] }
    if (state !== 'default' && variant?.states[state]) style = { ...style, ...variant.states[state] }
    return style
  }
  if (state !== 'default' && node.states?.[state]) style = { ...style, ...node.states[state] }
  return style
}

const STYLE_KEYS = (s: StyleProps | undefined) => Object.keys(s ?? {}) as Array<keyof StyleProps>

function checkResponsive(style: Partial<ResponsiveStyle> | undefined, path: string, target: 'variant' | 'node', id: string, out: ValidationIssue[]) {
  if (!style) return
  const base = style.base ?? {}
  for (const layer of ['md', 'lg'] as const) {
    const layerStyle = style[layer]
    if (!layerStyle) continue
    for (const key of STYLE_KEYS(layerStyle)) {
      if (base[key] !== undefined) continue
      out.push({
        id: `responsive-no-base:${path}.${layer}.${key}`, severity: 'warning', path: `${path}.${layer}.${key}`,
        message: `"${key}" is set for ${layer} only; without a base value smaller viewports keep the browser default`,
        fix: { label: `Copy ${layer} value to base`, action: 'fix-responsive', payload: { target, id, layer, key, mode: 'copy-to-base' } },
      })
    }
  }
  for (const layer of ['base', 'md', 'lg'] as const) {
    const s = style[layer]
    if (!s) continue
    const display = s.display ?? (layer === 'base' ? undefined : base.display)
    if (display === 'grid' && s.direction !== undefined) {
      out.push({ id: `responsive-conflict:${path}.${layer}.direction`, severity: 'warning', path: `${path}.${layer}.direction`, message: 'flex-direction has no effect on a grid container', fix: { label: 'Remove direction', action: 'fix-responsive', payload: { target, id, layer, key: 'direction', mode: 'remove' } } })
    }
    if (display !== undefined && display !== 'grid' && s.gridColumns !== undefined) {
      out.push({ id: `responsive-conflict:${path}.${layer}.gridColumns`, severity: 'warning', path: `${path}.${layer}.gridColumns`, message: 'gridColumns only applies when display is grid', fix: { label: 'Remove gridColumns', action: 'fix-responsive', payload: { target, id, layer, key: 'gridColumns', mode: 'remove' } } })
    }
    if (display !== undefined && !display.includes('flex') && s.wrap !== undefined) {
      out.push({ id: `responsive-conflict:${path}.${layer}.wrap`, severity: 'warning', path: `${path}.${layer}.wrap`, message: 'wrap only applies to flex containers', fix: { label: 'Remove wrap', action: 'fix-responsive', payload: { target, id, layer, key: 'wrap', mode: 'remove' } } })
    }
  }
}

function walk(node: ComponentNode, out: ValidationIssue[]) {
  checkResponsive(node.style, `node.${node.id}.style`, 'node', node.id, out)
  for (const c of node.children ?? []) walk(c, out)
}

/** Warnings for responsive layers without base values and for conflicting layout properties */
export function validateResponsive(def: ComponentDefinition): ValidationIssue[] {
  const out: ValidationIssue[] = []
  for (const v of def.variants) checkResponsive(v.style, `variants.${v.id}.style`, 'variant', v.id, out)
  walk(def.root, out)
  return out
}

/** Layers a definition actually uses beyond base, for `@media` generation */
export function usedLayers(def: ComponentDefinition): Array<Exclude<Breakpoint, 'base'>> {
  const used = new Set<Exclude<Breakpoint, 'base'>>()
  const check = (s: Partial<ResponsiveStyle> | undefined) => {
    if (s?.md && Object.keys(s.md).length) used.add('md')
    if (s?.lg && Object.keys(s.lg).length) used.add('lg')
  }
  for (const v of def.variants) check(v.style)
  const visit = (n: ComponentNode) => { check(n.style); for (const c of n.children ?? []) visit(c) }
  visit(def.root)
  return (['md', 'lg'] as const).filter((l) => used.has(l))
}
