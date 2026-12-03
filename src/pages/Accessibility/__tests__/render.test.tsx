import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createExampleSystem } from '../../../engine/generator'
import { ToastProvider } from '../../../hooks/useToast'
import { createComponent } from '../../../component-generator/engine'
import type { ScanResult } from '../../../codebase/types'
import { COVERAGE_NOTE, DEFAULT_FILTER, MANUAL_CHECKS, builtInLibraryFindings, codebaseFindings, customComponentFindings, designSystemFindings, summarize } from '../../../accessibility'
import { FindingsView } from '../FindingsView'
import { OverviewTab } from '../OverviewTab'
import { ManualTab } from '../ManualTab'

const ds = createExampleSystem()
const broken = { ...ds, themes: ds.themes.map((t, i) => (i === 0 ? { ...t, semantic: { ...t.semantic, 'text.primary': 'neutral.200' } } : t)) }
const system = designSystemFindings(broken)
const components = [...customComponentFindings([createComponent({ name: 'Button', category: 'buttons', kind: 'button' })], ds), ...builtInLibraryFindings()]
const scan = {
  source: { kind: 'github', label: 'acme/app', repo: { owner: 'acme', name: 'app', ref: 'main' } }, components: [],
  a11y: [
    { id: 'a', rule: 'img-alt', wcag: '1.1.1', severity: 'fail', file: 'src/a.tsx', line: 3, column: 1, message: 'img has no alt', suggestion: 'Add alt text', snippet: '<img src={url} />' },
    { id: 'b', rule: 'keyboard-handler', wcag: '2.1.1', severity: 'manual', file: 'src/b.tsx', line: 9, column: 1, message: 'Check the key handler', suggestion: 'Confirm Enter and Space work', snippet: '<div onClick={open} />' },
  ],
} as unknown as ScanResult
const code = codebaseFindings(scan)
const actions = { scan, onApplyFix: () => {}, onOpenTheme: () => {} }
const noop = () => {}
const render = (node: React.ReactNode) => renderToStaticMarkup(<ToastProvider>{node}</ToastProvider>)

describe('Accessibility workspace views', () => {
  it('overview states coverage, shows no score and never counts codebase passes', () => {
    const html = render(<OverviewTab summary={summarize([...system, ...components, ...code], {})} onOpen={noop} onOpenManual={noop} sourceInfo={{ 'design-system': { detail: 'x' }, 'generated-component': { detail: 'y' }, codebase: { detail: 'z' } }} />)
    expect(html).toContain(COVERAGE_NOTE)
    expect(html).toContain('Not counted')
    expect(html).toContain(`0 of ${MANUAL_CHECKS.length} reviewed`)
    const visible = html.replace(/<[^>]+>/g, ' ')
    expect(visible).not.toMatch(/\d+\s?%/)
    expect(visible).not.toMatch(/compliant|conformant|score of/i)
  })

  it('a deep-linked finding is expanded with its fix, before and after values', () => {
    const fixable = system.find((f) => f.fix)!
    const html = render(<FindingsView title="Design system findings" findings={system} filter={{ ...DEFAULT_FILTER, outcome: 'all' }} onFilter={noop} groupBy="rule" onGroupBy={noop} actions={actions} themes={ds.themes} focusId={fixable.id} affectedLabel="By token" />)
    expect(html).toContain('Suggested fix')
    expect(html).toContain(fixable.fix!.before)
    expect(html).toContain(fixable.fix!.value)
    expect(html).toContain(`Apply to ${fixable.fix!.themeName}`)
    expect(html).toContain('aria-expanded="true"')
    expect(html).toMatch(/role="status" aria-live="polite"[^>]*>Showing 1 to 50 of \d+ findings\./)
  })

  it('an all-clear list does not overclaim', () => {
    const html = render(<FindingsView title="Component findings" findings={components} filter={DEFAULT_FILTER} onFilter={noop} groupBy="affected" onGroupBy={noop} actions={actions} affectedLabel="By component" />)
    expect(html).toContain('No open issues from the automated checks in this view')
    expect(html).toContain('not a statement that the product conforms')
  })

  it('codebase findings link to GitHub in a new tab and offer the snippet', () => {
    const html = render(<FindingsView title="Codebase findings" findings={code} filter={DEFAULT_FILTER} onFilter={noop} groupBy="rule" onGroupBy={noop} actions={actions} focusId={code[0].id} affectedLabel="By component" />)
    expect(html).toContain('href="https://github.com/acme/app/blob/main/src/a.tsx#L3" target="_blank" rel="noreferrer"')
    expect(html).toContain('&lt;img src={url} /&gt;')
    expect(html).toContain('Copy file and line')
  })

  it('manual checklist shows progress and labelled status controls', () => {
    const html = render(<ManualTab state={{ 'kb-order': { status: 'fail', note: 'Skips the toolbar' } }} onUpdate={noop} filter={{ category: 'all', status: 'all' }} onFilter={noop} scannerSection={null} />)
    expect(html).toContain(`1 of ${MANUAL_CHECKS.length} reviewed`)
    expect(html).toContain('aria-label="Reviewer status for: Focus order follows the visual order"')
    expect(html).toContain(`Showing all ${MANUAL_CHECKS.length} checks.`)
  })
})
