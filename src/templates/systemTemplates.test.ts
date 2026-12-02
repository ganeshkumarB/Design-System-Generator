import { describe, expect, it } from 'vitest'
import { SYSTEM_TEMPLATES, buildTemplateSystem, templateCategories } from './systemTemplates'
import { auditTheme } from '../components/tokens/contrast'
import { generateComponentTokens } from '../engine/tokens'
import { buildTokenIndex } from '../engine/tokenModel'
import { exportCss, validateCss, exportJson, validateTokensJson } from '../engine/exporters'
import { runAudit } from '../intelligence'

describe('system templates', () => {
  it('ships the ten templates with unique ids', () => {
    expect(SYSTEM_TEMPLATES).toHaveLength(10)
    expect(new Set(SYSTEM_TEMPLATES.map((t) => t.id)).size).toBe(10)
    expect(templateCategories(SYSTEM_TEMPLATES).length).toBeGreaterThan(4)
  })

  it('only overrides component tokens that exist', () => {
    const names = new Set(generateComponentTokens().map((c) => c.name))
    for (const t of SYSTEM_TEMPLATES) for (const k of Object.keys(t.components)) expect(names.has(k), `${t.id}: ${k}`).toBe(true)
  })

  for (const tpl of SYSTEM_TEMPLATES) {
    describe(tpl.name, () => {
      const ds = buildTemplateSystem(tpl)

      it('builds a complete system with light and dark themes', () => {
        expect(ds.name).toBe(tpl.name)
        expect(ds.meta?.templateId).toBe(tpl.id)
        expect(ds.themes.map((t) => t.mode).sort()).toEqual(['dark', 'light'])
        expect(ds.colors.length).toBeGreaterThanOrEqual(7)
        expect(ds.typography.styles.length).toBeGreaterThan(5)
        expect(ds.spacing.length).toBeGreaterThan(8)
        expect(ds.shadows.length).toBeGreaterThan(3)
        expect(ds.guidelines.length).toBeGreaterThan(5)
      })

      it('applies its radius, layout and component configuration', () => {
        expect(ds.radius.find((r) => r.id === 'md')?.value).toBe(tpl.radius[1])
        expect(ds.radius.find((r) => r.id === 'full')?.value).toBe(9999)
        expect(ds.layout.gutter).toBe(tpl.layout.gutter)
        for (const [name, value] of Object.entries(tpl.components)) expect(ds.componentTokens.find((c) => c.name === name)?.value).toBe(value)
      })

      it('resolves every token reference', () => {
        for (const theme of ds.themes) for (const e of buildTokenIndex(ds, theme)) expect(e.resolved, `${e.path} in ${theme.id}`).not.toMatch(/[{}]/)
      })

      it('passes every audited contrast pair in both themes', () => {
        for (const theme of ds.themes) for (const r of auditTheme(ds, theme.id)) expect(r.passes, `${theme.id} ${r.label} ${r.ratio.toFixed(2)}`).toBe(true)
      })

      it('has no critical findings in the design audit', () => {
        expect(runAudit(ds).counts.critical).toBe(0)
      })

      it('exports valid CSS and token JSON', () => {
        expect(validateCss(exportCss(ds)).problems).toEqual([])
        expect(validateTokensJson(exportJson(ds)).problems).toEqual([])
      })
    })
  }

  it('keeps the configuration when the name and colour are customised', () => {
    const tpl = SYSTEM_TEMPLATES[0]
    const ds = buildTemplateSystem(tpl, { name: 'Acme Console', primaryColor: '#b91c1c' })
    expect(ds.name).toBe('Acme Console')
    expect(ds.input.primaryColor).toBe('#b91c1c')
    expect(ds.input.secondaryColor).toBeUndefined()
    expect(ds.radius.find((r) => r.id === 'lg')?.value).toBe(tpl.radius[2])
    for (const theme of ds.themes) for (const r of auditTheme(ds, theme.id)) expect(r.passes, `${theme.id} ${r.label}`).toBe(true)
  })
})
