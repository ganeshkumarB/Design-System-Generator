import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { validateTokensJson } from '../../engine/exporters'
import { defaultExportOptions, exportTokens, previewTree, FORMAT_INFO } from '../export/figmaTokenExporter'
import { exportW3c } from '../export/w3cTokenExporter'
import { exportTokensStudio, parseShadowLayer, shadowToTokensStudio } from '../export/tokensStudioExporter'

const ds = createExampleSystem()
const opts = defaultExportOptions(ds)

describe('W3C export', () => {
  it('validates with the app validator and covers every group', () => {
    const res = exportW3c(ds, opts)
    const v = validateTokensJson(res.content)
    expect(v.valid, v.problems.join('\n')).toBe(true)
    expect(v.tokenCount).toBe(res.tokenCount)
    const json = JSON.parse(res.content)
    expect(json.color.primary['500'].$value).toBe(ds.colors[0].scale['500'])
    expect(json.theme.light.text.primary.$value).toMatch(/^\{color\.neutral\.\d+\}$/)
    expect(json.theme.dark).toBeDefined()
    expect(json.sizing['control-md'].$value).toBe('40px')
    expect(json.opacity.disabled.$value).toBe(0.5)
    expect(json.z.modal.$value).toBe(1300)
    expect(json.button.radius.$value).toBe('{radius.md}')
    expect(res.limitations.length).toBeGreaterThan(0)
  })
  it('respects the category and theme filters', () => {
    const res = exportW3c(ds, { ...opts, categories: ['Spacing', 'Radius'], themeIds: [] })
    const json = JSON.parse(res.content)
    expect(Object.keys(json).filter((k) => !k.startsWith('$')).sort()).toEqual(['radius', 'spacing'])
    const colors = exportW3c(ds, { ...opts, categories: ['Colors'], themeIds: [] })
    expect(Object.keys(JSON.parse(colors.content).theme)).toEqual(['light'])
    const layout = exportW3c(ds, { ...opts, categories: ['Breakpoints'] })
    expect(Object.keys(JSON.parse(layout.content).layout)).toEqual(['breakpoint'])
  })
  it('renames groups and rewrites aliases to match', () => {
    const res = exportW3c(ds, { ...opts, groupNames: { color: 'colour', radius: 'corner' } })
    const json = JSON.parse(res.content)
    expect(json.color).toBeUndefined()
    expect(json.colour.primary['500']).toBeDefined()
    expect(json.theme.light.text.primary.$value).toMatch(/^\{colour\.neutral\.\d+\}$/)
    expect(json.button.radius.$value).toBe('{corner.md}')
    expect(validateTokensJson(res.content).valid).toBe(true)
  })
})

describe('Tokens Studio export', () => {
  const res = exportTokensStudio(ds, opts)
  const json = JSON.parse(res.content)
  it('has a global set and one set per theme with aliases', () => {
    expect(Object.keys(json)).toEqual(expect.arrayContaining(['global', 'theme-light', 'theme-dark', '$themes', '$metadata']))
    expect(json.global.color.primary['500']).toEqual({ value: ds.colors[0].scale['500'], type: 'color' })
    expect(json['theme-light'].color.text.primary.value).toMatch(/^\{color\.neutral\.\d+\}$/)
    expect(json['theme-light'].color.text.primary.type).toBe('color')
    expect(json.global.button.radius.value).toBe('{radius.md}')
    expect(json.$themes).toHaveLength(2)
    expect(json.$themes[0].selectedTokenSets).toEqual({ global: 'source', 'theme-light': 'enabled' })
    expect(json.$metadata.tokenSetOrder).toEqual(['global', 'theme-light', 'theme-dark'])
  })
  it('parses shadows into layer objects', () => {
    expect(parseShadowLayer('0 1px 2px 0 rgba(15, 15, 18, 0.05)')).toEqual({ x: '0px', y: '1px', blur: '2px', spread: '0px', color: 'rgba(15, 15, 18, 0.05)', type: 'dropShadow' })
    expect(parseShadowLayer('inset 0 2px 4px #000')).toMatchObject({ type: 'innerShadow', color: '#000', blur: '4px' })
    const multi = shadowToTokensStudio(ds.shadows[1].value)
    expect(Array.isArray(multi)).toBe(true)
    expect(json.global.shadow.xs.type).toBe('boxShadow')
    expect(json.global.shadow.xs.value).toMatchObject({ type: 'dropShadow' })
    expect(json.global.shadow.sm.value).toHaveLength(2)
  })
  it('emits typography composites and omits themes config on request', () => {
    expect(json.global.typography.h1.type).toBe('typography')
    expect(json.global.typography.h1.value.fontSize).toBe('{text.h1.size}')
    expect(json.global.z.modal.type).toBe('other')
    const bare = JSON.parse(exportTokensStudio(ds, { ...opts, includeThemesConfig: false }).content)
    expect(bare.$themes).toBeUndefined()
  })
})

describe('exportTokens dispatcher', () => {
  it('dispatches on format and filters the app formats', () => {
    for (const format of Object.keys(FORMAT_INFO) as Array<keyof typeof FORMAT_INFO>) {
      const res = exportTokens(ds, { ...opts, format })
      expect(res.format).toBe(format)
      expect(res.content.length).toBeGreaterThan(50)
      expect(res.tokenCount).toBeGreaterThan(0)
    }
    const json = exportTokens(ds, { ...opts, format: 'json', categories: ['Spacing'], themeIds: [] })
    const parsed = JSON.parse(json.content)
    expect(parsed.tokens.every((t: { category: string }) => t.category === 'Spacing')).toBe(true)
    expect(parsed.themes).toHaveLength(1)
    const css = exportTokens(ds, { ...opts, format: 'css', categories: ['Spacing'] })
    expect(css.content).toContain('--spacing-4')
    expect(css.content).not.toContain('--color-primary-500')
  })
  it('previews groups with counts and samples', () => {
    const tree = previewTree(ds, opts)
    const color = tree.find((g) => g.group === 'color')!
    expect(color.count).toBe(ds.colors.length * 11)
    expect(color.sample[0]).toMatch(/^color\./)
    const theme = tree.find((g) => g.group === 'theme')!
    expect(theme.count).toBe(Object.keys(ds.themes[0].semantic).length * ds.themes.length)
    const renamed = previewTree(ds, { ...opts, groupNames: { color: 'colour' } })
    expect(renamed.some((g) => g.group === 'colour')).toBe(true)
  })
})
