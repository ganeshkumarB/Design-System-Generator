import { describe, expect, it } from 'vitest'
import { completeShadowScale, shadowStrength } from '../shadowScale'
import { generateShadows } from '../tokens'

const generated = generateShadows('#000000', 'modern')
const ids = (r: ReturnType<typeof completeShadowScale>) => r.tokens.map((t) => `${t.id}${t.generated ? '*' : ''}`)

describe('shadow scale completion', () => {
  it('orders shadows by visual weight', () => {
    expect(shadowStrength('0 1px 2px rgba(0,0,0,.1)')).toBeLessThan(shadowStrength('0 10px 20px rgba(0,0,0,.1)'))
    expect(shadowStrength('none')).toBe(0)
  })

  it('generates every step when the code has no shadows', () => {
    expect(ids(completeShadowScale([], generated))).toEqual(['xs*', 'sm*', 'md*', 'lg*', 'xl*'])
  })

  it('places a few found shadows on the closest steps, in order, and generates the rest', () => {
    const r = completeShadowScale([{ value: '0 12px 24px rgba(0,0,0,.15)', count: 2 }, { value: '0 1px 2px rgba(0,0,0,.08)', count: 5 }], generated)
    expect(r.placed).toEqual({ xs: '0 1px 2px rgba(0,0,0,.08)', lg: '0 12px 24px rgba(0,0,0,.15)' })
    expect(ids(r)).toEqual(['xs', 'sm*', 'md*', 'lg', 'xl*'])
  })

  it('merges the same shadow written two ways and ignores variables and none', () => {
    const r = completeShadowScale([{ value: '0 1px 2px #0000001a', count: 1 }, { value: '0 1px 2px rgba(0, 0, 0, 0.1)', count: 1 }, { value: 'var(--shadow)', count: 4 }, { value: 'none', count: 9 }], generated)
    expect(Object.keys(r.placed)).toHaveLength(1)
  })

  it('spreads more than four shadows across the scale and reports the rest', () => {
    const found = [1, 2, 4, 6, 10, 16].map((y) => ({ value: `0 ${y}px ${y * 2}px rgba(0,0,0,.1)`, count: 1 }))
    const r = completeShadowScale(found, generated)
    expect(ids(r)).toEqual(['xs', 'sm', 'md', 'lg', 'xl*'])
    expect(r.placed.xs).toContain('1px')
    expect(r.placed.lg).toContain('16px')
    expect(r.dropped).toHaveLength(2)
  })
})
