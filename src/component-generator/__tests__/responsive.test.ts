import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { activeLayers, breakpointsFor, createComponent, createNode, effectiveStyle, mergeResponsive, setNodeStyle, setVariantState, setVariantStyle, validateResponsive, usedLayers } from '../engine'

const ds = createExampleSystem()

describe('responsive engine', () => {
  it('reads md and lg from the system with fallbacks', () => {
    expect(breakpointsFor(ds)).toEqual({ md: 768, lg: 1024 })
    expect(breakpointsFor({ layout: { ...ds.layout, breakpoints: [] } })).toEqual({ md: 768, lg: 1024 })
    expect(breakpointsFor(undefined)).toEqual({ md: 768, lg: 1024 })
  })

  it('activates layers mobile-first', () => {
    const bps = breakpointsFor(ds)
    expect(activeLayers(390, bps)).toEqual(['base'])
    expect(activeLayers(767, bps)).toEqual(['base'])
    expect(activeLayers(768, bps)).toEqual(['base', 'md'])
    expect(activeLayers(1280, bps)).toEqual(['base', 'md', 'lg'])
  })

  it('merges layers so later ones win', () => {
    const style = { base: { gap: '{spacing.2}', direction: 'column' as const }, md: { gap: '{spacing.4}' }, lg: { direction: 'row' as const } }
    expect(mergeResponsive(style, 390)).toEqual({ gap: '{spacing.2}', direction: 'column' })
    expect(mergeResponsive(style, 800)).toEqual({ gap: '{spacing.4}', direction: 'column' })
    expect(mergeResponsive(style, 1280)).toEqual({ gap: '{spacing.4}', direction: 'row' })
    expect(mergeResponsive(undefined, 1280)).toEqual({})
  })

  it('effectiveStyle layers node, variant, size and state in order', () => {
    let def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    const v = def.variants[0].id
    def = setVariantStyle(def, v, 'base', { background: '{color.interactive.neutral}', padding: '0 {spacing.2}' })
    def = setVariantStyle(def, v, 'lg', { background: '{color.interactive.secondary}' })
    def = setVariantState(def, v, 'hover', { background: '{color.interactive.neutral-hover}' })
    def = setNodeStyle(def, def.root.id, 'base', { background: '{color.surface.default}', color: '{color.text.primary}' })
    const ctx = { variantId: v, sizeId: def.defaultSizeId, state: 'default' as const, viewportWidth: 390 }
    const base = effectiveStyle(def, def.root, ctx, ds)
    expect(base.background).toBe('{color.interactive.neutral}')
    expect(base.color).toBe('{color.text.primary}')
    expect(base.padding).toBe('0 {sizing.control-padding-x}')
    expect(effectiveStyle(def, def.root, { ...ctx, viewportWidth: 1280 }, ds).background).toBe('{color.interactive.secondary}')
    expect(effectiveStyle(def, def.root, { ...ctx, state: 'hover' }, ds).background).toBe('{color.interactive.neutral-hover}')
    const disabled = effectiveStyle(def, def.root, { ...ctx, state: 'disabled' }, ds)
    expect(disabled.background).toBe('{color.disabled.bg}')
    expect(disabled.cursor).toBe('not-allowed')
    // Non-root nodes ignore variant and size
    const child = createNode('text', { style: { color: '{color.text.secondary}' } })
    expect(effectiveStyle(def, child, ctx, ds)).toEqual(child.style!.base)
  })

  it('warns about md-only keys and conflicting layout properties, and lists used layers', () => {
    let def = createComponent({ name: 'Grid', category: 'layout', root: createNode('grid') })
    def = setNodeStyle(def, def.root.id, 'md', { padding: '{spacing.4}', direction: 'row' })
    const issues = validateResponsive(def)
    expect(issues.some((i) => i.id.includes('responsive-no-base') && i.path.endsWith('md.padding'))).toBe(true)
    expect(issues.some((i) => i.id.includes('responsive-conflict') && i.path.endsWith('md.direction'))).toBe(true)
    expect(issues.every((i) => i.severity === 'warning' && i.fix?.action === 'fix-responsive')).toBe(true)
    expect(usedLayers(def)).toEqual(['md'])
    expect(validateResponsive(createComponent({ name: 'Plain', category: 'layout', kind: 'stack' }))).toEqual([])
  })
})
