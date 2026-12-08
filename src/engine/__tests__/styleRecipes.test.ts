import { describe, expect, it } from 'vitest'
import { DEFAULT_INPUT, STYLES, generateDesignSystem } from '../generator'
import { generateComponentTokens } from '../tokens'
import { STYLE_TYPOGRAPHY } from '../typography'
import { semanticColor } from '../resolve'
import { contrastRatio } from '../color'
import type { DesignStyle } from '../../types/designSystem'

const sys = (style: DesignStyle) => generateDesignSystem({ ...DEFAULT_INPUT, style })
const radius = (style: DesignStyle, id: string) => sys(style).radius.find((r) => r.id === id)!.value
const alias = (style: DesignStyle, name: string) => generateComponentTokens(style).find((t) => t.name === name)!.value
const h4Weight = (style: DesignStyle) => sys(style).typography.styles.find((s) => s.id === 'h4')!.fontWeight

describe('style recipes', () => {
  it('gives every style its own control radius', () => {
    const md = STYLES.map((s) => radius(s.id, 'md'))
    expect(new Set(md).size).toBe(STYLES.length)
    expect(radius('editorial', 'md')).toBeLessThan(radius('modern', 'md'))
    expect(radius('playful', 'md')).toBeGreaterThan(radius('modern', 'md'))
  })

  it('keeps the default style unchanged', () => {
    expect(sys('modern').radius.map((r) => r.value)).toEqual([0, 4, 8, 12, 16, 9999])
    expect(generateComponentTokens()).toEqual(generateComponentTokens('modern'))
  })

  it('shapes components per style', () => {
    expect(alias('playful', 'button.radius')).toBe('{radius.full}')
    expect(alias('modern', 'button.radius')).toBe('{radius.md}')
    expect(alias('minimal', 'card.shadow')).toBe('{shadow.xs}')
    expect(alias('bold', 'card.shadow')).toBe('{shadow.md}')
    expect(alias('editorial', 'badge.radius')).toBe('{radius.sm}')
  })

  it('makes bold shadows darker and crisper than minimal ones', () => {
    const md = (style: DesignStyle) => sys(style).shadows.find((s) => s.id === 'md')!.value
    expect(md('bold')).not.toBe(md('minimal'))
    expect(md('playful')).toMatch(/0 6.4px 12px/)
  })

  it('moves heading weight with the style', () => {
    expect(h4Weight('bold')).toBeGreaterThan(h4Weight('modern'))
    expect(h4Weight('editorial')).toBeLessThan(h4Weight('modern'))
  })

  it('suggests a typeface pairing per style, with the default pairing for the default style', () => {
    expect(STYLE_TYPOGRAPHY[DEFAULT_INPUT.style]).toBe(DEFAULT_INPUT.typography)
    expect(STYLE_TYPOGRAPHY.editorial).toBe('editorial-serif')
  })

  it('aliases only paths that exist', () => {
    for (const s of STYLES) {
      const ds = sys(s.id)
      for (const t of ds.componentTokens) {
        const [group, id] = t.value.replace(/[{}]/g, '').split('.')
        const pool = group === 'radius' ? ds.radius : group === 'shadow' ? ds.shadows : group === 'sizing' ? ds.sizing : group === 'border' ? ds.borders : group === 'spacing' ? ds.spacing.map((x) => ({ id: x.name })) : null
        if (pool) expect(pool.some((x) => x.id === id), `${s.id} ${t.name} → ${t.value}`).toBe(true)
      }
    }
  })
  it('treats surfaces differently per style', () => {
    const canvas = (style: DesignStyle) => sys(style).themes[0].semantic['background.canvas']
    expect(canvas('minimal')).toBe('#ffffff')
    expect(canvas('playful')).toMatch(/^primary\./)
    expect(new Set(STYLES.map((s) => canvas(s.id))).size).toBeGreaterThanOrEqual(4)
  })

  it('keeps text readable on every style surface in both themes', () => {
    for (const s of STYLES) {
      const ds = sys(s.id)
      for (const t of ds.themes) {
        for (const text of ['text.primary', 'text.secondary', 'text.tertiary']) {
          for (const bg of ['background.canvas', 'background.subtle', 'surface.default']) {
            const ratio = contrastRatio(semanticColor(ds, text, t.id), semanticColor(ds, bg, t.id))
            expect(ratio, `${s.id} ${t.id} ${text} on ${bg}`).toBeGreaterThanOrEqual(4.5)
          }
        }
      }
    }
  })
})
