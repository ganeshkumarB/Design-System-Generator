import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { exportAppJson, exportJson } from '../../engine/exporters'
import { exportSystemJson } from '../../engine/systemIO'
import { buildTokenIndex } from '../../engine/tokenModel'
import { defaultExportOptions } from '../export/figmaTokenExporter'
import { exportW3c } from '../export/w3cTokenExporter'
import { exportTokensStudio } from '../export/tokensStudioExporter'
import { detectFormat, parseTokens } from '../import/figmaTokenImporter'
import { validateImport } from '../import/tokenValidator'
import { applyImport, customNameFor, proposeThemeMap, reviewImport, toSystemPath } from '../import/tokenMapper'
import type { ParsedToken } from '../types/figma.types'

const ds = createExampleSystem()
const opts = defaultExportOptions(ds)
const light = ds.themes.find((t) => t.id === 'light')!
const byPath = (tokens: ParsedToken[], path: string, set?: string) => tokens.find((t) => t.path === path && (set === undefined || t.set === set))

describe('format detection', () => {
  it('detects every supported format', () => {
    expect(detectFormat(JSON.parse(exportW3c(ds, opts).content))).toBe('w3c')
    expect(detectFormat(JSON.parse(exportJson(ds)))).toBe('w3c')
    expect(detectFormat(JSON.parse(exportTokensStudio(ds, opts).content))).toBe('tokens-studio')
    expect(detectFormat({ global: { color: { primary: { value: '#fff', type: 'color' } } } })).toBe('tokens-studio')
    expect(detectFormat(JSON.parse(exportAppJson(ds)))).toBe('dsg-app')
    expect(detectFormat(JSON.parse(exportSystemJson(ds)))).toBe('dsg-system')
    expect(detectFormat({ 'color.primary.500': '#123456', spacing: { 4: '16px' } })).toBe('flat-json')
    expect(detectFormat([1, 2])).toBe('unknown')
    expect(detectFormat({ a: { b: [] } })).toBe('unknown')
  })
})

describe('parseTokens', () => {
  it('round-trips the W3C export with the same resolved values', () => {
    const parsed = parseTokens(exportW3c(ds, opts).content)
    expect(parsed.format).toBe('w3c')
    expect(parsed.errors).toEqual([])
    const index = buildTokenIndex(ds, light)
    for (const e of index.filter((x) => x.tier === 'primitive' && ['Colors', 'Spacing', 'Radius', 'Sizing', 'Borders'].includes(x.category))) {
      const tok = byPath(parsed.tokens, e.path)
      expect(tok, e.path).toBeDefined()
      expect(tok!.value).toBe(e.resolved)
    }
    const sem = byPath(parsed.tokens, 'theme.light.text.primary')
    expect(sem!.set).toBe('light')
    expect(sem!.alias).toMatch(/^\{color\.neutral\.\d+\}$/)
    expect(sem!.value).toBe(index.find((e) => e.path === 'color.text.primary')!.resolved)
    const comp = byPath(parsed.tokens, 'button.radius')!
    expect(comp.alias).toBe('{radius.md}')
    expect(comp.value).toBe('8px')
    // Composite typography is flattened
    expect(byPath(parsed.tokens, 'typography.h1.fontSize')!.type).toBe('dimension')
    expect(byPath(parsed.tokens, 'typography.h1.fontWeight')!.type).toBe('fontWeight')
  })
  it('parses Tokens Studio sets, composites and nested aliases', () => {
    const text = JSON.stringify({
      global: {
        color: { brand: { 500: { value: '#3366FF', type: 'color' }, 600: { value: 'rgb(0, 51, 204)', type: 'color' } }, accent: { value: '{color.brand.500}', type: 'color' } },
        spacing: { md: { value: '16', type: 'spacing' } },
        shadow: { card: { value: { x: '0', y: '2', blur: '4', spread: '0', color: 'rgba(0,0,0,0.2)', type: 'dropShadow' }, type: 'boxShadow' } },
        type: { h1: { value: { fontFamily: 'Inter', fontWeight: '700', fontSize: '32px', lineHeight: '1.2', letterSpacing: '-0.01em' }, type: 'typography' } },
      },
      'theme-dark': { color: { text: { primary: { value: '{color.accent}', type: 'color' } } } },
      $themes: [{ id: 'x', name: 'Dark', selectedTokenSets: { global: 'source', 'theme-dark': 'enabled' } }],
      $metadata: { tokenSetOrder: ['global', 'theme-dark'] },
    })
    const parsed = parseTokens(text)
    expect(parsed.format).toBe('tokens-studio')
    expect(parsed.sets).toEqual(['global', 'theme-dark'])
    expect(byPath(parsed.tokens, 'color.brand.500')!.value).toBe('#3366ff')
    expect(byPath(parsed.tokens, 'color.brand.600')!.value).toBe('#0033cc')
    const accent = byPath(parsed.tokens, 'color.accent')!
    expect(accent.alias).toBe('{color.brand.500}')
    expect(accent.value).toBe('#3366ff')
    const nested = byPath(parsed.tokens, 'color.text.primary', 'theme-dark')!
    expect(nested.value).toBe('#3366ff')
    expect(nested.alias).toBe('{color.accent}')
    expect(byPath(parsed.tokens, 'shadow.card')!.value).toBe('0px 2px 4px 0px rgba(0,0,0,0.2)')
    expect(byPath(parsed.tokens, 'type.h1.fontSize')!.value).toBe('32px')
    expect(byPath(parsed.tokens, 'type.h1.fontWeight')!.type).toBe('fontWeight')
    expect(byPath(parsed.tokens, 'type.h1.lineHeight')!.type).toBe('number')
  })
  it('parses flat and nested plain JSON and normalises colours', () => {
    const parsed = parseTokens(JSON.stringify({ 'color.primary.500': '#ABC', spacing: { 4: '16px' }, opacity: { half: 0.5 }, 'color.x': 'rgba(255, 0, 0, 0.5)' }))
    expect(parsed.format).toBe('flat-json')
    expect(byPath(parsed.tokens, 'color.primary.500')!).toMatchObject({ value: '#aabbcc', type: 'color' })
    expect(byPath(parsed.tokens, 'spacing.4')!).toMatchObject({ value: '16px', type: 'dimension' })
    expect(byPath(parsed.tokens, 'opacity.half')!.type).toBe('number')
    expect(byPath(parsed.tokens, 'color.x')!.value).toBe('#ff0000')
    expect(parsed.warnings.some((w) => w.includes('alpha'))).toBe(true)
  })
  it('reads the app and system formats', () => {
    const app = parseTokens(exportAppJson(ds))
    expect(app.format).toBe('dsg-app')
    expect(byPath(app.tokens, 'color.text.primary', 'dark')).toBeDefined()
    const sys = parseTokens(exportSystemJson(ds))
    expect(sys.format).toBe('dsg-system')
    expect(byPath(sys.tokens, 'spacing.4')!.value).toBe('16px')
  })
})

describe('validateImport', () => {
  it('rejects garbage, empty and unknown input', () => {
    expect(validateImport('not json').valid).toBe(false)
    expect(validateImport('not json').errors[0]).toMatch(/Not valid JSON/)
    expect(validateImport('   ').valid).toBe(false)
    expect(validateImport('[1,2,3]').format).toBe('unknown')
    expect(validateImport('{}').valid).toBe(false)
  })
  it('flags missing values and unsupported types as expected', () => {
    const v = validateImport(JSON.stringify({ color: { a: { $type: 'color', $value: '' } }, dur: { $type: 'duration', $value: '200ms' } }))
    expect(v.valid).toBe(false)
    expect(v.errors.some((e) => e.includes('missing $value'))).toBe(true)
    expect(v.warnings.some((w) => w.includes('unsupported type'))).toBe(true)
    expect(validateImport(exportW3c(ds, opts).content).valid).toBe(true)
    expect(validateImport(exportTokensStudio(ds, opts).content).valid).toBe(true)
  })
})

describe('reviewImport', () => {
  it('maps groups, translates paths and finds conflicts', () => {
    const parsed = parseTokens(exportW3c(ds, opts).content)
    const review = reviewImport(parsed.tokens, ds, parsed.format)
    expect(review.groupMapping).toMatchObject({ color: 'Colors', theme: 'semantic', spacing: 'Spacing', radius: 'Radius', shadow: 'Shadows', typography: 'Typography', sizing: 'Sizing', border: 'Borders', opacity: 'Opacity', z: 'Z-index', layout: 'Layout', button: 'Components' })
    expect(review.conflicts).toEqual([])
    expect(review.matched).toBeGreaterThan(100)
    expect(toSystemPath('theme.dark.text.primary')).toEqual({ path: 'color.text.primary', theme: 'dark' })
    expect(toSystemPath('typography.h1.fontSize').path).toBe('text.h1.size')
    expect(toSystemPath('layout.grid.columns').path).toBe('grid.columns')
    expect(toSystemPath('colour.primary.500').path).toBe('color.primary.500')
    expect(toSystemPath('radii.md', 'Radius').path).toBe('radius.md')
  })
  it('finds duplicates, missing values, unresolved aliases and conflicts', () => {
    const tokens: ParsedToken[] = [
      { path: 'color.primary.500', value: '#111111', type: 'color' },
      { path: 'color.primary.500', value: '#222222', type: 'color' },
      { path: 'spacing.4', value: '', type: 'dimension' },
      { path: 'radius.md', value: '{radius.missing}', type: 'dimension', alias: '{radius.missing}' },
      { path: 'radius.lg', value: '20px', type: 'dimension' },
      { path: 'brand.hero', value: '#ff00aa', type: 'color' },
    ]
    const review = reviewImport(tokens, ds)
    expect(review.duplicates).toEqual([{ path: 'color.primary.500', values: ['#111111', '#222222'] }])
    expect(review.missingValues).toEqual(['spacing.4'])
    expect(review.unresolvedAliases).toEqual(['radius.md'])
    expect(review.conflicts.map((c) => c.path)).toEqual(expect.arrayContaining(['color.primary.500', 'radius.lg']))
    expect(review.conflicts.find((c) => c.path === 'radius.lg')).toMatchObject({ incoming: '20px', existing: '12px', existingPath: 'radius.lg' })
    expect(review.groupMapping.brand).toBe('ignore')
    expect(review.unmatched).toBe(0)
  })
  it('proposes a theme map from set names', () => {
    expect(proposeThemeMap([{ path: 'a.b', value: '1', type: 'number', set: 'theme-light' }, { path: 'a.b', value: '1', type: 'number', set: 'Dark' }], ds)).toEqual({ 'theme-light': 'light', Dark: 'dark' })
  })
})

describe('applyImport', () => {
  it('writes a changed shade and a semantic token per theme', () => {
    const tokens: ParsedToken[] = [
      { path: 'color.primary.500', value: '#123456', type: 'color', set: 'global' },
      { path: 'color.text.primary', value: '#000000', type: 'color', alias: '{color.neutral.950}', set: 'theme-light' },
      { path: 'color.text.primary', value: '#ffffff', type: 'color', set: 'theme-dark' },
    ]
    const review = reviewImport(tokens, ds)
    const { ds: next, result } = applyImport(ds, review, { groupMapping: review.groupMapping, conflicts: {}, themeMap: proposeThemeMap(tokens, ds) })
    expect(result.applied).toBe(3)
    expect(next.colors[0].scale['500']).toBe('#123456')
    expect(next.themes.find((t) => t.id === 'light')!.semantic['text.primary']).toBe('neutral.950')
    expect(next.themes.find((t) => t.id === 'dark')!.semantic['text.primary']).toBe('#ffffff')
    expect(result.changes.map((c) => c.path)).toEqual(['color.primary.500', 'color.text.primary@light', 'color.text.primary@dark'])
    expect(result.changes[0]).toMatchObject({ source: 'import', previous: ds.colors[0].scale['500'], next: '#123456' })
    expect(ds.colors[0].scale['500']).not.toBe('#123456')
  })
  it('creates custom tokens for unmatched tokens in mapped groups and leaves ignored groups untouched', () => {
    const tokens: ParsedToken[] = [
      { path: 'brand.hero', value: '#ff00aa', type: 'color' },
      { path: 'brand.gap', value: '{spacing.4}', type: 'dimension', alias: '{spacing.4}' },
      { path: 'junk.thing', value: '12px', type: 'dimension' },
      { path: 'spacing.4', value: '99px', type: 'dimension' },
    ]
    const review = reviewImport(tokens, ds)
    expect(review.groupMapping).toMatchObject({ brand: 'ignore', junk: 'ignore', spacing: 'Spacing' })
    const { ds: next, result } = applyImport(ds, review, { groupMapping: { brand: 'Custom', spacing: 'ignore' }, conflicts: {}, themeMap: {} })
    expect(result.created).toBe(2)
    expect(result.applied).toBe(0)
    expect(next.customTokens.map((c) => [c.name, c.value, c.type])).toEqual([['brand.hero', '#ff00aa', 'color'], ['brand.gap', '{spacing.4}', 'dimension']])
    expect(next.spacing).toEqual(ds.spacing)
    expect({ ...next, customTokens: [], updatedAt: ds.updatedAt }).toEqual({ ...ds, customTokens: [] })
  })
  it('honours conflict choices', () => {
    const tokens: ParsedToken[] = [{ path: 'radius.md', value: '10px', type: 'dimension' }, { path: 'radius.lg', value: '20px', type: 'dimension' }, { path: 'radius.sm', value: '2px', type: 'dimension' }]
    const review = reviewImport(tokens, ds)
    expect(review.conflicts).toHaveLength(3)
    const { ds: next, result } = applyImport(ds, review, { groupMapping: review.groupMapping, conflicts: { 'radius.md': 'keep-existing', 'radius.lg': 'rename-incoming' }, themeMap: {} })
    expect(next.radius.find((r) => r.id === 'md')!.value).toBe(8)
    expect(next.radius.find((r) => r.id === 'lg')!.value).toBe(12)
    expect(next.radius.find((r) => r.id === 'sm')!.value).toBe(2)
    expect(result).toMatchObject({ applied: 1, skipped: 1, created: 1 })
    expect(next.customTokens[0].name).toBe('imported.radius-lg-imported')
    expect(customNameFor('brand.primary', '-imported')).toBe('brand.primary-imported')
  })
  it('converts units for typography and dimensions', () => {
    const tokens: ParsedToken[] = [
      { path: 'typography.h1.fontSize', value: '2rem', type: 'dimension' },
      { path: 'typography.h1.letterSpacing', value: '-8px', type: 'dimension' },
      { path: 'typography.h1.lineHeight', value: '120%', type: 'number' },
      { path: 'spacing.4', value: '1rem', type: 'dimension' },
      { path: 'opacity.disabled', value: '40%', type: 'opacity' },
    ]
    // Values equal to the current ones are skipped, so count what the fixture already has
    const unchanged = [ds.spacing.find((s) => s.name === '4')!.value === 16, ds.typography.styles.find((s) => s.id === 'h1')!.fontSize === 32].filter(Boolean).length
    const review = reviewImport(tokens, ds)
    const { ds: next, result } = applyImport(ds, review, { groupMapping: review.groupMapping, conflicts: {}, themeMap: {} })
    const h1 = next.typography.styles.find((s) => s.id === 'h1')!
    expect(h1.fontSize).toBe(32)
    expect(h1.letterSpacing).toBe(-0.5)
    expect(h1.lineHeight).toBe(1.2)
    expect(next.spacing.find((s) => s.name === '4')!.value).toBe(16)
    expect(next.opacity.find((o) => o.id === 'disabled')!.value).toBe(0.4)
    expect(result.skipped).toBe(unchanged)
  })
})
