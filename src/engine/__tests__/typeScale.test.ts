import { describe, expect, it } from 'vitest'
import { generateTypography } from '../typography'
import { applyPreset, applyScale, editStyle, fontWeights, fontsForSlot, lineHeightPx, presetFor, resetStyle, setStep, typeIssues } from '../typeScale'
import { fontByName } from '../typography'

const size = (t: ReturnType<typeof generateTypography>, id: string) => t.styles.find((s) => s.id === id)!.fontSize
const style = (t: ReturnType<typeof generateTypography>, id: string) => t.styles.find((s) => s.id === id)!

describe('presets from product type and density', () => {
  it('picks product scales for product types and expressive for media', () => {
    expect(presetFor('saas', 'comfortable')).toBe('product-comfortable')
    expect(presetFor('saas', 'compact')).toBe('product-compact')
    expect(presetFor('fintech', 'spacious')).toBe('product-comfortable')
    expect(presetFor('media', 'compact')).toBe('expressive')
  })

  it('gives a comfortable B2B SaaS system product-sized headings', () => {
    const t = generateTypography('neutral-sans', 'modern', 'comfortable', 'saas')
    expect(t.preset).toBe('product-comfortable')
    expect([size(t, 'display'), size(t, 'h1'), size(t, 'h2'), size(t, 'h3'), size(t, 'h4')]).toEqual([40, 32, 28, 24, 20])
    expect(size(t, 'body')).toBe(16)
    expect(size(t, 'caption')).toBe(12)
  })

  it('gives compact systems a 14px base and smaller headings', () => {
    const t = generateTypography('neutral-sans', 'modern', 'compact', 'saas')
    expect(t.baseSize).toBe(14)
    expect(size(t, 'h1')).toBe(28)
    expect(size(t, 'body')).toBe(14)
  })

  it('snaps every generated line box to 4px and passes its own checks', () => {
    for (const density of ['compact', 'comfortable', 'spacious'] as const) {
      const t = generateTypography('neutral-sans', 'modern', density, 'saas')
      for (const s of t.styles) expect(lineHeightPx(s) % 4).toBe(0)
      expect(typeIssues(t)).toEqual([])
    }
  })

  it('keeps the original modular scale when no product type is given', () => {
    const t = generateTypography('neutral-sans', 'modern', 'comfortable')
    expect(t.preset).toBeUndefined()
    expect(size(t, 'h1')).toBe(48)
  })
})

describe('overrides survive the scale', () => {
  const base = generateTypography('neutral-sans', 'modern', 'comfortable', 'saas')

  it('keeps a hand-set size when the preset changes, and marks it', () => {
    const edited = editStyle(base, 'h2', { fontSize: 30 })
    expect(style(edited, 'h2').overrides).toContain('fontSize')
    const compact = applyPreset(edited, 'product-compact')
    expect(size(compact, 'h2')).toBe(30)
    expect(size(compact, 'h1')).toBe(28)
  })

  it('resets one style back to the scale', () => {
    const edited = editStyle(base, 'h2', { fontSize: 30 })
    const reset = resetStyle(edited, 'h2')
    expect(size(reset, 'h2')).toBe(28)
    expect(style(reset, 'h2').overrides).toBeUndefined()
  })

  it('moves the line height with a new size unless it was set by hand', () => {
    const edited = editStyle(base, 'body', { fontSize: 15 })
    expect(lineHeightPx(style(edited, 'body')) % 4).toBe(0)
    const pinned = editStyle(base, 'body', { lineHeight: 1.75 })
    const rescaled = applyScale(pinned, { baseSize: 15 })
    expect(style(rescaled, 'body').lineHeight).toBe(1.75)
  })

  it('moves a style to another step', () => {
    const moved = setStep(base, 'h4', 3)
    expect(size(moved, 'h4')).toBe(24)
    expect(style(moved, 'h4').step).toBe(3)
  })
})

describe('fonts', () => {
  it('reads the weights a font ships', () => {
    expect(fontWeights(fontByName('Space Mono'))).toEqual([400, 700])
    expect(fontWeights(fontByName('System UI'))).toContain(300)
  })

  it('offers only monospace families for the mono slot and no mono for headings', () => {
    expect(fontsForSlot('mono').every((f) => f.category === 'monospace')).toBe(true)
    expect(fontsForSlot('heading').some((f) => f.category === 'monospace')).toBe(false)
    expect(fontsForSlot('body').every((f) => f.category === 'sans-serif')).toBe(true)
  })
})

describe('type checks', () => {
  const base = generateTypography('neutral-sans', 'modern', 'comfortable', 'saas')

  it('flags small reading text, off-grid line boxes, missing weights and flat headings', () => {
    let t = editStyle(base, 'caption', { fontSize: 11 })
    t = editStyle(t, 'body', { lineHeight: 1.55 })
    t = { ...t, mono: fontByName('Space Mono'), styles: t.styles.map((s) => (s.id === 'label' ? { ...s, font: 'mono' as const, fontWeight: 500 } : s)) }
    t = editStyle(t, 'h3', { fontSize: 26 })
    const kinds = typeIssues(t).map((i) => `${i.kind}:${i.styleId ?? ''}`)
    expect(kinds).toContain('small-text:caption')
    expect(kinds).toContain('off-grid:body')
    expect(kinds).toContain('missing-weight:label')
    expect(kinds).toContain('flat-hierarchy:h2')
  })

  it('flags more than four weights', () => {
    const t = editStyle(editStyle(base, 'caption', { fontWeight: 300 }), 'display', { fontWeight: 800 })
    expect(typeIssues(t).some((i) => i.kind === 'too-many-weights')).toBe(true)
  })
})

describe('mobile sizes', () => {
  it('steps product headings down on small screens and leaves body text alone', async () => {
    const { mobileSize } = await import('../typeScale')
    const t = generateTypography('neutral-sans', 'modern', 'comfortable', 'saas')
    const m = (id: string) => mobileSize(t, t.styles.find((s) => s.id === id)!)
    expect(m('h1')).toBe(28)
    expect(m('display')).toBe(32)
    expect(m('body')).toBeUndefined()
  })
})

describe('older systems', () => {
  it('keeps sizes edited before presets existed when a preset is first applied', () => {
    const legacy = generateTypography('neutral-sans', 'modern', 'comfortable')
    const edited = { ...legacy, styles: legacy.styles.map((s) => (s.id === 'h3' ? { ...s, fontSize: 30 } : s)) }
    const next = applyPreset(edited, 'product-comfortable')
    expect(size(next, 'h3')).toBe(30)
    expect(style(next, 'h3').overrides).toEqual(['fontSize'])
    expect(size(next, 'h1')).toBe(32)
    expect(style(next, 'h1').overrides).toBeUndefined()
  })
})
