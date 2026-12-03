import { describe, expect, it } from 'vitest'
import type { CodeA11yFinding, ScanResult } from '../../codebase/types'
import {
  CATEGORIES, CODE_RULES, COVERAGE_NOTE, CSV_COLUMNS, DEFAULT_FILTER, MANUAL_CHECKS, categoryForUnknownRule, codebaseFindings, criteriaIn, csvCell, filterFindings, githubBlobUrl, groupFindings,
  manualProgress, paginate, rulesIn, sanitizeManualStore, setManualEntry, summarize, wcag, workspaceReportCsv, workspaceReportMarkdown, type ManualCheck, type WorkspaceFinding,
} from '..'

const code = (over: Partial<CodeA11yFinding>): CodeA11yFinding => ({ id: 'f1', rule: 'img-alt', wcag: '1.1.1', severity: 'fail', file: 'src/ui/Avatar.tsx', line: 12, column: 5, component: 'src/ui/Avatar.tsx#Avatar', message: 'img has no alt attribute', suggestion: 'Add alt text', snippet: '<img src={url} />', ...over })
const scan = (a11y: CodeA11yFinding[], repo?: ScanResult['source']['repo']): ScanResult => ({
  $format: 'dsg-scan', version: 1, id: 's1', createdAt: '2026-12-01T00:00:00.000Z', source: { kind: repo ? 'github' : 'zip', label: 'acme/app', repo },
  stats: { files: 1, parsedFiles: 1, skippedFiles: 0, components: 1, exportedComponents: 1, usages: 0, modules: 1, duplicateGroups: 0, unused: 0, cachedFiles: 0, durationMs: 1 },
  files: [], modules: [], duplicates: [], unused: [], unsupported: [], warnings: [], a11y,
  components: [{ id: 'src/ui/Avatar.tsx#Avatar', name: 'Avatar', file: 'src/ui/Avatar.tsx', line: 3, kind: 'function', exported: true, module: 'ui', props: [], variants: [], dependencies: [], externalDependencies: [], styleFiles: [], tokenRefs: [], usages: [], usageCount: 0, modules: [], hooks: [], elements: {}, loc: 10, fingerprint: 'x', status: 'analyzed', notes: [] }],
})

describe('codebaseFindings', () => {
  it('returns nothing without a scan', () => {
    expect(codebaseFindings(null)).toEqual([])
    expect(codebaseFindings(scan([]))).toEqual([])
  })

  it('maps severity, category, criterion and location', () => {
    const [f] = codebaseFindings(scan([code({})]))
    expect(f).toMatchObject({ id: 'cb:f1', source: 'codebase', category: 'image-alt', rule: 'img-alt', outcome: 'failure', title: 'img has no alt attribute', suggestion: 'Add alt text', snippet: '<img src={url} />' })
    expect(f.wcag).toEqual(wcag('1.1.1'))
    expect(f.affected).toMatchObject({ kind: 'source', label: 'src/ui/Avatar.tsx:12', file: 'src/ui/Avatar.tsx', line: 12, componentName: 'Avatar', href: '#/cb-inventory?c=src%2Fui%2FAvatar.tsx%23Avatar' })
  })

  it('maps warn and manual, and never produces a pass', () => {
    const list = codebaseFindings(scan([code({ id: 'a', severity: 'warn' }), code({ id: 'b', severity: 'manual' }), code({ id: 'c' })]))
    expect(list.map((f) => f.outcome)).toEqual(['warning', 'manual', 'failure'])
    expect(list.some((f) => f.outcome === 'pass')).toBe(false)
  })

  it('maps every known rule slug to its category', () => {
    const expected: Record<string, string> = {
      'img-alt': 'image-alt', 'control-name': 'accessible-names', 'form-label': 'form-labels', 'interactive-semantics': 'interactive-semantics', 'link-href': 'interactive-semantics',
      'keyboard-handler': 'keyboard', 'positive-tabindex': 'keyboard', autofocus: 'keyboard', 'dialog-semantics': 'dialog-semantics', 'heading-order': 'heading-hierarchy', 'focus-visible': 'focus-visibility', 'error-message': 'error-messaging',
    }
    expect(Object.keys(CODE_RULES).sort()).toEqual(Object.keys(expected).sort())
    for (const [rule, category] of Object.entries(expected)) {
      expect(codebaseFindings(scan([code({ rule, wcag: CODE_RULES[rule].wcag })]))[0].category).toBe(category)
      expect(() => wcag(CODE_RULES[rule].wcag)).not.toThrow()
    }
  })

  it('keeps unknown rules with their own text in the closest category', () => {
    const [f] = codebaseFindings(scan([code({ rule: 'svg-title', wcag: '1.1.1', message: 'svg has no title' })]))
    expect(f).toMatchObject({ category: 'image-alt', ruleName: 'Svg title', title: 'svg has no title' })
    expect(categoryForUnknownRule('mystery', '2.4.7')).toBe('focus-visibility')
    expect(categoryForUnknownRule('mystery', '0.0.0')).toBe('interactive-semantics')
  })

  it('does not invent a criterion for an id outside WCAG 2.2', () => {
    const [known] = codebaseFindings(scan([code({ wcag: '9.9.9' })]))
    expect(known.wcag.id).toBe('1.1.1')
    const [unknown] = codebaseFindings(scan([code({ rule: 'mystery', wcag: '9.9.9' })]))
    expect(unknown.wcag).toMatchObject({ id: '9.9.9', level: 'unknown' })
  })

  it('keeps ids unique when the scanner repeats one', () => {
    const list = codebaseFindings(scan([code({}), code({})]))
    expect(new Set(list.map((f) => f.id)).size).toBe(2)
  })

  it('links to findings outside a component by file only', () => {
    const [f] = codebaseFindings(scan([code({ component: undefined })]))
    expect(f.affected.href).toBeUndefined()
    expect(f.affected.componentName).toBeUndefined()
  })
})

describe('githubBlobUrl', () => {
  it('builds a blob link from sha, falling back to ref', () => {
    expect(githubBlobUrl(scan([], { owner: 'acme', name: 'app', ref: 'main', sha: 'abc123' }), 'src/ui/Avatar.tsx', 12)).toBe('https://github.com/acme/app/blob/abc123/src/ui/Avatar.tsx#L12')
    expect(githubBlobUrl(scan([], { owner: 'acme', name: 'app', ref: 'main' }), 'src/a b.tsx', 3)).toBe('https://github.com/acme/app/blob/main/src/a%20b.tsx#L3')
  })
  it('is null without a repository', () => {
    expect(githubBlobUrl(scan([]), 'src/x.tsx', 1)).toBeNull()
    expect(githubBlobUrl(null, 'src/x.tsx', 1)).toBeNull()
  })
})

const finding = (over: Partial<WorkspaceFinding>): WorkspaceFinding => ({
  id: 'x', source: 'design-system', category: 'color-contrast', rule: 'ds-text-contrast', ruleName: 'Text contrast', wcag: wcag('1.4.3'), outcome: 'pass', title: 'text.primary on surface.default', explanation: 'e',
  affected: { kind: 'token-pair', label: 'text.primary on surface.default', token: 'text.primary', themeId: 'light', themeName: 'Light' }, ...over,
})
const sample: WorkspaceFinding[] = [
  finding({ id: '1' }),
  finding({ id: '2', outcome: 'failure', affected: { kind: 'token-pair', label: 'text.tertiary on surface.default', token: 'text.tertiary', themeId: 'dark', themeName: 'Dark' }, title: 'text.tertiary on surface.default' }),
  finding({ id: '3', outcome: 'warning', category: 'focus-visibility', rule: 'ds-focus-ring-contrast', ruleName: 'Focus ring contrast', wcag: wcag('1.4.11'), alsoWcag: [wcag('2.4.7')] }),
  finding({ id: '4', source: 'generated-component', outcome: 'failure', category: 'form-labels', rule: 'cmp-form-label', ruleName: 'Form fields have a label', wcag: wcag('3.3.2'), title: '"Input" has no label', affected: { kind: 'component', label: 'Signup form', componentId: 'c1' } }),
  finding({ id: '5', source: 'generated-component', outcome: 'pass', category: 'form-labels', rule: 'cmp-form-label', ruleName: 'Form fields have a label', wcag: wcag('3.3.2'), affected: { kind: 'component', label: 'Signup form', componentId: 'c1' } }),
  finding({ id: '6', source: 'codebase', outcome: 'manual', category: 'keyboard', rule: 'keyboard-handler', ruleName: 'Mouse actions have a keyboard equivalent', wcag: wcag('2.1.1'), affected: { kind: 'source', label: 'src/a.tsx:3', file: 'src/a.tsx', line: 3 } }),
  finding({ id: '7', source: 'codebase', outcome: 'failure', category: 'image-alt', rule: 'img-alt', ruleName: 'Images have alternative text', wcag: wcag('1.1.1'), affected: { kind: 'source', label: 'src/a.tsx:9', file: 'src/a.tsx', line: 9, componentId: 'src/a.tsx#A', componentName: 'A' } }),
]
const checks: ManualCheck[] = [
  { id: 'm1', category: 'keyboard', title: 'Keyboard', what: '', steps: ['a', 'b'], wcag: wcag('2.1.1') },
  { id: 'm2', category: 'keyboard', title: 'Trap', what: '', steps: ['a', 'b'], wcag: wcag('2.1.2') },
  { id: 'm3', category: 'general', title: 'Reflow', what: '', steps: ['a', 'b'], wcag: wcag('1.4.10') },
  { id: 'm4', category: 'image-alt', title: 'Alt quality', what: '', steps: ['a', 'b'], wcag: wcag('1.1.1') },
]

describe('summarize', () => {
  it('counts automated outcomes by total, category and source', () => {
    const s = summarize(sample, {}, [])
    expect(s.totals).toEqual({ pass: 2, warning: 1, failure: 3, manual: 1 })
    expect(s.bySource['design-system']).toEqual({ pass: 1, warning: 1, failure: 1, manual: 0 })
    expect(s.bySource['generated-component']).toEqual({ pass: 1, warning: 0, failure: 1, manual: 0 })
    expect(s.bySource.codebase).toEqual({ pass: 0, warning: 0, failure: 1, manual: 1 })
    expect(s.byCategory['form-labels']).toEqual({ pass: 1, warning: 0, failure: 1, manual: 0 })
    expect(s.byCategory['dialog-semantics']).toEqual({ pass: 0, warning: 0, failure: 0, manual: 0 })
    expect(s.automatedChecks).toBe(6)
    expect(s.scannerManual).toBe(1)
  })

  it('sums to the number of findings in every breakdown', () => {
    const s = summarize(sample, {}, [])
    const sum = (c: Record<string, number>) => Object.values(c).reduce((a, b) => a + b, 0)
    expect(sum(s.totals)).toBe(sample.length)
    expect(Object.values(s.bySource).reduce((a, c) => a + sum(c), 0)).toBe(sample.length)
    expect(CATEGORIES.reduce((a, c) => a + sum(s.byCategory[c.id]), 0)).toBe(sample.length)
  })

  it('adds unreviewed checklist items to "needs manual review" and keeps reviewer statuses apart', () => {
    const s = summarize(sample, { m1: { status: 'pass' }, m4: { status: 'fail', note: 'Hero image' } }, checks)
    expect(s.manualReview).toEqual({ total: 4, reviewed: 2, pass: 1, fail: 1, na: 0, notReviewed: 2 })
    expect(s.totals.manual).toBe(1 + 2)
    expect(s.totals.pass).toBe(2)
    expect(s.totals.failure).toBe(3)
    expect(s.byCategory.keyboard.manual).toBe(1 + 1)
    expect(s.byCategory['image-alt'].manual).toBe(0)
    expect(s.checklistOpen.general).toBe(1)
    expect(s.checklistOpen.keyboard).toBe(1)
  })

  it('is all zero for no findings and no checklist', () => {
    const s = summarize([], undefined, [])
    expect(s.totals).toEqual({ pass: 0, warning: 0, failure: 0, manual: 0 })
    expect(s.manualReview.total).toBe(0)
  })
})

describe('filterFindings and groupFindings', () => {
  it('hides passes by default', () => {
    expect(filterFindings(sample, DEFAULT_FILTER).map((f) => f.id)).toEqual(['2', '3', '4', '6', '7'])
    expect(filterFindings(sample, { ...DEFAULT_FILTER, outcome: 'all' })).toHaveLength(7)
    expect(filterFindings(sample, { ...DEFAULT_FILTER, outcome: 'pass' }).map((f) => f.id)).toEqual(['1', '5'])
  })
  it('filters by category, criterion (including related), theme, rule and text', () => {
    expect(filterFindings(sample, { ...DEFAULT_FILTER, category: 'form-labels' }).map((f) => f.id)).toEqual(['4'])
    expect(filterFindings(sample, { ...DEFAULT_FILTER, criterion: '2.4.7' }).map((f) => f.id)).toEqual(['3'])
    expect(filterFindings(sample, { ...DEFAULT_FILTER, themeId: 'dark' }).map((f) => f.id)).toEqual(['2', '4', '6', '7'])
    expect(filterFindings(sample, { ...DEFAULT_FILTER, rule: 'img-alt' }).map((f) => f.id)).toEqual(['7'])
    expect(filterFindings(sample, { ...DEFAULT_FILTER, query: 'signup LABEL' }).map((f) => f.id)).toEqual(['4'])
    expect(filterFindings(sample, { ...DEFAULT_FILTER, query: 'nothing matches this' })).toEqual([])
  })
  it('groups by rule, worst first', () => {
    const groups = groupFindings(filterFindings(sample, { ...DEFAULT_FILTER, outcome: 'all' }), 'rule')
    expect(groups.reduce((n, g) => n + g.findings.length, 0)).toBe(7)
    expect(groups[groups.length - 1].key).toBe('keyboard-handler')
    const text = groups.find((g) => g.key === 'ds-text-contrast')!
    expect(text.counts).toEqual({ pass: 1, warning: 0, failure: 1, manual: 0 })
    expect(text.findings[0].outcome).toBe('failure')
  })
  it('groups by affected component, token or file', () => {
    const groups = groupFindings(sample, 'affected')
    expect(groups.find((g) => g.key === 'component:c1')!.findings).toHaveLength(2)
    expect(groups.find((g) => g.key === 'token:text.primary')!.findings).toHaveLength(2)
    expect(groups.find((g) => g.key === 'file:src/a.tsx')!.findings).toHaveLength(1)
    expect(groups.find((g) => g.key === 'code:src/a.tsx#A')!.label).toBe('A')
  })
  it('lists the criteria and rules present', () => {
    expect(criteriaIn(sample).map((c) => c.id)).toEqual(['1.1.1', '1.4.3', '1.4.11', '2.1.1', '2.4.7', '3.3.2'])
    expect(rulesIn(sample).map((r) => r.rule)).toContain('cmp-form-label')
  })
})

describe('paginate', () => {
  const items = Array.from({ length: 120 }, (_, i) => i)
  it('windows the list', () => {
    expect(paginate(items, 1, 50)).toMatchObject({ page: 1, pages: 3, from: 1, to: 50 })
    expect(paginate(items, 3, 50).items).toHaveLength(20)
  })
  it('clamps the page', () => {
    expect(paginate(items, 99, 50).page).toBe(3)
    expect(paginate(items, 0, 50).page).toBe(1)
    expect(paginate([], 4, 50)).toMatchObject({ page: 1, pages: 1, from: 0, to: 0, items: [] })
  })
})

describe('manual checklist', () => {
  it('has well-formed checks with unique ids and two to four steps', () => {
    expect(new Set(MANUAL_CHECKS.map((c) => c.id)).size).toBe(MANUAL_CHECKS.length)
    for (const c of MANUAL_CHECKS) {
      expect(c.steps.length).toBeGreaterThanOrEqual(2)
      expect(c.steps.length).toBeLessThanOrEqual(4)
      expect(c.what.length).toBeGreaterThan(20)
    }
    for (const id of ['2.4.11', '4.1.3', '1.4.10', '1.4.4', '2.5.7', '2.5.8', '2.1.2']) expect(MANUAL_CHECKS.some((c) => c.wcag.id === id)).toBe(true)
  })
  it('sets, annotates and clears entries per design system', () => {
    let store = setManualEntry({}, 'ds1', 'm1', { status: 'fail' }, 't1')
    store = setManualEntry(store, 'ds1', 'm1', { note: 'Menu cannot be opened' }, 't2')
    store = setManualEntry(store, 'ds2', 'm1', { status: 'pass' }, 't3')
    expect(store.ds1.m1).toEqual({ status: 'fail', note: 'Menu cannot be opened', at: 't2' })
    expect(store.ds2.m1.status).toBe('pass')
    store = setManualEntry(store, 'ds1', 'm1', { status: 'not-reviewed', note: '' }, 't4')
    expect(store.ds1.m1).toBeUndefined()
    expect(manualProgress(store.ds2, checks)).toMatchObject({ total: 4, reviewed: 1, pass: 1, notReviewed: 3 })
  })
  it('drops malformed stored data', () => {
    expect(sanitizeManualStore(null)).toEqual({})
    expect(sanitizeManualStore([1, 2])).toEqual({})
    expect(sanitizeManualStore({ ds1: { a: { status: 'pass', note: 5 }, b: { status: 'maybe' }, c: 'x' }, ds2: 'nope' })).toEqual({ ds1: { a: { status: 'pass', note: undefined, at: undefined } } })
  })
})

describe('reports', () => {
  const input = { systemName: 'Northstar', findings: sample, manual: { m1: { status: 'fail' as const, note: 'Menu, row | actions' } }, codebaseLabel: 'acme/app', generatedAt: '2026-12-03T00:00:00.000Z', checks }
  it('markdown states coverage, separates manual results and does not claim conformance', () => {
    const md = workspaceReportMarkdown(input)
    expect(md).toContain(COVERAGE_NOTE)
    expect(md).toContain('not a statement of WCAG conformance')
    expect(md).toContain('## Manual review (set by a reviewer, not automated)')
    expect(md).toContain('1 of 4 reviewed')
    expect(md).toContain('| Product codebase | 1 | 0 | 1 | Not counted |')
    expect(md).toContain('Menu, row \\| actions')
    expect(md).not.toMatch(/\d+%/)
    expect(md).not.toMatch(/compliant|conforms to/i)
  })
  it('markdown says when no codebase is connected', () => {
    const md = workspaceReportMarkdown({ ...input, findings: sample.filter((f) => f.source !== 'codebase'), codebaseLabel: null })
    expect(md).toContain('No codebase connected.')
  })
  it('csv has one row per finding and per checklist item, labelled automated or manual', () => {
    const csv = workspaceReportCsv(input)
    const rows = csv.trim().split('\r\n')
    expect(rows[0]).toBe(CSV_COLUMNS.join(','))
    expect(rows).toHaveLength(1 + sample.length + checks.length)
    expect(rows.filter((r) => r.startsWith('automated,'))).toHaveLength(sample.length)
    expect(rows.filter((r) => r.startsWith('manual review,'))).toHaveLength(checks.length)
    expect(csv).toContain('"Menu, row | actions"')
    expect(csv).toContain('"""Input"" has no label"')
  })
  it('csv cells are quoted and formula-safe', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"')
    expect(csvCell('-1')).toBe("'-1")
    expect(csvCell(undefined)).toBe('')
    expect(csvCell(12)).toBe('12')
  })
})
