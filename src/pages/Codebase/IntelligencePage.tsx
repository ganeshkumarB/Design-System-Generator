import { useDeferredValue, useMemo, useState } from 'react'
import { ArrowRight, Check, ChevronDown, Download, EyeOff, RotateCcw, X } from 'lucide-react'
import type { PageProps } from '../../App'
import { Badge, Button, EmptyState, PageHeader, SearchInput, SegmentedControl, Select, Tabs } from '../../components/common'
import { useDesignSystem } from '../../store/designSystemStore'
import { useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import { CANDIDATE_SOURCE_LABEL, designSystemCandidates, galleryCandidates } from '../../codebase/candidates'
import { ROLE_LABEL, buildIntelligence, planMarkdown, type ComponentRole, type Consolidation, type Recommendation, type ReviewDecision } from '../../codebase/intelligence'
import { sourceKey } from '../../codebase/store'
import { readJson, writeJson } from '../../workspace/storage'
import { downloadText } from '../../utils/download'
import { useToast } from '../../hooks/useToast'
import { cx } from '../../utils/format'
import { Chip, ComponentLink, Fact, FilePath, GoLink, Pager, ScanBar, ScanGate, type HeaderText } from './codebaseUi'
import { pageSlice, percent, plural, type ScanIndex } from './helpers'
import type { CodebaseContext } from './useCodebase'

const HEADER: HeaderText = {
  title: 'Design system match',
  description: 'Product components beside the closest design system component or gallery style, with what they share and where their tokens differ. Nothing is replaced: you review each suggestion yourself.',
}
const REVIEWS_KEY = 'dsg.codebase.reviews.v1'
const PER_PAGE = 20
type Reviews = Record<string, Record<string, ReviewDecision>>
type Tab = 'recommendations' | 'consolidation'
type DecisionFilter = 'open' | 'accepted' | 'dismissed' | 'all'
type MatchFilter = 'matched' | 'unmatched' | 'all'

const ACTION_LABEL: Record<Recommendation['action'], string> = { adopt: 'Strong match', review: 'Possible match', 'align-tokens': 'Tokens only', 'no-equivalent': 'No equivalent' }
const ACTION_TONE: Record<Recommendation['action'], 'success' | 'warning' | 'info' | 'neutral'> = { adopt: 'success', review: 'warning', 'align-tokens': 'info', 'no-equivalent': 'neutral' }
const VERDICT_LABEL = { same: 'Same colour', close: 'Close', different: 'No close token' } as const

function Swatch({ hex }: { hex: string }) {
  return <span aria-hidden className="inline-block h-3.5 w-3.5 shrink-0 rounded-[4px] border border-black/15 align-[-2px]" style={{ background: hex }} />
}

function Indicators({ rec }: { rec: Recommendation }) {
  return (
    <ul className="flex flex-col gap-2">
      {rec.indicators.map((i) => (
        <li key={i.key} className="grid grid-cols-[110px_minmax(0,1fr)] items-start gap-3 text-[12.5px]">
          <span className="font-medium text-ink-2">{i.label}</span>
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              <span aria-hidden className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full bg-accent-500" style={{ width: percent(i.score) }} /></span>
              <span className="tabular text-[12px] font-medium text-ink">{percent(i.score)}</span>
            </span>
            <span className="mt-0.5 block text-[12px] leading-[1.45] text-ink-3">{i.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function TokenDifferences({ rec, utilityClasses }: { rec: Recommendation; utilityClasses: number }) {
  const colours = rec.tokenDifferences.filter((d) => d.kind === 'hard-coded-colour')
  const unknown = rec.tokenDifferences.filter((d) => d.kind === 'unknown-variable')
  const matching = rec.tokenDifferences.filter((d) => d.kind === 'matching-variable')
  const utilityNote = utilityClasses > 0 && <p className="text-[12.5px] leading-[1.5] text-ink-3">It is styled with {plural(utilityClasses, 'utility class', 'utility classes')}. Those depend on the project's own theme configuration, which the scan does not read, so they are not compared with the tokens.</p>
  if (!rec.tokenDifferences.length) return <div className="flex flex-col gap-2"><p className="text-[12.5px] text-ink-3">No colour literals or CSS variables were found in this component.</p>{utilityNote}</div>
  return (
    <div className="flex flex-col gap-3 text-[12.5px]">
      {colours.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse text-left">
            <caption className="pb-1 text-left text-[12px] font-medium text-ink-2">Hard-coded colours and the closest design token</caption>
            <thead><tr className="border-b border-line text-[11.5px] text-ink-3"><th scope="col" className="py-1.5 pr-3 font-medium">In the product</th><th scope="col" className="py-1.5 pr-3 font-medium">Uses</th><th scope="col" className="py-1.5 pr-3 font-medium">Closest token</th><th scope="col" className="py-1.5 font-medium">Verdict</th></tr></thead>
            <tbody>
              {colours.map((d) => (
                <tr key={d.value} className="border-b border-line last:border-0">
                  <td className="py-1.5 pr-3 font-mono text-[11.5px] text-ink"><Swatch hex={d.value} /> {d.value}</td>
                  <td className="tabular py-1.5 pr-3 text-ink-2">{d.count}</td>
                  <td className="py-1.5 pr-3 font-mono text-[11.5px] text-ink">{d.nearest ? <><Swatch hex={d.nearest.hex} /> {d.nearest.path}</> : <span className="font-sans text-ink-3">Not a hex colour the app can compare</span>}</td>
                  <td className="py-1.5 text-ink-2">{d.nearest ? VERDICT_LABEL[d.nearest.verdict] : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {unknown.length > 0 && <p className="leading-[1.6] text-ink-2"><span className="font-medium text-ink">Variables the design system does not define:</span> {unknown.map((d) => <span key={d.value} className="mr-1.5"><Chip mono>{d.value}</Chip></span>)}</p>}
      {matching.length > 0 && <p className="leading-[1.6] text-ink-2"><span className="font-medium text-ink">Variables that match design tokens:</span> {matching.map((d) => <span key={d.value} className="mr-1.5"><Chip mono>{d.value}</Chip></span>)}</p>}
      {utilityNote}
    </div>
  )
}

function RecommendationRow({ rec, index, decision, onDecide, onGo }: { rec: Recommendation; index: ScanIndex; decision?: ReviewDecision; onDecide: (d: ReviewDecision | null) => void; onGo: PageProps['onGo'] }) {
  const [open, setOpen] = useState(false)
  const component = index.byId.get(rec.componentId)
  const panelId = `rec-panel-${rec.componentId.replace(/[^a-zA-Z0-9]/g, '-')}`
  const variants = component?.variants.flatMap((v) => v.values.map((x) => `${v.prop}: ${x}`)) ?? []
  return (
    <li className={cx('rounded-card border bg-surface shadow-card', decision === 'accepted' ? 'border-emerald-300' : 'border-line', decision === 'dismissed' && 'opacity-80')}>
      <div className="grid gap-x-5 gap-y-3 p-4 lg:grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)_auto] lg:items-center">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-ink-3">Product component</p>
          <h3 className="truncate text-[14px] font-semibold">{component ? <ComponentLink component={component} onGo={onGo} /> : rec.name}</h3>
          <p className="truncate"><FilePath path={rec.file} max={46} /></p>
          <p className="mt-0.5 text-[12px] text-ink-2"><span className="tabular font-medium text-ink">{rec.usageCount.toLocaleString()}</span> {rec.usageCount === 1 ? 'use' : 'uses'}{rec.modules.length > 0 && <> in {plural(rec.modules.length, 'module')}</>}</p>
        </div>
        <ArrowRight size={16} aria-hidden className="hidden text-ink-3 lg:block" />
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-ink-3">Suggested equivalent</p>
          {rec.equivalent ? (
            <>
              <h3 className="truncate text-[14px] font-semibold"><GoLink href={rec.equivalent.href} onGo={onGo}>{rec.equivalent.name}</GoLink></h3>
              <p className="text-[12px] text-ink-2">{CANDIDATE_SOURCE_LABEL[rec.equivalent.source]} · similarity <span className="tabular font-medium text-ink">{percent(rec.similarity)}</span></p>
            </>
          ) : (
            <p className="text-[13px] text-ink-2">None found</p>
          )}
          <p className="mt-1"><Badge tone={ACTION_TONE[rec.action]}>{ACTION_LABEL[rec.action]}</Badge></p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
          {decision ? (
            <>
              <span className={cx('inline-flex items-center gap-1 text-[12.5px] font-medium', decision === 'accepted' ? 'text-emerald-800' : 'text-ink-2')}>{decision === 'accepted' ? <Check size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />}{decision === 'accepted' ? 'Accepted' : 'Dismissed'}</span>
              <Button size="xs" variant="ghost" icon={<RotateCcw size={12} aria-hidden />} onClick={() => onDecide(null)} aria-label={`Undo decision for ${rec.name}`}>Undo</Button>
            </>
          ) : (
            <>
              {rec.equivalent && <Button size="sm" variant="primary" icon={<Check size={14} aria-hidden />} onClick={() => onDecide('accepted')} aria-label={`Accept recommendation for ${rec.name}`}>Accept</Button>}
              <Button size="sm" icon={<X size={14} aria-hidden />} onClick={() => onDecide('dismissed')} aria-label={`Dismiss recommendation for ${rec.name}`}>Dismiss</Button>
            </>
          )}
          <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)} iconRight={<ChevronDown size={14} aria-hidden className={cx('motion-safe:transition-transform', open && 'rotate-180')} />}>Compare</Button>
        </div>
      </div>
      {open && (
        <div id={panelId} className="grid gap-6 border-t border-line p-4 lg:grid-cols-2">
          <section aria-label="Why these are alike">
            <h4 className="mb-2 text-[12.5px] font-semibold text-ink">Similarity</h4>
            <p className="mb-3 text-[12.5px] leading-[1.5] text-ink-2">{rec.summary}</p>
            {rec.indicators.length > 0 && <Indicators rec={rec} />}
            {rec.alternatives.length > 0 && (
              <p className="mt-3 text-[12.5px] leading-[1.7] text-ink-2">Other candidates: {rec.alternatives.map((a, i) => <span key={a.id}>{i > 0 && ', '}<GoLink href={a.href} onGo={onGo}>{a.name}</GoLink> <span className="text-ink-3">({CANDIDATE_SOURCE_LABEL[a.source].toLowerCase()})</span></span>)}</p>
            )}
            <h4 className="mb-1.5 mt-4 text-[12.5px] font-semibold text-ink">Side by side</h4>
            <dl className="grid grid-cols-[92px_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[12px]">
              <dt className="sr-only">Field</dt><dd className="col-start-2 font-medium text-ink-3">Product</dd><dd className="font-medium text-ink-3">Design system</dd>
              <dt className="text-ink-3">Variants</dt>
              <dd className="flex flex-wrap gap-1">{variants.length ? variants.slice(0, 12).map((v) => <Chip key={v} mono>{v}</Chip>) : <span className="text-ink-3">None found</span>}</dd>
              <dd className="flex flex-wrap gap-1">{rec.equivalent?.variants.length ? rec.equivalent.variants.slice(0, 12).map((v) => <Chip key={v}>{v}</Chip>) : <span className="text-ink-3">{rec.equivalent ? 'None listed' : 'No equivalent'}</span>}</dd>
              <dt className="text-ink-3">Markup</dt>
              <dd className="flex flex-wrap gap-1">{component && Object.keys(component.elements).length ? Object.entries(component.elements).slice(0, 8).map(([tag, n]) => <Chip key={tag} mono>{tag}{n > 1 ? ` ×${n}` : ''}</Chip>) : <span className="text-ink-3">Components only</span>}</dd>
              <dd className="text-ink-3">{rec.equivalent ? 'Open it to see it rendered' : ''}</dd>
            </dl>
            <p className="mt-3 rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] leading-[1.5] text-ink-2">Visual comparison is not available. Product components are not rendered because the app never runs your code, so this comparison is built from source only.</p>
          </section>
          <section aria-label="Token differences">
            <h4 className="mb-2 text-[12.5px] font-semibold text-ink">Token differences</h4>
            <TokenDifferences rec={rec} utilityClasses={component?.tokenRefs.filter((t) => t.kind === 'tailwind-class').length ?? 0} />
          </section>
        </div>
      )}
    </li>
  )
}

function ConsolidationList({ items, index, onGo }: { items: Consolidation[]; index: ScanIndex; onGo: PageProps['onGo'] }) {
  if (!items.length) return <EmptyState title="No consolidation candidates" description="No two components in this scan play the same role, as far as their names and markup show." />
  return (
    <ul className="flex flex-col gap-3">
      {items.map((c) => (
        <li key={c.id} className="rounded-card border border-line bg-surface p-4 shadow-card">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="text-[14px] font-semibold text-ink">{plural(c.components.length, `${ROLE_LABEL[c.role].toLowerCase()} component`)}</h3>
            <p className="tabular text-[12.5px] text-ink-2">{c.totalUsages.toLocaleString()} uses in total</p>
          </div>
          <p className="mt-1 max-w-[720px] text-[12.5px] leading-[1.5] text-ink-2">{c.reason}{c.target && <> <GoLink href={c.target.href} onGo={onGo}>Open {c.target.name}</GoLink></>}</p>
          <ul className="mt-3 grid gap-x-6 gap-y-1 text-[12.5px] sm:grid-cols-2 xl:grid-cols-3">
            {c.components.map((id) => { const comp = index.byId.get(id); return comp ? <li key={id} className="flex min-w-0 items-baseline justify-between gap-3 border-b border-line py-1"><span className="min-w-0 truncate"><ComponentLink component={comp} onGo={onGo} /></span><span className="tabular shrink-0 text-ink-3">{plural(comp.usageCount, 'use')}</span></li> : null })}
          </ul>
        </li>
      ))}
    </ul>
  )
}

function Body({ scan, index, summaries, onGo }: CodebaseContext & { onGo: PageProps['onGo'] }) {
  const { active, activeTheme } = useDesignSystem()
  const { components: custom } = useComponentLibrary()
  const { toast } = useToast()
  const intel = useMemo(() => buildIntelligence(scan, designSystemCandidates(custom, galleryCandidates()), active, activeTheme), [scan, custom, active, activeTheme])
  const key = sourceKey(scan)
  const [reviews, setReviews] = useState<Reviews>(() => readJson<Reviews>(REVIEWS_KEY, {}))
  const decisions = reviews[key] ?? {}
  const decide = (id: string, d: ReviewDecision | null) => {
    const mine = { ...decisions }
    if (d) mine[id] = d; else delete mine[id]
    const next = { ...reviews, [key]: mine }
    setReviews(next)
    writeJson(REVIEWS_KEY, next)
  }

  const [tab, setTab] = useState<Tab>('recommendations')
  const [query, setQuery] = useState('')
  const [decisionFilter, setDecisionFilter] = useState<DecisionFilter>('open')
  const [match, setMatch] = useState<MatchFilter>('matched')
  const [role, setRole] = useState<ComponentRole | 'all'>('all')
  const [page, setPage] = useState(1)
  const deferred = useDeferredValue(query)
  const roles = useMemo(() => [...new Set(intel.recommendations.map((r) => r.role?.role).filter((r): r is ComponentRole => !!r))].sort(), [intel])
  const filtered = useMemo(() => {
    const q = deferred.trim().toLowerCase()
    return intel.recommendations.filter((r) => {
      const d = decisions[r.id]
      if (decisionFilter === 'open' ? !!d : decisionFilter !== 'all' && d !== decisionFilter) return false
      if (match === 'matched' ? !r.equivalent : match === 'unmatched' && !!r.equivalent) return false
      if (role !== 'all' && r.role?.role !== role) return false
      return !q || r.name.toLowerCase().includes(q) || r.file.toLowerCase().includes(q) || !!r.equivalent?.name.toLowerCase().includes(q)
    })
  }, [intel, deferred, decisionFilter, match, role, decisions])
  const slice = pageSlice(filtered, page, PER_PAGE)
  const accepted = intel.recommendations.filter((r) => decisions[r.id] === 'accepted').length
  const reset = () => setPage(1)

  const exportPlan = () => {
    downloadText(`${scan.source.label.replace(/[^\w.-]+/g, '-')}-consolidation-plan.md`, planMarkdown(scan, intel, decisions), 'text/markdown')
    toast({ title: 'Plan downloaded', description: `${plural(accepted, 'accepted recommendation')}. Nothing in your product code was changed.` })
  }

  return (
    <>
      <PageHeader title={HEADER.title} description={HEADER.description} actions={<Button icon={<Download size={14} aria-hidden />} onClick={exportPlan} disabled={accepted === 0} title={accepted === 0 ? 'Accept at least one recommendation to export a plan' : undefined}>Export plan (Markdown)</Button>} />
      <ScanBar scan={scan} summaries={summaries} />
      <dl className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Fact label="Product components" value={intel.coverage.components.toLocaleString()} note={`Compared with ${active.name}`} />
        <Fact label="With an equivalent" value={intel.coverage.withEquivalent.toLocaleString()} note="By name, markup and variants" />
        <Fact label="No equivalent" value={intel.coverage.noEquivalent.toLocaleString()} note="Nothing comparable in the design system" />
        <Fact label="Hard-coded colours" value={intel.coverage.hardCodedColours.toLocaleString()} note="Colour literals in component source" />
        <Fact label="Accepted" value={accepted.toLocaleString()} note="Reviewed by you, saved in this browser" />
      </dl>
      <Tabs<Tab> ariaLabel="Match views" value={tab} onChange={setTab} className="mb-4" items={[{ id: 'recommendations', label: 'Recommendations', count: intel.recommendations.filter((r) => r.equivalent).length }, { id: 'consolidation', label: 'Consolidation', count: intel.consolidations.length }]} />
      {tab === 'recommendations' ? (
        <section aria-label="Recommendations">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <SearchInput value={query} onChange={(v) => { setQuery(v); reset() }} placeholder="Component, file or equivalent" ariaLabel="Search recommendations" className="w-full sm:w-[260px]" />
            <SegmentedControl<DecisionFilter> size="sm" ariaLabel="Review state" value={decisionFilter} onChange={(v) => { setDecisionFilter(v); reset() }} options={[{ value: 'open', label: 'To review' }, { value: 'accepted', label: 'Accepted' }, { value: 'dismissed', label: 'Dismissed' }, { value: 'all', label: 'All' }]} />
            <SegmentedControl<MatchFilter> size="sm" ariaLabel="Match" value={match} onChange={(v) => { setMatch(v); reset() }} options={[{ value: 'matched', label: 'With equivalent' }, { value: 'unmatched', label: 'Without' }, { value: 'all', label: 'All' }]} />
            <Select aria-label="Kind of component" value={role} onChange={(e) => { setRole(e.target.value as ComponentRole | 'all'); reset() }} options={[{ value: 'all', label: 'All kinds' }, ...roles.map((r) => ({ value: r, label: ROLE_LABEL[r] }))]} className="w-[150px]" />
            <p role="status" aria-live="polite" className="tabular ml-auto text-[12.5px] text-ink-2">{plural(filtered.length, 'recommendation')}</p>
          </div>
          {filtered.length === 0 ? (
            <EmptyState title="Nothing matches these filters" description={decisionFilter === 'open' && intel.recommendations.some((r) => decisions[r.id]) ? 'Everything in this view has been reviewed. Switch to Accepted, Dismissed or All to see it.' : 'Change the filters or search for another component.'} />
          ) : (
            <>
              <ul className="flex flex-col gap-3">
                {slice.items.map((r) => <RecommendationRow key={r.id} rec={r} index={index} decision={decisions[r.id]} onDecide={(d) => decide(r.id, d)} onGo={onGo} />)}
              </ul>
              <div className="mt-3 rounded-card border border-line bg-surface"><Pager page={slice.page} pages={slice.pages} from={slice.from} to={slice.to} total={filtered.length} noun="Recommendation" onPage={setPage} /></div>
            </>
          )}
        </section>
      ) : (
        <section aria-label="Consolidation opportunities">
          <p className="mb-3 max-w-[760px] text-[12.5px] leading-[1.5] text-ink-2">Groups of product components that play the same role. They are candidates to merge into one design system component; whether they really can depends on behaviour the source alone does not show.</p>
          <ConsolidationList items={intel.consolidations} index={index} onGo={onGo} />
        </section>
      )}
    </>
  )
}

export default function IntelligencePage({ onNavigate, onGo }: PageProps) {
  return <ScanGate header={HEADER} onNavigate={onNavigate}>{(ctx) => <Body key={ctx.scan.id} {...ctx} onGo={onGo} />}</ScanGate>
}
