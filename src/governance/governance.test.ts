import { beforeAll, describe, expect, it } from 'vitest'
import type { ScanResult } from '../codebase/types'
import type { DesignSystem } from '../types/designSystem'
import { analyzeGovernance, type Governance } from './analyze'
import { repositoryChanges } from './changes'
import { duplicateCandidates } from './duplicates'
import { analyzeImpact } from './impact'
import { csvField, recommendations, reportCsv, reportJson, reportMarkdown } from './report'
import { namingProblem, parseNumberList, parseTextList, rulesFromSystem, validateRules } from './rules'
import { buildStandards, judge } from './standards'
import { compareVersions, createVersion } from './versions'
import { buildTokenIndex } from '../engine/tokenModel'
import { file, fixtureRules, PRODUCT, scanProduct, system } from './fixture.test-helpers'

let ds: DesignSystem
let scan: ScanResult
let g: Governance
const id = (name: string) => scan.components.find((c) => c.name === name)!.id

beforeAll(async () => {
  ds = system()
  scan = await scanProduct()
  g = analyzeGovernance({ scan, ds, theme: ds.themes[0], rules: fixtureRules(ds) })
})

describe('scan additions used by governance', () => {
  it('records where each style value came from and which token it went through', () => {
    const button = scan.components.find((c) => c.name === 'Button')!
    expect(button.style?.sources[button.style.origins!['base|padding|8px 14px']]?.file).toBe('src/components/Button.css')
    expect(button.style?.viaToken?.['base|background-color|#2563eb']).toBe('--brand')
  })
  it('collects token definitions, package dependencies and @deprecated', () => {
    expect(scan.tokens?.map((t) => t.name)).toEqual(expect.arrayContaining(['--brand', '--radius-md', '--unused-token']))
    expect(scan.tokens?.filter((t) => t.name === '--brand').map((t) => t.selector)).toEqual([':root', '.dark'])
    expect(scan.tokens?.find((t) => t.name === '--gap-odd')?.line).toBe(6)
    expect(scan.packages).toEqual(expect.arrayContaining([{ name: 'react', version: '^19.0.0', file: 'package.json', dev: false }, { name: 'typescript', version: '^5.6.0', file: 'package.json', dev: true }]))
    expect(scan.components.find((c) => c.name === 'OldButton')?.deprecated).toBe('Use Button instead')
    expect(scan.components.find((c) => c.name === 'Button')?.deprecated).toBeUndefined()
  })
  it('drops CSS-in-JS declarations whose value is interpolated, and keeps those after a mixin', async () => {
    const src = "import styled from 'styled-components'\nconst ring = 'x'\nexport const Box = styled.div`\n  box-shadow: 0 0 0 1px ${(p) => p.theme.divider};\n  padding: 4px;\n  ${ring}\n  margin: 3px;\n`\n"
    const r = await scanProduct([file('src/Box.tsx', src)])
    const decls = r.components.find((c) => c.name === 'Box')!.style?.decls.base ?? {}
    expect(decls['box-shadow']).toBeUndefined()
    expect(decls.padding).toEqual(['4px'])
    expect(decls.margin).toEqual(['3px'])
  })
  it('reads Tailwind margins as spacing', async () => {
    const r = await scanProduct([file('src/Box.tsx', 'export function Box() { return <div className="mx-4 -mt-2 gap-x-3" /> }')])
    const decls = r.components[0].style?.decls.base ?? {}
    expect(decls['margin-x']).toEqual(['16px'])
    expect(decls['margin-y']).toEqual(['-8px'])
    expect(decls['column-gap']).toEqual(['12px'])
  })
})

describe('rules', () => {
  it('derives approved values from the design system', () => {
    const r = rulesFromSystem(ds, ds.themes[0])
    expect(r.colors.values.length).toBeGreaterThan(10)
    expect(r.spacing.values).toContain(0)
    expect(r.shadows.values).toContain('none')
    expect(r.buttonVariants.variants.length).toBeGreaterThan(0)
    expect(validateRules(r)).toEqual([])
  })
  it('validates and parses rule input', () => {
    const r = fixtureRules(ds)
    expect(validateRules({ ...r, colors: { ...r.colors, values: ['nope'] } }).length).toBeGreaterThan(0)
    expect(parseNumberList('4, 8 8\n12')).toEqual([4, 8, 12])
    expect(parseTextList('0 1px 2px rgba(0,0,0,.1)\nnone', /\n+/)).toEqual(['0 1px 2px rgba(0,0,0,.1)', 'none'])
    expect(namingProblem('CardCopy', r.naming)).toMatch(/Copy/)
    expect(namingProblem('card', r.naming)).toMatch(/PascalCase/i)
    expect(namingProblem('Card', r.naming)).toBeUndefined()
    expect(namingProblem('Heading2', r.naming)).toMatch(/number/)
    expect(namingProblem('H2', r.naming)).toBeUndefined()
  })
  it('judges values: exact, close, off-scale and config-dependent', () => {
    const s = buildStandards(fixtureRules(ds), ds, ds.themes[0])
    expect(judge(s, 'color', '#2563EB').kind).toBe('ok')
    expect(judge(s, 'color', '#2664ea').kind).toBe('ok')
    expect(judge(s, 'color', '#ff00ff').kind).toBe('violation')
    expect(judge(s, 'spacing', '1rem').kind).toBe('ok')
    expect(judge(s, 'spacing', '14px').kind).toBe('violation')
    expect(judge(s, 'spacing', '1em').kind).toBe('skip')
    expect(judge(s, 'color', 'tw:blue-600').kind).toBe('possible')
  })
})

describe('drift', () => {
  const finding = (category: string, name: string, original?: string) => g.drift!.findings.filter((f) => f.category === category && f.name === name && (!original || f.original.includes(original)))
  it('confirms literals off the approved scale, with the approved value and the file', () => {
    const [magenta] = finding('color', 'Button', '#ff00ff')
    expect(magenta.certainty).toBe('confirmed')
    expect(magenta.approved).toBe('#2563eb')
    expect(magenta.states).toEqual(['hover'])
    expect(magenta.locations[0].file).toBe('src/components/Button.css')
    expect(finding('spacing', 'Button', '14px')[0].approved).toBe('12px')
    expect(finding('radius', 'Card', '6px')[0].certainty).toBe('confirmed')
    expect(finding('typography', 'Button', '700')[0].approved).toBe('600')
  })
  it('judges values written through a variable once, at the definition', () => {
    expect(finding('color', 'Pill')).toEqual([])
    const legacy = finding('color', '--legacy-red')[0]
    expect(legacy.subject).toBe('token')
    expect(legacy.locations[0]).toEqual({ file: 'src/styles/tokens.css', line: 5 })
    expect(legacy.components).toEqual([id('Pill')])
  })
  it('does not flag approved values', () => {
    expect(finding('spacing', 'Card')).toEqual([])
    expect(finding('shadow', 'Card')).toEqual([])
    expect(finding('color', '--brand', '#2563eb')).toEqual([])
  })
  it('separates confirmed button variants from likely synonyms', () => {
    expect(finding('button', 'Button', 'huge')[0].certainty).toBe('confirmed')
    const danger = finding('button', 'Button', 'danger')[0]
    expect(danger.certainty).toBe('possible')
    expect(danger.approved).toContain('destructive')
  })
  it('flags inconsistent variant names toward the convention', () => {
    const name = g.drift!.findings.find((f) => f.id.startsWith('drift:variant-name:'))!
    expect(name.name).toBe('ActionButton')
    expect(name.approved).toBe('variant')
    const spelling = g.drift!.findings.find((f) => f.id.startsWith('drift:variant-spelling:'))!
    expect([spelling.name, spelling.original, spelling.approved]).toEqual(['ActionButton', 'small', 'sm'])
  })
  it('checks names', async () => {
    expect(g.drift!.findings.filter((f) => f.category === 'naming').map((f) => f.name).sort()).toEqual(['CardCopy', 'OldButton'])
    // A trailing number is only a hint
    const s = await scanProduct([file('src/Step3.tsx', 'export function Step3() { return <div /> }')])
    const n = analyzeGovernance({ scan: s, ds, theme: ds.themes[0], rules: fixtureRules(ds) }).drift!.findings.find((f) => f.category === 'naming')!
    expect([n.name, n.certainty, n.severity]).toEqual(['Step3', 'possible', 'warning'])
  })
  it('lists confirmed before possible', () => {
    const certainties = g.drift!.findings.map((f) => f.certainty)
    expect(certainties.indexOf('possible')).toBeGreaterThan(certainties.lastIndexOf('confirmed'))
  })
  it('turns a rule off', () => {
    const r = fixtureRules(ds)
    const off = analyzeGovernance({ scan, ds, theme: ds.themes[0], rules: { ...r, colors: { ...r.colors, enabled: false } } })
    expect(off.drift!.findings.some((f) => f.category === 'color')).toBe(false)
  })
})

describe('Tailwind', () => {
  it('confirms arbitrary values, and only suspects scale values when a Tailwind config may change the scale', async () => {
    const files = [file('src/Box.tsx', 'export function Box() { return <div className="p-[13px] rounded-md hover:text-[#ff00ff]" /> }')]
    const run = async (withConfig: boolean) => {
      const s = await scanProduct(withConfig ? [...files, file('tailwind.config.js', 'module.exports = {}')] : files)
      return analyzeGovernance({ scan: s, ds, theme: ds.themes[0], rules: fixtureRules(ds) }).drift!.findings
    }
    const plain = await run(false)
    const configured = await run(true)
    const pick = (fs: typeof plain, cat: string) => fs.find((f) => f.category === cat)!
    expect(pick(plain, 'spacing').certainty).toBe('confirmed')
    expect(pick(plain, 'radius').certainty).toBe('confirmed')
    expect(pick(configured, 'spacing').certainty).toBe('confirmed')
    expect(pick(configured, 'color')).toMatchObject({ certainty: 'confirmed', original: '#ff00ff' })
    expect(pick(configured, 'radius')).toMatchObject({ certainty: 'possible', assumption: expect.stringMatching(/Tailwind config/) })
  })
})

describe('token intelligence', () => {
  it('lists product tokens with definitions, users and undefined references', () => {
    const brand = g.tokens!.product.find((t) => t.name === '--brand')!
    expect(brand.definitions.map((d) => d.selector)).toEqual([':root', '.dark'])
    expect(brand.users).toEqual([expect.objectContaining({ componentId: id('Button') })])
    expect(g.tokens!.product.find((t) => t.name === '--unused-token')!.users).toEqual([])
    expect(g.tokens!.product.find((t) => t.name === '--missing-ink')!.undefined).toBe(true)
    expect(g.tokens!.summary.undefinedReferences).toBe(1)
  })
  it('suggests a token for hardcoded values, preferring the product\'s own token', () => {
    const red = g.tokens!.hardcoded.find((h) => h.value === '#e11d48')!
    expect(red.suggestion).toMatchObject({ source: 'product', name: '--legacy-red', match: 'exact' })
    expect(red.components).toEqual([id('Card')])
    expect(g.tokens!.hardcoded.find((h) => h.value === '#ff00ff')!.suggestion).toBeUndefined()
  })
})

describe('health', () => {
  it('counts deprecated, duplicates, inconsistent variants and components without tokens', () => {
    const h = g.health!
    expect(h.total).toBe(scan.components.length)
    expect(h.deprecated).toEqual([id('OldButton')])
    expect(h.deprecatedInUse).toEqual([id('OldButton')])
    expect(h.duplicates).toEqual(expect.arrayContaining([id('Card'), id('CardCopy')]))
    expect(h.inconsistentVariants).toContain(id('ActionButton'))
    expect(h.withoutTokens).toEqual(expect.arrayContaining([id('ActionButton'), id('Card')]))
    expect(h.withoutTokens).not.toContain(id('Button'))
    expect(h.consistency).toBeGreaterThan(0)
    expect(h.consistency).toBeLessThan(1)
  })
  it('adds deprecations marked in the app', () => {
    const marked = analyzeGovernance({ scan, ds, theme: ds.themes[0], rules: fixtureRules(ds), deprecations: { [id('ActionButton')]: { note: 'Use Button', at: '2026-12-03T00:00:00Z' } } })
    expect(marked.health!.deprecated).toEqual(expect.arrayContaining([id('OldButton'), id('ActionButton')]))
  })
})

describe('duplicates', () => {
  it('gives per-dimension evidence and suggests one to keep, without merging', () => {
    const card = g.duplicates.find((d) => d.components.includes(id('CardCopy')))!
    expect(card.suggested).toBe(id('Card'))
    const keys = card.pairs[0].evidence.map((e) => e.key)
    expect(keys).toEqual(['structure', 'styling', 'props', 'function'])
    expect(card.pairs[0].evidence.every((e) => e.detail.length > 0)).toBe(true)
    // the scan itself is untouched
    expect(scan.components.some((c) => c.name === 'CardCopy')).toBe(true)
  })
  it('finds same-purpose components that are not exact copies', () => {
    const buttons = duplicateCandidates(scan, g.classes).find((d) => d.origin === 'function')!
    expect(buttons.components.sort()).toEqual([id('ActionButton'), id('Button')].sort())
    expect(buttons.suggested).toBe(id('Button'))
  })
})

describe('impact', () => {
  const ctx = () => ({ scan, ds, tokens: g.tokens, standards: g.standards, classes: g.classes })
  it('traces a product token to components, files and modules', () => {
    const r = analyzeImpact({ kind: 'product-token', name: '--legacy-red' }, { kind: 'remove' }, ctx())!
    expect(r.components.map((c) => c.id)).toEqual([id('Pill')])
    expect(r.files.map((f) => f.file)).toEqual(expect.arrayContaining(['src/components/Pill.tsx', 'src/styles/tokens.css']))
    expect(r.indirect.map((c) => c.id)).toContain(id('Home'))
    expect(r.breaking.some((b) => b.level === 'breaking')).toBe(true)
  })
  it('lists props passed at usage sites before a prop is removed', () => {
    const r = analyzeImpact({ kind: 'component', id: id('Button') }, { kind: 'remove-prop', prop: 'size' }, ctx())!
    expect(r.breaking[0].level).toBe('breaking')
    expect(r.breaking[0].evidence.join(' ')).toContain('src/pages/Home.tsx')
    expect(r.variants.map((v) => v.prop)).toEqual(expect.arrayContaining(['variant', 'size']))
  })
  it('follows design system token references and checks contrast for a value change', () => {
    const shade = buildTokenIndex(ds, ds.themes[0]).find((e) => e.path.startsWith('color.') && e.tier === 'primitive' && e.referencedBy.length > 0)!
    const r = analyzeImpact({ kind: 'system-token', path: shade.path }, { kind: 'value', to: '#fefefe' }, ctx())!
    expect(r.dependentTokens.map((t) => t.name)).toEqual(expect.arrayContaining(shade.referencedBy))
    expect(Array.isArray(r.contrast)).toBe(true)
    expect(analyzeImpact({ kind: 'system-token', path: 'color.nope' }, undefined, ctx())).toBeNull()
  })
})

describe('repository changes', () => {
  it('reports new, removed and changed components, dependencies and token references', async () => {
    const changed = PRODUCT.filter((f) => f.path !== 'src/components/CardCopy.tsx').map((f) => {
      if (f.path === 'package.json') return file(f.path, JSON.stringify({ name: 'shop', dependencies: { react: '^19.1.0', clsx: '^2.0.0' }, devDependencies: { typescript: '^5.6.0' } }))
      if (f.path === 'src/components/Pill.tsx') return file(f.path, f.content.replace("'var(--legacy-red)'", "'var(--brand)'"))
      if (f.path === 'src/styles/tokens.css') return file(f.path, f.content.replace('--gap-odd: 10px', '--gap-odd: 8px'))
      return f
    })
    changed.push(file('src/components/Tag.tsx', 'export function Tag({ label }: { label: string }) { return <span>{label}</span> }'))
    const after = await scanProduct(changed)
    const r = repositoryChanges(scan, after)
    expect(r.sameSource).toBe(true)
    expect(r.diff.added.map((c) => c.name)).toEqual(['Tag'])
    expect(r.diff.removed.map((c) => c.name)).toEqual(['CardCopy'])
    expect(r.dependencies).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'clsx', kind: 'added' }),
      expect.objectContaining({ name: 'react', kind: 'changed', before: '^19.0.0', after: '^19.1.0' }),
      expect.objectContaining({ name: 'lucide-react', kind: 'removed' }),
    ]))
    expect(r.tokenReferences.find((t) => t.name === 'Pill')).toMatchObject({ added: ['--brand'], removed: ['--legacy-red'] })
    expect(r.tokenDefinitions).toEqual([expect.objectContaining({ name: '--gap-odd', kind: 'changed', before: '10px', after: '8px' })])
  })
})

describe('versions', () => {
  it('snapshots and compares system, rules and component changes', () => {
    const rules = fixtureRules(ds)
    const a = createVersion({ id: 'a', label: 'Before', system: ds, rules, mappings: {}, deprecations: {}, scan, governance: g })
    const edited: DesignSystem = { ...ds, radius: ds.radius.map((r, i) => (i === 1 ? { ...r, value: r.value + 2 } : r)) }
    const b = createVersion({ id: 'b', label: 'After', system: edited, rules: { ...rules, spacing: { ...rules.spacing, values: [...rules.spacing.values, 40] } }, mappings: { [id('CardCopy')]: { target: { kind: 'component', id: id('Card') }, at: '2026-12-03T00:00:00Z' } }, deprecations: {}, scan, governance: g })
    expect(a.scan?.components.length).toBe(scan.components.length)
    expect(JSON.parse(JSON.stringify(a))).toEqual(a)
    const c = compareVersions(a, b)
    expect(c.tokens.some((t) => t.path.startsWith('radius'))).toBe(true)
    expect(c.rules.find((r) => r.rule === 'spacing')?.changes.join(' ')).toContain('40')
    expect(c.mappings).toEqual([expect.objectContaining({ componentId: id('CardCopy') })])
    expect(c.components?.added).toEqual([])
  })
})

describe('reports', () => {
  it('exports JSON, CSV and Markdown with evidence and limitations', () => {
    const input = { g, scan, ds, mappings: {}, generatedAt: '2026-12-03T00:00:00Z' }
    const json = JSON.parse(reportJson(input))
    expect(json.drift.length).toBe(g.drift!.findings.length)
    const csv = reportCsv(input).split('\r\n')
    expect(csv[0]).toMatch(/certainty/i)
    expect(csv.filter((r) => r.startsWith('drift,')).length).toBe(g.drift!.findings.length)
    expect(csv.some((r) => r.startsWith('duplicate,'))).toBe(true)
    expect(csv.some((r) => r.startsWith('deprecated,'))).toBe(true)
    const md = reportMarkdown(input)
    expect(md).toContain('#ff00ff')
    expect(md).toMatch(/Limitations/)
    expect(recommendations(g, scan, {}).length).toBeGreaterThan(0)
  })
  it('guards CSV cells against formulas and quotes separators', () => {
    expect(csvField('=HYPERLINK("x")').startsWith("\"'=")).toBe(true)
    expect(csvField('+1')).toMatch(/^'\+1$|^"'\+1"$/)
    expect(csvField('a, b')).toBe('"a, b"')
  })
})
