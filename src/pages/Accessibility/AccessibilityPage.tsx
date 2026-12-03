import { useCallback, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, FolderGit2, Loader2, Shapes } from 'lucide-react'
import type { PageProps } from '../../App'
import type { RouteId } from '../../hooks/useHashRoute'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { auditAccessibility } from '../../engine/a11y'
import { slugFilename } from '../../engine/exporters'
import { useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import { useActiveScan } from '../../codebase/store'
import {
  CATEGORY_NAME, DEFAULT_FILTER, SOURCE_LABEL, builtInLibraryFindings, codebaseFindings, customComponentFindings, designSystemFindings, paginate, summarize,
  workspaceReportCsv, workspaceReportMarkdown,
  type CategoryId, type FindingFilter, type FindingSource, type GroupBy, type Outcome, type WorkspaceFinding,
} from '../../accessibility'
import { Button, Card, EmptyState, Menu, PageHeader, Tabs } from '../../components/common'
import { downloadText } from '../../utils/download'
import { FindingRow, type FindingActions } from './FindingRow'
import { FindingsView } from './FindingsView'
import { DEFAULT_MANUAL_FILTER, OUTCOME_PLURAL, type ManualFilter } from './constants'
import { ManualTab } from './ManualTab'
import { OverviewTab, type OverviewProps } from './OverviewTab'
import { Notice } from './ui'
import { useManualReview } from './useManualReview'

type TabId = 'overview' | 'system' | 'components' | 'codebase' | 'manual'
const TAB_IDS: TabId[] = ['overview', 'system', 'components', 'codebase', 'manual']
const TAB_OF: Record<FindingSource, TabId> = { 'design-system': 'system', 'generated-component': 'components', codebase: 'codebase' }
const TAB_LABEL: Record<TabId, string> = { overview: 'Overview', system: 'Design system', components: 'Generated components', codebase: 'Product codebase', manual: 'Manual review' }

/** Source a finding id or rule id belongs to, from the prefixes the adapters use */
function sourceOfId(id: string | null, kind: 'finding' | 'rule'): FindingSource | null {
  if (!id) return null
  if (kind === 'finding') return id.startsWith('ds:') ? 'design-system' : id.startsWith('gc:') || id.startsWith('lib:') ? 'generated-component' : id.startsWith('cb:') ? 'codebase' : null
  return id.startsWith('ds-') ? 'design-system' : id.startsWith('cmp-') || id.startsWith('lib-') ? 'generated-component' : 'codebase'
}

interface DeepLink { tab: TabId; rule: string | null; focusId: string | null; source: FindingSource | null }
function readDeepLink(): DeepLink {
  const tabParam = readQueryParamOnce('tab')
  const rule = readQueryParamOnce('rule')
  const focusId = readQueryParamOnce('f')
  const focusSource = sourceOfId(focusId, 'finding')
  const ruleSource = sourceOfId(rule, 'rule')
  // A linked finding decides the tab: it can only be shown in its own source's list
  const tab = focusSource ? TAB_OF[focusSource] : (TAB_IDS as string[]).includes(tabParam ?? '') ? (tabParam as TabId) : ruleSource ? TAB_OF[ruleSource] : 'overview'
  return { tab, rule, focusId, source: (Object.keys(TAB_OF) as FindingSource[]).find((s) => TAB_OF[s] === tab) ?? null }
}

const PAGE_SIZE = 50

/** Scanner findings that need a person, listed under the checklist */
function ScannerManualList({ findings, actions, connected }: { findings: WorkspaceFinding[]; actions: FindingActions; connected: boolean }) {
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const toggle = useCallback((id: string) => setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n }), [])
  const headingRef = useRef<HTMLHeadingElement>(null)
  const w = paginate(findings, page, PAGE_SIZE)
  const go = (p: number) => { setPage(p); window.setTimeout(() => headingRef.current?.focus(), 0) }
  return (
    <section aria-labelledby="a11y-scanner-manual">
      <h2 id="a11y-scanner-manual" ref={headingRef} tabIndex={-1} className="rounded text-[15px] font-semibold text-ink">Flagged by the code scanner</h2>
      <p className="mb-3 mt-1 max-w-[640px] text-[12.5px] leading-[1.5] text-ink-2">Places in the product source where the scanner found something it cannot decide from code alone. Each links to its location. They have no reviewer status: fix or confirm them in the code and scan again.</p>
      {findings.length === 0 ? (
        <Notice>{connected ? 'The scanner flagged nothing for manual review in this category.' : 'No codebase connected, so there are no scanner findings to review.'}</Notice>
      ) : (
        <>
          <Card padded={false} as="div" className="overflow-hidden">
            <ul>{w.items.map((f) => <FindingRow key={f.id} f={f} open={expanded.has(f.id)} onToggle={toggle} actions={actions} />)}</ul>
          </Card>
          {w.pages > 1 && (
            <nav aria-label="Scanner findings pages" className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12.5px] tabular text-ink-2">Showing {w.from} to {w.to} of {findings.length}. Page {w.page} of {w.pages}</p>
              <div className="flex items-center gap-2">
                <Button size="sm" icon={<ChevronLeft size={14} aria-hidden />} disabled={w.page <= 1} onClick={() => go(w.page - 1)}>Previous</Button>
                <Button size="sm" iconRight={<ChevronRight size={14} aria-hidden />} disabled={w.page >= w.pages} onClick={() => go(w.page + 1)}>Next</Button>
              </div>
            </nav>
          )}
        </>
      )}
    </section>
  )
}

export default function AccessibilityPage({ onNavigate, onGo }: PageProps) {
  const { active, updateActive, setActiveTheme } = useDesignSystem()
  const { toast } = useToast()
  const { components } = useComponentLibrary()
  const { scan, loading: scanLoading } = useActiveScan()
  const manual = useManualReview(active.id, active.name)

  const [link] = useState(readDeepLink)
  const [tab, setTab] = useState<TabId>(link.tab)
  const [filters, setFilters] = useState<Record<FindingSource, FindingFilter>>(() => {
    const base = (s: FindingSource): FindingFilter => (link.source === s && (link.rule || link.focusId) ? { ...DEFAULT_FILTER, outcome: 'all', rule: link.rule ?? 'all' } : DEFAULT_FILTER)
    return { 'design-system': base('design-system'), 'generated-component': base('generated-component'), codebase: base('codebase') }
  })
  const [groupBy, setGroupBy] = useState<Record<FindingSource | 'all', GroupBy>>({ 'design-system': 'rule', 'generated-component': 'affected', codebase: 'rule', all: 'rule' })
  const [drill, setDrill] = useState<{ filter: FindingFilter; source: FindingSource | 'all' } | null>(null)
  const [manualFilter, setManualFilter] = useState<ManualFilter>(DEFAULT_MANUAL_FILTER)
  const panelRef = useRef<HTMLDivElement>(null)
  /** After a count or a link changes the view, focus follows to the new panel so keyboard and screen reader users land in it */
  const focusPanel = () => window.setTimeout(() => panelRef.current?.focus(), 0)

  // Each source is audited on its own inputs, so editing a token does not re-run the codebase mapping and vice versa
  const report = useMemo(() => auditAccessibility(active), [active])
  const systemFindings = useMemo(() => designSystemFindings(active, report), [active, report])
  const libraryFindings = useMemo(() => builtInLibraryFindings(), [])
  const customFindings = useMemo(() => customComponentFindings(components, active), [components, active])
  const componentFindings = useMemo(() => [...customFindings, ...libraryFindings], [customFindings, libraryFindings])
  const codeFindings = useMemo(() => codebaseFindings(scan), [scan])
  const all = useMemo(() => [...systemFindings, ...componentFindings, ...codeFindings], [systemFindings, componentFindings, codeFindings])
  const summary = useMemo(() => summarize(all, manual.state), [all, manual.state])
  const scannerManual = useMemo(() => codeFindings.filter((f) => f.outcome === 'manual' && (manualFilter.category === 'all' || f.category === manualFilter.category)), [codeFindings, manualFilter.category])
  const themes = useMemo(() => active.themes.map((t) => ({ id: t.id, name: t.name })), [active.themes])

  const applyFix = useCallback((f: WorkspaceFinding) => {
    const fix = f.fix
    if (!fix) return
    updateActive((ds) => ({ ...ds, themes: ds.themes.map((t) => (t.id === fix.themeId ? { ...t, semantic: { ...t.semantic, [fix.token]: fix.value } } : t)) }))
    toast({ title: `${fix.token} set to ${fix.value}`, description: `${fix.themeName}: now ${fix.ratio}:1 against ${fix.against}. The audit has been run again.` })
  }, [updateActive, toast])
  const openTheme = useCallback((themeId: string, token: string) => {
    if (active.activeThemeId !== themeId) setActiveTheme(themeId)
    onGo(`#/themes?token=${encodeURIComponent(token)}`)
  }, [active.activeThemeId, setActiveTheme, onGo])
  const actions = useMemo<FindingActions>(() => ({ scan, onApplyFix: applyFix, onOpenTheme: openTheme }), [scan, applyFix, openTheme])

  const changeTab = (next: TabId) => { setTab(next); if (next !== 'overview') setDrill(null) }
  const open: OverviewProps['onOpen'] = ({ source, outcome, category }) => {
    const filter: FindingFilter = { ...DEFAULT_FILTER, outcome, category: category ?? 'all' }
    if (source) { setFilters((f) => ({ ...f, [source]: filter })); setTab(TAB_OF[source]); setDrill(null) } else setDrill({ filter, source: 'all' })
    focusPanel()
  }
  const openManual: OverviewProps['onOpenManual'] = ({ category }) => { setManualFilter({ category: category ?? 'all', status: 'all' }); setDrill(null); setTab('manual'); focusPanel() }

  const exportReport = (format: 'md' | 'csv') => {
    const input = { systemName: active.name, findings: all, manual: manual.state, codebaseLabel: scan?.source.label ?? null }
    const filename = slugFilename(active, format === 'md' ? 'accessibility-report.md' : 'accessibility-report.csv')
    downloadText(filename, format === 'md' ? workspaceReportMarkdown(input) : workspaceReportCsv(input), format === 'md' ? 'text/markdown' : 'text/csv')
    toast({ title: `Downloaded ${filename}`, description: 'Manual review statuses are included and labelled as manual.' })
  }

  const issueCount = (s: FindingSource) => summary.bySource[s].failure + summary.bySource[s].warning
  const builtInCount = new Set(libraryFindings.map((f) => f.affected.componentId)).size
  const sourceInfo: OverviewProps['sourceInfo'] = {
    'design-system': { detail: `${active.name}, ${themes.length} ${themes.length === 1 ? 'theme' : 'themes'}, target WCAG 2.2 ${report.target.toUpperCase()}` },
    'generated-component': {
      detail: components.length ? `${components.length} custom, ${builtInCount} built-in library components` : `${builtInCount} built-in library components. No custom components yet`,
      action: components.length ? undefined : <Button size="xs" onClick={() => onNavigate('cg-gallery' as RouteId)}>Create a component</Button>,
    },
    codebase: scanLoading ? { detail: 'Loading the scan', unavailable: true }
      : scan ? { detail: `${scan.source.label}, scanned ${new Date(scan.createdAt).toLocaleDateString()}` }
        : { detail: 'No codebase connected', unavailable: true, action: <Button size="xs" onClick={() => onNavigate('cb-sources' as RouteId)}>Connect a codebase</Button> },
  }

  const drillTitle = drill ? `${drill.filter.category === 'all' ? 'All categories' : CATEGORY_NAME[drill.filter.category as CategoryId]}: ${drill.filter.outcome === 'issues' ? 'open findings' : drill.filter.outcome === 'all' ? 'all findings' : OUTCOME_PLURAL[drill.filter.outcome as Outcome].toLowerCase()}` : ''

  const sourceView = (source: FindingSource, findings: WorkspaceFinding[], extra: { empty?: React.ReactNode; note?: React.ReactNode; affectedLabel: string; themed?: boolean }) => (
    <FindingsView
      key={source}
      title={`${SOURCE_LABEL[source]} findings`}
      findings={findings}
      filter={filters[source]}
      onFilter={(next) => setFilters((f) => ({ ...f, [source]: next }))}
      groupBy={groupBy[source]}
      onGroupBy={(g) => setGroupBy((s) => ({ ...s, [source]: g }))}
      actions={actions}
      themes={extra.themed ? themes : undefined}
      focusId={link.source === source ? link.focusId : null}
      empty={extra.empty}
      note={extra.note}
      affectedLabel={extra.affectedLabel}
    />
  )

  return (
    <>
      <PageHeader
        title="Accessibility"
        description="Findings from the design system, generated components and the product codebase in one place, with a checklist for what only a person can verify. Automated checks cover only part of WCAG 2.2 AA; passing them is not a conformance claim."
        actions={
          <Menu
            label="Export accessibility report"
            trigger={(p) => <Button {...p} size="sm" icon={<Download size={14} aria-hidden />}>Export report</Button>}
            items={[
              { id: 'md', label: 'Markdown (.md)', icon: <FileText aria-hidden />, disabled: scanLoading, onSelect: () => exportReport('md') },
              { id: 'csv', label: 'CSV (.csv), all findings', icon: <FileSpreadsheet aria-hidden />, disabled: scanLoading, onSelect: () => exportReport('csv') },
            ]}
          />
        }
      />

      <Tabs<TabId>
        ariaLabel="Accessibility workspace"
        value={tab}
        onChange={changeTab}
        className="mb-5"
        items={[
          { id: 'overview', label: TAB_LABEL.overview },
          { id: 'system', label: TAB_LABEL.system, count: issueCount('design-system') },
          { id: 'components', label: TAB_LABEL.components, count: issueCount('generated-component') },
          { id: 'codebase', label: TAB_LABEL.codebase, count: scan ? issueCount('codebase') : undefined },
          { id: 'manual', label: TAB_LABEL.manual, count: summary.totals.manual },
        ]}
      />
      <p className="sr-only">Tab counts are open failures and warnings for each source, and items waiting for manual review.</p>

      <div ref={panelRef} role="tabpanel" tabIndex={-1} aria-label={drill && tab === 'overview' ? drillTitle : TAB_LABEL[tab]} className="rounded-card focus:outline-none">
        {tab === 'overview' && !drill && <OverviewTab summary={summary} onOpen={open} onOpenManual={openManual} sourceInfo={sourceInfo} />}

        {tab === 'overview' && drill && (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button size="sm" icon={<ArrowLeft size={14} aria-hidden />} onClick={() => { setDrill(null); focusPanel() }}>Back to overview</Button>
              <h2 className="text-[15px] font-semibold text-ink">{drillTitle}</h2>
            </div>
            <FindingsView
              title="Findings from all sources"
              findings={all}
              filter={drill.filter}
              onFilter={(filter) => setDrill((d) => (d ? { ...d, filter } : d))}
              groupBy={groupBy.all}
              onGroupBy={(g) => setGroupBy((s) => ({ ...s, all: g }))}
              actions={actions}
              themes={themes}
              sourceFilter={{ value: drill.source, onChange: (source) => setDrill((d) => (d ? { ...d, source } : d)) }}
              note="Product codebase checks list issues found; passes are not counted for the codebase."
              affectedLabel="By affected item"
            />
          </>
        )}

        {tab === 'system' && (
          <>
            <h2 className="sr-only">Design system findings</h2>
            {sourceView('design-system', systemFindings, {
              themed: true, affectedLabel: 'By token',
              note: `Token pairs are measured in every theme against WCAG 2.2 ${report.target.toUpperCase()} (text ${report.textMinimum}:1, controls and focus ring 3:1). Disabled and decorative pairs are advisory because WCAG exempts them.`,
            })}
          </>
        )}

        {tab === 'components' && (
          <>
            <h2 className="sr-only">Generated component findings</h2>
            {components.length === 0 && (
              <EmptyState
                className="mb-4"
                icon={<Shapes size={18} aria-hidden />}
                title="No custom components yet"
                description="Components you build are checked for names, labels, focus states, keyboard access and contrast. The findings below come from the built-in library's registry metadata only."
                action={<Button size="sm" onClick={() => onNavigate('cg-gallery' as RouteId)}>Create a component</Button>}
              />
            )}
            {sourceView('generated-component', componentFindings, {
              themed: true, affectedLabel: 'By component',
              note: 'Checks read the component definitions; nothing is rendered. Built-in library components expose only their declared states and tokens, so they get two focus checks each.',
            })}
          </>
        )}

        {tab === 'codebase' && (
          <>
            <h2 className="sr-only">Product codebase findings</h2>
            {scanLoading ? (
              <p role="status" className="flex items-center gap-2 rounded-card border border-line bg-surface px-4 py-6 text-[13px] text-ink-2"><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />Loading the codebase scan</p>
            ) : !scan ? (
              <EmptyState
                icon={<FolderGit2 size={18} aria-hidden />}
                title="No codebase connected"
                description="Connect a repository or upload an archive to check product source for missing names, labels, alternative text, keyboard access and more."
                action={<Button size="sm" variant="primary" onClick={() => onNavigate('cb-sources' as RouteId)}>Connect a codebase</Button>}
              />
            ) : sourceView('codebase', codeFindings, {
              affectedLabel: 'By component',
              note: `Scan of ${scan.source.label} from ${new Date(scan.createdAt).toLocaleString()}. Codebase checks list issues found; passes are not counted.`,
              empty: (
                <EmptyState
                  title="The scanner reported no accessibility issues"
                  description={`No rule that ran on ${scan.source.label} found a problem. Passes are not counted for the codebase and static rules cover only part of WCAG 2.2 AA, so this does not mean the product conforms.`}
                  action={<Button size="sm" onClick={() => changeTab('manual')}>Open manual review</Button>}
                />
              ),
            })}
          </>
        )}

        {tab === 'manual' && (
          <ManualTab
            state={manual.state}
            onUpdate={manual.update}
            filter={manualFilter}
            onFilter={setManualFilter}
            scannerSection={scanLoading ? null : <ScannerManualList key={manualFilter.category} findings={scannerManual} actions={actions} connected={Boolean(scan)} />}
          />
        )}
      </div>
    </>
  )
}
