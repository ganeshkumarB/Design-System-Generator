import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../generator'
import { appTokensJson, exportComponentCss, exportCss, exportJson, exportTailwindV3, exportTailwindV4, validateCss, validateTokensJson, COMPONENT_SOURCE_FILES } from '../exporters'
import { exportSystemJson, parseSystemJson } from '../systemIO'
import { auditAccessibility } from '../a11y'
import { contrastRatio } from '../color'

const ds = createExampleSystem()

describe('CSS export', () => {
  it('is structurally valid and covers every category and theme', () => {
    const css = exportCss(ds)
    expect(validateCss(css).valid).toBe(true)
    expect(css).toContain(':root {')
    expect(css).toContain('[data-theme="dark"] {')
    for (const v of ['--color-primary-500', '--color-text-primary', '--font-heading', '--spacing-4', '--radius-md', '--shadow-md', '--sizing-control-md', '--border-focus', '--opacity-backdrop', '--z-modal', '--breakpoint-md', '--button-radius']) expect(css, v).toContain(v)
    expect(css).toContain('.text-h1 {')
  })
  it('exports a single category on request', () => {
    const css = exportCss(ds, { categories: ['Spacing'] })
    expect(css).toContain('--spacing-4')
    expect(css).not.toContain('--color-primary-500')
    expect(css).not.toContain('[data-theme="dark"] {')
    expect(validateCss(css).valid).toBe(true)
  })
  it('component stylesheet uses exported variable names only', () => {
    const css = exportComponentCss(ds)
    expect(css).not.toContain('--ds-')
    expect(css).toContain('.ds-root')
    expect(validateCss(css).valid).toBe(true)
  })
  it('flags broken CSS', () => {
    expect(validateCss(':root { --a: 1px }').valid).toBe(false)
    expect(validateCss(':root { --a: 1px;').valid).toBe(false)
  })
})

describe('JSON export', () => {
  it('W3C and app formats parse and validate', () => {
    const w3c = validateTokensJson(exportJson(ds))
    expect(w3c.valid, w3c.problems.join('\n')).toBe(true)
    expect(w3c.tokenCount).toBeGreaterThan(100)
    const app = appTokensJson(ds) as { tokens: Array<Record<string, unknown>> }
    expect(app.tokens.every((t) => 'name' in t && 'value' in t && 'type' in t && 'category' in t && 'references' in t)).toBe(true)
    const semantic = app.tokens.find((t) => t.name === 'color.text.primary') as { resolved: Record<string, string> }
    expect(Object.keys(semantic.resolved)).toEqual(ds.themes.map((t) => t.id))
  })
  it('rejects malformed token files', () => {
    expect(validateTokensJson('{').valid).toBe(false)
    expect(validateTokensJson(JSON.stringify({ color: { a: { $value: '#fff' } } })).problems[0]).toMatch(/\$type/)
  })
})

describe('Tailwind export', () => {
  it('v4 uses @theme and references the token variables', () => {
    const css = exportTailwindV4(ds)
    expect(css).toContain('@import "tailwindcss"')
    expect(css).toContain('@theme inline reference {')
    expect(css).toContain('--color-primary-600: var(--color-primary-600);')
    expect(css).toContain('--breakpoint-md: 768px;')
    expect(css).toContain('--text-h1--line-height')
    expect(css).not.toContain('module.exports')
    expect(validateCss(css).valid).toBe(true)
  })
  it('v3 config is valid JavaScript shape', () => {
    const js = exportTailwindV3(ds)
    expect(js).toContain('export default {')
    expect((js.match(/\{/g) ?? []).length).toBe((js.match(/\}/g) ?? []).length)
  })
})

describe('Component sources', () => {
  it('every file builds, is non-empty and uses ds- classes', () => {
    for (const f of COMPONENT_SOURCE_FILES) {
      const code = f.build(ds)
      expect(code.length, f.filename).toBeGreaterThan(200)
      if (f.language === 'tsx') {
        expect(code).toContain("from './cx'")
        expect(code).toMatch(/ds-/)
        expect((code.match(/\{/g) ?? []).length, `${f.filename} braces`).toBe((code.match(/\}/g) ?? []).length)
      }
    }
  })
})

describe('System import/export', () => {
  it('round-trips a system and assigns a new id on collision', () => {
    const text = exportSystemJson(ds)
    const same = parseSystemJson(text)
    expect(same.ok && same.system.id).toBe(ds.id)
    const collided = parseSystemJson(text, { existingIds: [ds.id] })
    expect(collided.ok && collided.system.id !== ds.id).toBe(true)
    expect(collided.ok && collided.system.colors.length).toBe(ds.colors.length)
  })
  it('rejects token files and broken shapes', () => {
    expect(parseSystemJson(exportJson(ds)).ok).toBe(false)
    expect(parseSystemJson('{"name":"x"}').ok).toBe(false)
    expect(parseSystemJson('nope').ok).toBe(false)
  })
})

describe('Accessibility audit', () => {
  it('computes WCAG ratios and the clean example passes its text checks', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1)
    const report = auditAccessibility(ds)
    expect(report.themes).toHaveLength(ds.themes.length)
    const textFails = report.themes.flatMap((t) => t.checks.filter((c) => c.kind === 'text' && c.status === 'fail'))
    expect(textFails, textFails.map((c) => `${c.themeId} ${c.label} ${c.ratio}`).join('\n')).toHaveLength(0)
  })
  it('flags a low-contrast token with a working suggestion', () => {
    const broken = structuredClone(ds)
    broken.themes[0].semantic['text.tertiary'] = 'neutral.300'
    const report = auditAccessibility(broken)
    const check = report.themes[0].checks.find((c) => c.fgToken === 'text.tertiary' && c.bgToken === 'background.canvas')!
    expect(check.status).not.toBe('pass')
    expect(check.suggestion).toBeDefined()
    expect(check.suggestion!.ratio).toBeGreaterThanOrEqual(report.textMinimum)
  })
})
