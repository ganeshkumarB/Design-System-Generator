import { describe, expect, it } from 'vitest'
import { buildIntelligence, inferRole, nameWords, planMarkdown, roleFromElements, roleFromName, type DsCandidate } from './intelligence'
import { createExampleSystem } from '../engine/generator'
import { getTheme } from '../engine/resolve'
import type { ScanResult, ScannedComponent } from './types'

const comp = (over: Partial<ScannedComponent> & { name: string }): ScannedComponent => ({
  id: `src/${over.name}.tsx#${over.name}`, file: `src/${over.name}.tsx`, line: 1, kind: 'function', exported: true, exportName: over.name, module: 'shared',
  props: [], variants: [], dependencies: [], externalDependencies: [], styleFiles: [], tokenRefs: [], usages: [], usageCount: 0, modules: [], hooks: [], elements: {}, loc: 10, fingerprint: 'x', status: 'analyzed', notes: [], ...over,
})
const scanOf = (components: ScannedComponent[]): ScanResult => ({
  $format: 'dsg-scan', version: 1, id: 's', createdAt: '2026-12-03T00:00:00.000Z', source: { kind: 'sample', label: 'acme' },
  stats: { files: 0, parsedFiles: 0, skippedFiles: 0, components: components.length, exportedComponents: 0, usages: 0, modules: 0, duplicateGroups: 0, unused: 0, cachedFiles: 0, durationMs: 0 },
  files: [], components, modules: [], duplicates: [], unused: [], a11y: [], unsupported: [], warnings: [],
})
const ds = createExampleSystem()
const theme = getTheme(ds)
const candidates: DsCandidate[] = [
  { id: 'button', name: 'Button', source: 'design-system', variants: ['Primary', 'Secondary', 'Ghost', 'Destructive'], href: '#/components?c=button' },
  { id: 'g-glass', name: 'Glass button', source: 'gallery', category: 'Buttons', variants: ['Default'], href: '#/cg-builder?gallery=g-glass' },
  { id: 'badge', name: 'Badge', source: 'design-system', variants: ['Neutral', 'Success'], href: '#/components?c=badge' },
]

describe('role inference', () => {
  it('splits names into words', () => {
    expect(nameWords('PrimaryIconButton')).toEqual(['primary', 'icon', 'button'])
    expect(nameWords('HTMLTable')).toEqual(['html', 'table'])
    expect(nameWords('data-grid_v2')).toEqual(['data', 'grid', 'v2'])
  })
  it('takes the last naming word as the role', () => {
    expect(roleFromName('CardButton')).toBe('button')
    expect(roleFromName('ButtonCard')).toBe('card')
    expect(roleFromName('UserAvatar')).toBe('avatar')
    expect(roleFromName('ConfirmModal')).toBe('dialog')
    expect(roleFromName('Dashboard')).toBeNull()
  })
  it('reads markup only for small components', () => {
    expect(roleFromElements({ button: 1, span: 1 })).toBe('button')
    expect(roleFromElements({ button: 1, div: 9 })).toBeNull()
    expect(roleFromElements({})).toBeNull()
    expect(inferRole({ name: 'Submit', elements: { button: 1 } })).toEqual({ role: 'button', from: 'elements' })
    expect(inferRole({ name: 'IconButton', elements: { button: 1 } })).toEqual({ role: 'button', from: 'both' })
  })
})

describe('recommendations', () => {
  const scan = scanOf([
    comp({ name: 'Button', usageCount: 40, modules: ['Dashboard', 'Reports'], elements: { button: 1 }, variants: [{ prop: 'variant', values: ['primary', 'secondary', 'danger'], source: 'union-type' }], tokenRefs: [{ kind: 'hex-literal', value: ds.colors[0].scale['500'], count: 2 }, { kind: 'hex-literal', value: '#00ff00', count: 1 }, { kind: 'css-var', value: '--brand-x', count: 1 }] }),
    comp({ name: 'LegacyBtn', usageCount: 3, elements: { button: 1 } }),
    comp({ name: 'Dashboard', usageCount: 1, elements: { div: 12 } }),
    comp({ name: 'DataGrid', usageCount: 5, elements: { table: 1, div: 3 } }),
  ])
  const intel = buildIntelligence(scan, candidates, ds, theme)
  const rec = (name: string) => intel.recommendations.find((r) => r.name === name)!

  it('suggests the design system component, not the gallery style, for a plain match', () => {
    const r = rec('Button')
    expect(r.equivalent?.id).toBe('button')
    expect(r.action).toBe('adopt')
    expect(r.similarity).toBeGreaterThan(0.8)
    expect(r.alternatives.map((a) => a.id)).toEqual(['g-glass'])
    expect(r.indicators.find((i) => i.key === 'variants')?.detail).toBe('3 of 3 product variants exist in Button')
  })
  it('judges hard-coded colours against the tokens and flags unknown variables', () => {
    const diffs = rec('Button').tokenDifferences
    const same = diffs.find((d) => d.value === ds.colors[0].scale['500'])
    expect(same?.nearest?.verdict).toBe('same')
    expect(same?.nearest?.cssVar).toMatch(/^--/)
    expect(diffs.find((d) => d.value === '#00ff00')?.nearest?.verdict).toBe('different')
    expect(diffs.find((d) => d.value === '--brand-x')?.kind).toBe('unknown-variable')
  })
  it('says so when there is no equivalent or the role is unknown', () => {
    expect(rec('DataGrid')).toMatchObject({ equivalent: null, action: 'no-equivalent' })
    expect(rec('DataGrid').summary).toMatch(/no table/)
    expect(rec('Dashboard').role).toBeNull()
    expect(rec('Dashboard').summary).toMatch(/Could not tell/)
  })
  it('groups components with the same role as consolidation candidates', () => {
    expect(intel.consolidations).toHaveLength(1)
    expect(intel.consolidations[0]).toMatchObject({ role: 'button', totalUsages: 43, target: { id: 'button' } })
    expect(intel.consolidations[0].components[0]).toContain('Button')
  })
  it('counts coverage from the recommendations', () => {
    expect(intel.coverage).toMatchObject({ components: 4, withEquivalent: 2, noEquivalent: 2, hardCodedColours: 2, unknownVariables: 1 })
  })
  it('writes only accepted recommendations into the plan', () => {
    const md = planMarkdown(scan, intel, { [rec('Button').id]: 'accepted', [rec('LegacyBtn').id]: 'dismissed' })
    expect(md).toContain('## Button → Button')
    expect(md).not.toContain('LegacyBtn')
    expect(md).toContain('No product code was changed.')
    expect(planMarkdown(scan, intel, {})).toContain('No recommendations have been accepted yet.')
  })
})

describe('ranking between close candidates', () => {
  const family: DsCandidate[] = [
    { id: 'destructive', name: 'Destructive button', source: 'design-system', variants: [], href: '#a' },
    { id: 'primary', name: 'Primary button', source: 'design-system', variants: [], href: '#b' },
    { id: 'date', name: 'Date input', source: 'design-system', variants: [], href: '#c' },
    { id: 'text', name: 'Text input', source: 'design-system', variants: [], href: '#d' },
  ]
  it('prefers the plain member of a family when candidates tie', () => {
    const intel = buildIntelligence(scanOf([comp({ name: 'Button', elements: { button: 1 } }), comp({ name: 'Field', elements: { input: 1, label: 1 } })]), family, ds, theme)
    expect(intel.recommendations.find((r) => r.name === 'Button')?.equivalent?.name).toBe('Primary button')
    expect(intel.recommendations.find((r) => r.name === 'Field')?.equivalent?.name).toBe('Text input')
  })
  it('does not call a match strong on the role alone', () => {
    const intel = buildIntelligence(scanOf([comp({ name: 'Field', elements: { input: 1 } })]), family, ds, theme)
    expect(intel.recommendations[0].action).toBe('review')
  })
})
