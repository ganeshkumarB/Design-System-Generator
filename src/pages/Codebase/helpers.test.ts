import { describe, expect, it } from 'vitest'
import type { ScanResult, ScanSummary, ScannedComponent, UsageSite } from '../../codebase/types'
import { NO_FILTERS, buildIndex, buildMatrix, cbHref, defaultComparePair, dependencyFacts, diffMarkdown, duplicateRows, fileStem, filterComponents, githubBlobUrl, groupUsages, intensityStep, layoutGraph, levelsFrom, middleTruncate, pageSlice, scanNotes, sortComponents, sourceLink, toCsv, treeFrom, unusedCsv } from './helpers'

const site = (file: string, line: number, module: string): UsageSite => ({ file, line, column: 1, module, props: [] })

function comp(name: string, over: Partial<ScannedComponent> = {}): ScannedComponent {
  const file = over.file ?? `src/ui/${name}.tsx`
  const usages = over.usages ?? []
  return {
    id: `${file}#${name}`, name, file, line: 1, kind: 'function', exported: true, exportName: name, module: 'ui',
    props: [], variants: [], dependencies: [], externalDependencies: [], styleFiles: [], tokenRefs: [],
    usages, usageCount: usages.length, modules: [...new Set(usages.map((u) => u.module))], hooks: [], elements: {}, loc: 10,
    fingerprint: name, status: 'analyzed', notes: [], ...over,
  }
}
const id = (name: string) => `src/ui/${name}.tsx#${name}`

function scanOf(components: ScannedComponent[], over: Partial<ScanResult> = {}): ScanResult {
  return {
    $format: 'dsg-scan', version: 1, id: 's1', createdAt: '2026-12-01T10:00:00.000Z', source: { kind: 'zip', label: 'app.zip' },
    stats: { files: 10, parsedFiles: 10, skippedFiles: 0, components: components.length, exportedComponents: components.length, usages: 0, modules: 3, duplicateGroups: 0, unused: 0, cachedFiles: 0, durationMs: 100 },
    files: [], components,
    modules: [
      { id: 'ui', name: 'UI', path: 'src/ui', kind: 'shared', files: 4, components: components.map((c) => c.id), uses: [], routes: [] },
      { id: 'dash', name: 'Dashboard', path: 'src/pages/dashboard', kind: 'route', files: 3, components: [], uses: [], routes: ['/dashboard'] },
      { id: 'settings', name: 'Settings', path: 'src/pages/settings', kind: 'route', files: 3, components: [], uses: [], routes: [] },
    ],
    duplicates: [], unused: [], a11y: [], unsupported: [], warnings: [], ...over,
  }
}

const button = comp('Button', {
  usages: [site('src/pages/dashboard/A.tsx', 4, 'dash'), site('src/pages/dashboard/A.tsx', 9, 'dash'), site('src/pages/settings/S.tsx', 2, 'settings')],
  props: [{ name: 'tone', required: false }], variants: [{ prop: 'tone', values: ['primary', 'ghost'], source: 'union-type' }],
})
const icon = comp('Icon', { usages: [site('src/ui/Button.tsx', 3, 'ui')], kind: 'memo' })
const card = comp('Card', { dependencies: [id('Button'), id('Icon')], usages: [site('src/pages/dashboard/A.tsx', 20, 'dash')], status: 'partial' })
const legacy = comp('LegacyPanel', { exported: false, exportName: undefined })
const withDeps = { ...button, dependencies: [id('Icon')] }
const scan = scanOf([withDeps, icon, card, legacy], { unused: [{ id: legacy.id, confidence: 'high', reason: 'No references, "anywhere"' }] })
const index = buildIndex(scan)

describe('index', () => {
  it('maps dependents and per-module usage counts', () => {
    expect(index.dependents.get(id('Icon'))?.sort()).toEqual([id('Button'), id('Card')].sort())
    expect(index.usageByModule.get(id('Button'))?.get('dash')).toBe(2)
    expect(index.unusedIds.has(legacy.id)).toBe(true)
  })
})

describe('filterComponents and sortComponents', () => {
  it('searches name, file path and prop names', () => {
    expect(filterComponents(scan.components, { ...NO_FILTERS, query: 'tone' }, index).map((c) => c.name)).toEqual(['Button'])
    expect(filterComponents(scan.components, { ...NO_FILTERS, query: 'ui/card' }, index).map((c) => c.name)).toEqual(['Card'])
    expect(filterComponents(scan.components, { ...NO_FILTERS, query: 'nothing-here' }, index)).toEqual([])
  })
  it('applies module, kind, status and the three toggles', () => {
    const names = (f: Partial<typeof NO_FILTERS>) => filterComponents(scan.components, { ...NO_FILTERS, ...f }, index).map((c) => c.name).sort()
    expect(names({ module: 'settings' })).toEqual(['Button'])
    expect(names({ module: 'ui' })).toEqual(['Button', 'Card', 'Icon', 'LegacyPanel'])
    expect(names({ kind: 'memo' })).toEqual(['Icon'])
    expect(names({ status: 'partial' })).toEqual(['Card'])
    expect(names({ exportedOnly: true })).toEqual(['Button', 'Card', 'Icon'])
    expect(names({ hasVariants: true })).toEqual(['Button'])
    expect(names({ unusedOnly: true })).toEqual(['LegacyPanel'])
  })
  it('sorts by usages and falls back to name for ties', () => {
    expect(sortComponents(scan.components, { key: 'usages', dir: 'desc' }).map((c) => c.name)).toEqual(['Button', 'Card', 'Icon', 'LegacyPanel'])
    expect(sortComponents(scan.components, { key: 'name', dir: 'desc' }).map((c) => c.name)).toEqual(['LegacyPanel', 'Icon', 'Card', 'Button'])
    expect(sortComponents(scan.components, { key: 'status', dir: 'desc' })[0].name).toBe('Card')
  })
  it('does not mutate its input', () => {
    const before = scan.components.map((c) => c.id)
    sortComponents(scan.components, { key: 'name', dir: 'asc' })
    expect(scan.components.map((c) => c.id)).toEqual(before)
  })
})

describe('pageSlice', () => {
  it('clamps the page and reports the range', () => {
    const items = Array.from({ length: 250 }, (_, i) => i)
    expect(pageSlice(items, 3, 100)).toMatchObject({ page: 3, pages: 3, from: 201, to: 250 })
    expect(pageSlice(items, 9, 100).page).toBe(3)
    expect(pageSlice([], 1, 100)).toMatchObject({ page: 1, pages: 1, from: 0, to: 0 })
  })
})

describe('matrix', () => {
  it('builds rows by usage with one column per using module', () => {
    const m = buildMatrix(scan, index, { limit: 10 })
    expect(m.columns.map((c) => c.id)).toEqual(['dash', 'settings', 'ui'])
    expect(m.columns[0]).toMatchObject({ name: 'Dashboard', total: 3 })
    expect(m.rows.map((r) => r.component.name)).toEqual(['Button', 'Card', 'Icon'])
    expect(m.rows[0].cells).toEqual([2, 1, 0])
    expect(m.max).toBe(2)
  })
  it('limits and filters rows but keeps the matched count', () => {
    expect(buildMatrix(scan, index, { limit: 1 })).toMatchObject({ matched: 3, rows: [{ total: 3 }] })
    expect(buildMatrix(scan, index, { limit: 10, query: 'icon' }).rows.map((r) => r.component.name)).toEqual(['Icon'])
  })
  it('steps intensity by share of the largest cell', () => {
    expect([0, 1, 3, 6, 8, 10].map((v) => intensityStep(v, 10))).toEqual([0, 1, 2, 3, 4, 4])
    expect(intensityStep(5, 0)).toBe(0)
  })
})

describe('graph', () => {
  const a = comp('A', { dependencies: [id('B')] })
  const b = comp('B', { dependencies: [id('C')] })
  const c = comp('C', { dependencies: [id('A')] })
  const cyc = scanOf([a, b, c])
  const cycIndex = buildIndex(cyc)

  it('walks a cycle once without looping', () => {
    expect(levelsFrom(id('A'), (x) => cycIndex.byId.get(x)?.dependencies ?? [], 3)).toEqual([[id('B')], [id('C')]])
    expect(treeFrom(id('A'), (x) => cycIndex.byId.get(x)?.dependencies ?? [], 3)).toEqual([{ id: id('B'), children: [{ id: id('C'), children: [] }] }])
    const facts = dependencyFacts(cyc, cycIndex)
    expect(facts.hasCycle).toBe(true)
    expect(facts.deepest[0].depth).toBe(2)
  })
  it('lays out dependents left, focus in the middle and dependencies right', () => {
    const g = layoutGraph(id('Button'), index, { depth: 2, cap: 8 })
    const col = (name: string) => g.nodes.find((n) => n.id === id(name))?.col
    expect(col('Card')).toBe(-1)
    expect(col('Button')).toBe(0)
    expect(col('Icon')).toBe(1)
    expect(g.edges).toEqual(expect.arrayContaining([{ from: id('Card'), to: id('Button') }, { from: id('Button'), to: id('Icon') }]))
    const xs = g.nodes.map((n) => n.x)
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...xs)).toBeLessThan(g.width)
    expect(g.truncated).toBe(false)
  })
  it('caps a column and reports what is hidden', () => {
    const kids = Array.from({ length: 12 }, (_, i) => comp(`Kid${i}`))
    const parent = comp('Parent', { dependencies: kids.map((k) => k.id), externalDependencies: [{ name: 'Dialog', from: '@radix-ui/react-dialog' }] })
    const s = scanOf([parent, ...kids])
    const g = layoutGraph(parent.id, buildIndex(s), { depth: 1, cap: 8 })
    const right = g.nodes.filter((n) => n.col === 1)
    expect(right).toHaveLength(8)
    expect(right.at(-1)).toMatchObject({ kind: 'more', hidden: 6 })
    expect(g.truncated).toBe(true)
    const all = layoutGraph(parent.id, buildIndex(s), { depth: 1, cap: 20 })
    expect(all.nodes.filter((n) => n.kind === 'external').map((n) => n.sub)).toEqual(['@radix-ui/react-dialog'])
  })
  it('gives a component with only package dependencies a column', () => {
    const lone = comp('Lone', { externalDependencies: [{ name: 'Tooltip', from: 'pkg' }] })
    const g = layoutGraph(lone.id, buildIndex(scanOf([lone])), { depth: 2, cap: 8 })
    expect(g.nodes.map((n) => n.kind)).toEqual(['focus', 'external'])
    expect(g.edges).toEqual([{ from: lone.id, to: 'ext:pkg:Tooltip' }])
  })
  it('returns an empty layout for an unknown component', () => {
    expect(layoutGraph('missing', index, { depth: 2, cap: 8 }).nodes).toEqual([])
  })
  it('reports facts from the scan', () => {
    const facts = dependencyFacts(scan, index)
    expect(facts.mostDependedOn[0]).toEqual({ id: id('Icon'), count: 2 })
    expect(facts.deepest[0]).toMatchObject({ id: id('Card'), depth: 2, chain: [id('Card'), id('Button'), id('Icon')] })
    expect(facts.leafCount).toBe(2)
    expect(facts.hasCycle).toBe(false)
  })
})

describe('GitHub links', () => {
  const repo = { owner: 'acme', name: 'web app', ref: 'feature/new-nav', sha: 'abc123' }
  it('prefers the commit, encodes each segment and anchors the line', () => {
    expect(githubBlobUrl(repo, 'src/pages/[id]/Page #1.tsx', 42)).toBe('https://github.com/acme/web%20app/blob/abc123/src/pages/%5Bid%5D/Page%20%231.tsx#L42')
  })
  it('falls back to the branch and omits the anchor without a line', () => {
    expect(githubBlobUrl({ ...repo, sha: undefined }, '/src/a.tsx')).toBe('https://github.com/acme/web%20app/blob/feature/new-nav/src/a.tsx')
  })
  it('only links scans that came from GitHub', () => {
    expect(sourceLink({ kind: 'zip', label: 'app.zip' }, 'a.tsx', 1)).toBeNull()
    expect(sourceLink({ kind: 'github', label: 'acme/web', repo }, 'a.tsx', 1)).toContain('/blob/abc123/a.tsx#L1')
  })
})

describe('text helpers', () => {
  it('truncates in the middle and keeps the file name', () => {
    const out = middleTruncate('src/features/user-management/components/table/UserTableRow.tsx', 30)
    expect(out).toHaveLength(30)
    expect(out.endsWith('UserTableRow.tsx')).toBe(true)
    expect(middleTruncate('short.tsx', 30)).toBe('short.tsx')
  })
  it('makes file stems and quotes CSV cells', () => {
    expect(fileStem('acme/web-app')).toBe('acme-web-app')
    expect(fileStem('My App.zip')).toBe('My-App')
    expect(fileStem('///')).toBe('scan')
    expect(toCsv([['a', 'b,c'], ['say "hi"', 1]])).toBe('a,"b,c"\n"say ""hi""",1\n')
  })
  it('builds hrefs with encoded ids', () => {
    expect(cbHref.inventory({ c: 'src/ui/Button.tsx#Button', m: 'dash' })).toBe('#/cb-inventory?c=src%2Fui%2FButton.tsx%23Button&m=dash')
    expect(cbHref.reports({ tab: 'unused' })).toBe('#/cb-reports?tab=unused')
    expect(cbHref.modules()).toBe('#/cb-modules')
  })
  it('groups usages by module, most used first', () => {
    expect(groupUsages(withDeps.usages).map((g) => [g.module, g.sites.length])).toEqual([['dash', 2], ['settings', 1]])
  })
})

describe('reports and comparison', () => {
  it('sorts duplicate groups by total usages and filters by reason', () => {
    const s = scanOf(scan.components, { duplicates: [
      { id: 'g1', reason: 'similar', similarity: 0.8, components: [legacy.id, 'gone#X'], explanation: '' },
      { id: 'g2', reason: 'same-name', similarity: 1, components: [id('Button'), id('Card')], explanation: '' },
    ] })
    const rows = duplicateRows(s, index, 'all')
    expect(rows.map((r) => [r.group.id, r.totalUsages, r.missing])).toEqual([['g2', 4, 0], ['g1', 0, 1]])
    expect(duplicateRows(s, index, 'similar').map((r) => r.group.id)).toEqual(['g1'])
  })
  it('exports unused components as CSV', () => {
    expect(unusedCsv(scan, index).split('\n')[1]).toBe('LegacyPanel,src/ui/LegacyPanel.tsx,1,UI,Function,no,High,"No references, ""anywhere"""')
  })
  const sum = (sid: string, at: string, label = 'app.zip'): ScanSummary => ({ id: sid, createdAt: at, source: { kind: 'zip', label }, stats: scan.stats })
  it('picks the latest scan and the previous one of the same source', () => {
    const list = [sum('c', '2026-12-03'), sum('other', '2026-12-02', 'other.zip'), sum('a', '2026-12-01')]
    expect(defaultComparePair(list)).toEqual({ before: 'a', after: 'c' })
    expect(defaultComparePair(list, 'other')).toEqual({ before: 'a', after: 'c' })
    expect(defaultComparePair([sum('x', '2026-12-02', 'x.zip'), sum('y', '2026-12-01', 'y.zip')])).toEqual({ before: 'y', after: 'x' })
    expect(defaultComparePair([sum('a', '2026-12-01')])).toBeNull()
  })
  it('writes the diff as Markdown', () => {
    const md = diffMarkdown({ from: 'a', to: 'c', added: [card], removed: [], changed: [{ id: id('Button'), name: 'Button', file: 'src/ui/Button.tsx', changes: ['Prop added: size'] }], usageChanges: [{ id: id('Button'), name: 'Button', before: 5, after: 3 }], filesAdded: 1, filesRemoved: 0, filesChanged: 2 }, sum('a', '2026-12-01T10:00:00Z'), sum('c', '2026-12-03T10:00:00Z'))
    expect(md).toContain('- Components added: 1')
    expect(md).toContain('- `Card` in `src/ui/Card.tsx`')
    expect(md).toContain('  - Prop added: size')
    expect(md).toContain('| `Button` | 5 | 3 | −2 |')
    expect(md).toContain('## Removed components\n\nNone.')
  })
})

describe('scanNotes', () => {
  const base = { files: [], unsupported: [], warnings: [] } as Pick<ScanResult, 'files' | 'unsupported' | 'warnings'>
  it('treats empty files, convention imports and partial props as notes, not gaps', () => {
    const r = scanNotes({ ...base,
      unsupported: [{ path: 'a/Empty.vue', reason: 'The file is empty' }, { path: 'a/Style.vue', reason: 'No <template> or <script> block was found, so there is no component to analyse' }],
      warnings: ['Some imports were resolved by convention ("@/…" or bare project paths mapped to the source folder) because no tsconfig/jsconfig paths entry matched them.', "928 components are only partially analysed (props defined in other packages or wrapped by higher-order components); see each component's notes."] })
    expect(r.gaps).toEqual([])
    expect(r.notes.map((n) => n.id)).toEqual(['w0', 'w1', 'empty'])
    expect(r.notes[1].text).toMatch(/Usage counts are not affected/)
    expect(r.notes[2].files).toHaveLength(2)
  })
  it('keeps what lowers counts as gaps, with a fix for unresolved imports', () => {
    const r = scanNotes({ ...base,
      files: [{ path: 'a/Bad.vue', hash: 'x', language: 'vue', bytes: 1, parsed: false, error: 'Unexpected token' }] as ScanResult['files'],
      unsupported: [{ path: 'a/Big.js', reason: 'File is 900 KB, above the 512 KB limit, and was skipped' }],
      warnings: ['94 import sources could not be matched to a scanned file or a declared dependency ("@packages/utils", …); usages through them are not counted.', 'Something new'] })
    expect(r.gaps.map((g) => g.id)).toEqual(['w0', 'w1', 'parse', 'skipped'])
    expect(r.gaps[0].fix).toMatch(/vue.config.js/)
    expect(r.notes).toEqual([])
  })
})
