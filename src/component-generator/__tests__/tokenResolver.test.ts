import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { getTheme, semanticColor } from '../../engine/resolve'
import { createComponent, isTokenRef, missingTokenRefs, nearestTokenPath, refPath, replaceRefs, resolveStyle, resolveTokenValue, setVariantStyle, styleToCssDeclarations, tokenRefsIn, tokenToCssVar, knownTokenPaths } from '../engine'

const ds = createExampleSystem()
const theme = getTheme(ds)

describe('token references', () => {
  it('recognises whole-string refs only', () => {
    expect(isTokenRef('{color.interactive.primary}')).toBe(true)
    expect(isTokenRef(' {spacing.4} ')).toBe(true)
    expect(isTokenRef('0 {spacing.4}')).toBe(false)
    expect(isTokenRef('#fff')).toBe(false)
    expect(refPath('{radius.md}')).toBe('radius.md')
    expect(refPath('12px')).toBeNull()
  })

  it('maps refs to CSS variables, including embedded ones', () => {
    expect(tokenToCssVar('{color.interactive.primary}')).toBe('var(--color-interactive-primary)')
    expect(tokenToCssVar('{spacing.4}')).toBe('var(--spacing-4)')
    expect(tokenToCssVar('{text.body.size}')).toBe('var(--text-body-size)')
    expect(tokenToCssVar('{spacing.3} {spacing.4}')).toBe('var(--spacing-3) var(--spacing-4)')
    expect(tokenToCssVar('0 0 0 2px {color.focus.ring-offset}, 0 0 0 4px {color.focus.ring}')).toBe('0 0 0 2px var(--color-focus-ring-offset), 0 0 0 4px var(--color-focus-ring)')
    expect(tokenToCssVar('100%')).toBe('100%')
    expect(replaceRefs('{a.b} and {c.d}', (p) => p.toUpperCase())).toBe('A.B and C.D')
  })

  it('resolves refs to theme values and leaves unknown ones in place', () => {
    const primary = semanticColor(ds, 'interactive.primary')
    expect(primary).toMatch(/^#[0-9a-f]{6}$/i)
    expect(resolveTokenValue(ds, theme, '{color.interactive.primary}')).toBe(primary)
    expect(resolveTokenValue(ds, theme, '{spacing.4}')).toBe('16px')
    expect(resolveTokenValue(ds, theme, 'calc({sizing.control-sm} - 4px)')).toBe(`calc(${ds.sizing.find((s) => s.id === 'control-sm')!.value}px - 4px)`)
    expect(resolveTokenValue(ds, theme, '{button.radius}')).toBe(`${ds.radius.find((r) => r.id === 'md')!.value}px`)
    expect(resolveTokenValue(ds, theme, '{color.nope.missing}')).toBe('{color.nope.missing}')
    expect(resolveTokenValue(ds, theme, 'transparent')).toBe('transparent')
  })
})

describe('resolveStyle and styleToCssDeclarations', () => {
  it('expands typography, layout shorthands and resolved tokens', () => {
    const css = resolveStyle(ds, theme, { typography: 'label', display: 'flex', direction: 'row', justify: 'start', align: 'center', wrap: true, gap: '{spacing.2}', padding: '{spacing.3} {spacing.4}', radius: '{radius.md}', shadow: '{shadow.sm}', borderWidth: '{border.default}', borderColor: '{color.border.default}', gridColumns: 3, iconSize: '{sizing.icon-md}', fontWeight: '{text.h3.weight}' })
    const label = ds.typography.styles.find((s) => s.id === 'label')!
    expect(css['font-family']).toBe(ds.typography.body.stack)
    expect(css['font-size']).toBe(`${label.fontSize}px`)
    expect(css['font-weight']).toBe(String(ds.typography.styles.find((s) => s.id === 'h3')!.fontWeight))
    expect(css['line-height']).toBe(String(label.lineHeight))
    expect(css['letter-spacing']).toBe(`${label.letterSpacing}em`)
    expect(css.display).toBe('flex')
    expect(css['flex-direction']).toBe('row')
    expect(css['justify-content']).toBe('flex-start')
    expect(css['align-items']).toBe('center')
    expect(css['flex-wrap']).toBe('wrap')
    expect(css.gap).toBe('8px')
    expect(css.padding).toBe('12px 16px')
    expect(css['border-radius']).toBe(`${ds.radius.find((r) => r.id === 'md')!.value}px`)
    expect(css['box-shadow']).toBe(ds.shadows.find((s) => s.id === 'sm')!.value)
    expect(css['border-width']).toBe('1px')
    expect(css['border-style']).toBe('solid')
    expect(css['border-color']).toBe(semanticColor(ds, 'border.default'))
    expect(css['grid-template-columns']).toBe('repeat(3, minmax(0, 1fr))')
    expect(css.width).toBe('20px')
    expect(css.height).toBe('20px')
  })

  it('emits var() references for generated CSS', () => {
    const css = styleToCssDeclarations({ background: '{color.interactive.primary}', typography: 'h2', padding: '0 {spacing.4}', justify: 'space-between' }, { vars: true, ds })
    expect(css.background).toBe('var(--color-interactive-primary)')
    expect(css['font-family']).toBe('var(--font-heading)')
    expect(css['font-size']).toBe('var(--text-h2-size)')
    expect(css.padding).toBe('0 var(--spacing-4)')
    expect(css['justify-content']).toBe('space-between')
    expect(styleToCssDeclarations({ typography: 'body' }, { vars: true })['font-family']).toBe('var(--font-body)')
  })

  it('collects distinct refs across a definition and finds missing ones', () => {
    let def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    def = setVariantStyle(def, def.variants[0].id, 'base', { background: '{color.interactive.primary}', borderColor: '{color.brand.missing}' })
    const refs = tokenRefsIn(def)
    expect(refs).toContain('color.interactive.primary')
    expect(refs).toContain('color.focus.ring')
    expect(refs).toContain('sizing.control-sm')
    expect(new Set(refs).size).toBe(refs.length)
    expect(missingTokenRefs(def, ds)).toEqual(['color.brand.missing'])
    expect(knownTokenPaths(ds)).toContain('color.interactive.primary')
    expect(nearestTokenPath('color.interactive.primry', knownTokenPaths(ds))).toBe('color.interactive.primary')
    expect(nearestTokenPath('spacing.44', knownTokenPaths(ds))).toMatch(/^spacing\./)
  })
})
