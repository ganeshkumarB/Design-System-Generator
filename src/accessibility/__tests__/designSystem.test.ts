import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { auditAccessibility } from '../../engine/a11y'
import type { DesignSystem } from '../../types/designSystem'
import { designSystemFindings, CATEGORIES, WCAG_CRITERIA, wcag, findWcag, compareCriterionIds } from '..'

const ds = createExampleSystem()
const light = ds.themes.find((t) => t.mode === 'light')!
const withSemantic = (token: string, value: string): DesignSystem => ({ ...ds, themes: ds.themes.map((t) => (t.id === light.id ? { ...t, semantic: { ...t.semantic, [token]: value } } : t)) })

describe('WCAG table', () => {
  it('has the criteria the workspace cites, with the right level', () => {
    expect(wcag('1.4.3')).toEqual({ id: '1.4.3', name: 'Contrast (Minimum)', level: 'AA' })
    expect(wcag('2.4.11').name).toBe('Focus Not Obscured (Minimum)')
    expect(wcag('2.5.8')).toMatchObject({ name: 'Target Size (Minimum)', level: 'AA' })
    expect(wcag('4.1.2').level).toBe('A')
    expect(wcag('2.4.13').level).toBe('AAA')
  })
  it('has no removed or invented criteria', () => {
    expect(findWcag('4.1.1')).toBeNull()
    expect(findWcag('9.9.9')).toBeNull()
    expect(() => wcag('9.9.9')).toThrow()
    expect(new Set(WCAG_CRITERIA.map((c) => c.id)).size).toBe(WCAG_CRITERIA.length)
  })
  it('orders ids numerically', () => {
    expect(compareCriterionIds('1.4.3', '1.4.10')).toBeLessThan(0)
    expect(WCAG_CRITERIA.findIndex((c) => c.id === '1.4.3')).toBeLessThan(WCAG_CRITERIA.findIndex((c) => c.id === '1.4.10'))
  })
  it('has exactly the ten categories', () => {
    expect(CATEGORIES.map((c) => c.name)).toEqual(['Color contrast', 'Keyboard navigation', 'Focus visibility', 'Accessible names', 'Form labels', 'Dialog semantics', 'Heading hierarchy', 'Interactive semantics', 'Image alternative text', 'Error messaging'])
  })
})

describe('designSystemFindings', () => {
  const report = auditAccessibility(ds)
  const findings = designSystemFindings(ds, report)

  it('maps every engine check except the hover-feedback one, with unique ids', () => {
    const engine = report.themes.flatMap((t) => t.checks).filter((c) => !c.label.includes('primary-hover equals'))
    const themed = findings.filter((f) => f.affected.themeId)
    expect(themed.length).toBe(engine.length)
    expect(new Set(findings.map((f) => f.id)).size).toBe(findings.length)
    expect(findings.every((f) => f.source === 'design-system')).toBe(true)
  })

  it('keeps the engine outcome for text pairs and records passes', () => {
    const pass = report.themes[0].checks.find((c) => c.kind === 'text' && c.status === 'pass')!
    const f = findings.find((x) => x.id === `ds:${report.themes[0].themeId}:text:${pass.fgToken}|${pass.bgToken}`)!
    expect(f.outcome).toBe('pass')
    expect(f.category).toBe('color-contrast')
    expect(f.wcag.id).toBe('1.4.3')
    expect(f.contrast).toEqual({ fg: pass.fg, bg: pass.bg, ratio: pass.ratio, required: 4.5 })
    expect(f.suggestion).toBeUndefined()
  })

  it('reports a failing text pair with the engine fix, before and after values', () => {
    const broken = withSemantic('text.primary', 'neutral.200')
    const f = designSystemFindings(broken).find((x) => x.id === `ds:${light.id}:text:text.primary|surface.default`)!
    expect(f.outcome).toBe('failure')
    expect(f.fix).toBeDefined()
    expect(f.fix!.token).toBe('text.primary')
    expect(f.fix!.before).toBe('neutral.200')
    expect(f.fix!.ratio).toBeGreaterThanOrEqual(4.5)
    expect(f.fix!.beforeRatio).toBeLessThan(3)
    expect(f.fix!.against).toBe('surface.default')
    expect(f.fix!.themeId).toBe(light.id)
    expect(f.affected.href).toBe('#/tokens?t=color.text.primary')
  })

  it('cites 1.4.6 when the system targets AAA', () => {
    const aaa = { ...ds, input: { ...ds.input, accessibility: 'aaa' as const } }
    const f = designSystemFindings(aaa).find((x) => x.rule === 'ds-text-contrast')!
    expect(f.wcag).toMatchObject({ id: '1.4.6', level: 'AAA' })
  })

  it('maps focus ring checks to Focus visibility', () => {
    const ring = findings.filter((f) => f.rule === 'ds-focus-ring-contrast')
    expect(ring.length).toBeGreaterThan(0)
    expect(ring.every((f) => f.category === 'focus-visibility' && f.wcag.id === '1.4.11' && f.alsoWcag?.[0].id === '2.4.7')).toBe(true)
    const failing = designSystemFindings(withSemantic('focus.ring', light.semantic['surface.default'])).find((x) => x.id === `ds:${light.id}:focus:focus.ring|surface.default`)!
    expect(failing.outcome).toBe('failure')
  })

  it('never fails disabled pairs and marks them advisory', () => {
    const faint = withSemantic('disabled.text', light.semantic['disabled.bg'])
    const f = designSystemFindings(faint).find((x) => x.id === `ds:${light.id}:disabled:disabled.text|disabled.bg`)!
    expect(f.outcome).toBe('warning')
    expect(f.advisory).toBe(true)
    expect(f.explanation).toMatch(/exempts/)
    expect(designSystemFindings(ds).filter((x) => x.rule === 'ds-disabled-contrast').every((x) => x.outcome !== 'failure' && x.advisory)).toBe(true)
  })

  it('keeps decorative borders advisory (no floor)', () => {
    const f = designSystemFindings(withSemantic('border.default', light.semantic['surface.default'])).find((x) => x.id === `ds:${light.id}:ui:border.default|surface.default`)!
    expect(f.outcome).toBe('warning')
    expect(f.advisory).toBe(true)
  })

  it('caps status hue checks at warning', () => {
    const same = withSemantic('feedback.warning', light.semantic['feedback.error'])
    const hue = designSystemFindings(same).filter((x) => x.rule === 'ds-status-hue' && x.affected.themeId === light.id)
    expect(hue.length).toBeGreaterThan(0)
    expect(hue.every((x) => x.outcome === 'warning' && x.advisory && x.wcag.id === '1.4.1')).toBe(true)
  })

  it('checks the focus ring width token', () => {
    expect(findings.find((f) => f.rule === 'ds-focus-ring-width')).toMatchObject({ outcome: 'pass', category: 'focus-visibility' })
    const thin = { ...ds, borders: ds.borders.map((b) => (b.id === 'focus' ? { ...b, value: 1 } : b)) }
    expect(designSystemFindings(thin).find((f) => f.rule === 'ds-focus-ring-width')).toMatchObject({ outcome: 'warning', advisory: true })
    const none = { ...ds, borders: ds.borders.map((b) => (b.id === 'focus' ? { ...b, value: 0 } : b)) }
    expect(designSystemFindings(none).find((f) => f.rule === 'ds-focus-ring-width')!.outcome).toBe('failure')
  })

  it('checks control heights against 24px and ignores padding and gap tokens', () => {
    const size = findings.filter((f) => f.rule === 'ds-target-size')
    expect(size.map((f) => f.affected.label).sort()).toEqual(['sizing.control-lg', 'sizing.control-md', 'sizing.control-sm', 'sizing.touch-target'])
    expect(size.every((f) => f.outcome === 'pass' && f.wcag.id === '2.5.8')).toBe(true)
    const small = { ...ds, sizing: ds.sizing.map((s) => (s.id === 'control-sm' ? { ...s, value: 20 } : s)) }
    const f = designSystemFindings(small).find((x) => x.id === 'ds:token:target-size:control-sm')!
    expect(f.outcome).toBe('warning')
    expect(f.affected.href).toBe('#/tokens?t=sizing.control-sm')
  })
})
