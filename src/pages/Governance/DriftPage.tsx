import { Fragment, useDeferredValue, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Download } from 'lucide-react'
import type { PageProps } from '../../App'
import { DRIFT_LABEL, type Certainty, type DriftCategory, type DriftFinding } from '../../governance/drift'
import { Button, EmptyState, SearchInput, SegmentedControl, Select } from '../../components/common'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { downloadText } from '../../utils/download'
import { cx } from '../../utils/format'
import { ComponentLink, FilePath, GoLink, Pager } from '../Codebase/codebaseUi'
import { fileStem, pageSlice, plural, toCsv } from '../Codebase/helpers'
import { CertaintyBadge, GovernanceGate, GovernanceHeader, Note, ValueText, type ReadyContext } from './governanceUi'
import { findingWhere, gvHref } from './shared'

const HEADER = {
  title: 'Design drift',
  description: 'Where the product\'s styles differ from the approved design system: the value found, the approved value, the file and the module. Confirmed findings are certain; possible ones need a look.',
}
const PER_PAGE = 50
const CATEGORIES = Object.keys(DRIFT_LABEL) as DriftCategory[]

function Detail({ f, ctx, onGo }: { f: DriftFinding; ctx: ReadyContext; onGo: PageProps['onGo'] }) {
  const byId = new Map(ctx.scan.components.map((c) => [c.id, c]))
  const moduleName = new Map(ctx.scan.modules.map((m) => [m.id, m.name]))
  return (
    <div className="grid gap-3 bg-surface-2 px-4 py-3 text-[12.5px] leading-[1.5] text-ink-2 md:grid-cols-2">
      <div>
        <p className="text-ink">{f.detail}</p>
        {f.assumption && <p className="mt-1.5"><span className="font-medium text-ink">Assumption: </span>{f.assumption}</p>}
        <p className="mt-1.5"><span className="font-medium text-ink">Rule: </span>{f.rule === 'variants' ? 'Variant consistency (not a configurable rule)' : <GoLink href={gvHref.rules()} onGo={onGo}>{f.rule}</GoLink>}{f.severity === 'warning' ? ' · warning' : ' · error'}</p>
        {f.approvedToken && <p className="mt-1.5"><span className="font-medium text-ink">Approved token: </span><span className="font-mono text-[11.5px]">{f.approvedToken}</span></p>}
      </div>
      <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-1">
        <dt className="text-ink-3">Found in</dt>
        <dd className="min-w-0 space-y-0.5">{f.locations.slice(0, 8).map((l, i) => <div key={i}><FilePath path={l.file} line={l.line} max={56} /></div>)}{f.locations.length > 8 && <div className="text-ink-3">and {f.locations.length - 8} more</div>}</dd>
        <dt className="text-ink-3">Modules</dt>
        <dd>{f.modules.length ? f.modules.map((m) => moduleName.get(m) ?? m).join(', ') : 'None recorded'}</dd>
        <dt className="text-ink-3">Affects</dt>
        <dd className="flex flex-wrap gap-x-2 gap-y-0.5">{f.components.slice(0, 12).map((id) => { const c = byId.get(id); return c ? <ComponentLink key={id} component={c} onGo={onGo} /> : null })}{f.components.length > 12 && <span className="text-ink-3">+{f.components.length - 12}</span>}{!f.components.length && <span>No component uses it</span>}</dd>
        <dt className="text-ink-3">Before changing</dt>
        <dd>{f.subject === 'token' ? <GoLink href={gvHref.impact({ p: f.name })} onGo={onGo}>Analyse the impact of changing {f.name}</GoLink> : f.componentId ? <GoLink href={gvHref.impact({ c: f.componentId })} onGo={onGo}>Analyse the impact on {f.name}</GoLink> : '–'}</dd>
      </dl>
    </div>
  )
}

function csvOf(rows: DriftFinding[], ctx: ReadyContext): string {
  const moduleName = new Map(ctx.scan.modules.map((m) => [m.id, m.name]))
  return toCsv([
    ['certainty', 'severity', 'category', 'subject', 'name', 'property', 'states', 'original', 'approved', 'approved_token', 'file', 'line', 'modules', 'components', 'usages', 'detail'],
    ...rows.map((f) => [f.certainty, f.severity, DRIFT_LABEL[f.category], f.subject, f.name, f.properties.join('; '), f.states.join('; '), f.original, f.approved ?? '', f.approvedToken ?? '', f.locations[0]?.file ?? '', f.locations[0]?.line ?? '', f.modules.map((m) => moduleName.get(m) ?? m).join('; '), f.components.length, f.usageCount, f.detail]),
  ])
}

function Body({ ctx, onGo }: { ctx: ReadyContext; onGo: PageProps['onGo'] }) {
  const drift = ctx.g.drift!
  const [linked] = useState(() => ({ c: readQueryParamOnce('c'), cat: readQueryParamOnce('cat') }))
  const [certainty, setCertainty] = useState<Certainty | 'all'>('all')
  const [category, setCategory] = useState<DriftCategory | 'all'>(CATEGORIES.includes(linked.cat as DriftCategory) ? (linked.cat as DriftCategory) : 'all')
  const [componentId, setComponentId] = useState<string | null>(linked.c)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<string | null>(null)
  const deferred = useDeferredValue(query)
  const linkedComponent = componentId ? ctx.scan.components.find((c) => c.id === componentId) : undefined

  const rows = useMemo(() => {
    const terms = deferred.toLowerCase().split(/\s+/).filter(Boolean)
    return drift.findings.filter((f) => (certainty === 'all' || f.certainty === certainty) && (category === 'all' || f.category === category) && (!componentId || f.components.includes(componentId))
      && (!terms.length || terms.every((t) => `${f.name} ${f.original} ${f.approved ?? ''} ${f.properties.join(' ')} ${f.locations.map((l) => l.file).join(' ')}`.toLowerCase().includes(t))))
  }, [drift, certainty, category, componentId, deferred])
  const slice = pageSlice(rows, page, PER_PAGE)
  const byCat = drift.summary.byCategory
  const reset = () => setPage(1)

  if (!drift.findings.length) {
    return <EmptyState title="No drift found" description={`Every style value the scan could judge matches ${ctx.ds.name} or is written through a token. ${drift.summary.skipped ? `${plural(drift.summary.skipped, 'value')} could not be judged.` : ''}`} />
  }

  return (
    <>
      <section aria-label="Drift by category" className="mb-4 grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(150px, 100%), 1fr))' }}>
        {CATEGORIES.map((k) => {
          const n = byCat[k]
          const total = n.confirmed + n.possible
          return (
            <button key={k} type="button" aria-pressed={category === k} onClick={() => { setCategory(category === k ? 'all' : k); reset() }}
              className={cx('rounded-card border bg-surface px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600', category === k ? 'border-accent-500 ring-1 ring-accent-500' : 'border-line hover:border-line-strong', !total && 'opacity-70')}>
              <span className="block text-[11.5px] font-medium text-ink-3">{DRIFT_LABEL[k]}</span>
              <span className="tabular block text-[17px] font-semibold text-ink">{total.toLocaleString()}</span>
              <span className="tabular block text-[11px] text-ink-3">{n.confirmed} confirmed · {n.possible} possible</span>
            </button>
          )
        })}
      </section>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SegmentedControl ariaLabel="Certainty" size="sm" value={certainty} onChange={(v) => { setCertainty(v); reset() }} options={[{ value: 'all', label: 'All' }, { value: 'confirmed', label: 'Confirmed' }, { value: 'possible', label: 'Possible' }]} />
        <Select aria-label="Category" selectSize="sm" className="w-[190px]" value={category} onChange={(e) => { setCategory(e.target.value as DriftCategory | 'all'); reset() }} options={[{ value: 'all', label: 'All categories' }, ...CATEGORIES.map((k) => ({ value: k, label: DRIFT_LABEL[k] }))]} />
        <SearchInput className="w-[260px] max-w-full" value={query} onChange={(v) => { setQuery(v); reset() }} placeholder="Search name, value, file" ariaLabel="Search findings" />
        {linkedComponent && <Button size="sm" variant="subtle" onClick={() => { setComponentId(null); reset() }}>Only {linkedComponent.name} · show all</Button>}
        <span className="ml-auto" />
        <Button size="sm" icon={<Download size={13} aria-hidden />} disabled={!rows.length} onClick={() => downloadText(`${fileStem(ctx.scan.source.label)}-drift.csv`, csvOf(rows, ctx), 'text/csv')}>Export {rows.length === drift.findings.length ? 'all' : 'filtered'} as CSV</Button>
      </div>

      <div className="rounded-card border border-line bg-surface shadow-card">
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-[12.5px]">
              <thead className="border-b border-line text-[11.5px] text-ink-3">
                <tr>
                  <th scope="col" className="w-8 px-2 py-2"><span className="sr-only">Details</span></th>
                  <th scope="col" className="px-3 py-2 font-medium">Certainty</th>
                  <th scope="col" className="px-3 py-2 font-medium">Where</th>
                  <th scope="col" className="px-3 py-2 font-medium">Found</th>
                  <th scope="col" className="px-3 py-2 font-medium">Approved</th>
                  <th scope="col" className="px-3 py-2 font-medium">File</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Usages</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {slice.items.map((f) => {
                  const c = f.componentId ? ctx.scan.components.find((x) => x.id === f.componentId) : undefined
                  const expanded = open === f.id
                  return (
                    <Fragment key={f.id}>
                      <tr className={cx(expanded && 'bg-surface-2')}>
                        <td className="px-2 py-2 align-top">
                          <button type="button" aria-expanded={expanded} aria-label={`${expanded ? 'Hide' : 'Show'} details for ${f.name} ${f.original}`} onClick={() => setOpen(expanded ? null : f.id)} className="grid h-6 w-6 place-items-center rounded-[6px] text-ink-3 hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent-600">
                            {expanded ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
                          </button>
                        </td>
                        <td className="px-3 py-2 align-top"><CertaintyBadge certainty={f.certainty} severity={f.severity} /></td>
                        <td className="px-3 py-2 align-top">
                          <span className="block">{c ? <ComponentLink component={c} onGo={onGo} /> : <span className="font-mono text-[11.5px] font-medium text-ink">{f.name}</span>}</span>
                          <span className="block text-[11.5px] text-ink-3">{DRIFT_LABEL[f.category]}{findingWhere(f) ? ` · ${findingWhere(f)}` : ''}{f.subject === 'token' ? ' · token definition' : ''}</span>
                        </td>
                        <td className="max-w-[220px] px-3 py-2 align-top"><ValueText value={f.original} /></td>
                        <td className="max-w-[220px] px-3 py-2 align-top">{f.approved ? <ValueText value={f.approved} /> : <span className="text-ink-3">–</span>}{f.approvedToken && <span className="block font-mono text-[11px] text-ink-3">{f.approvedToken}</span>}</td>
                        <td className="max-w-[260px] px-3 py-2 align-top">{f.locations[0] ? <FilePath path={f.locations[0].file} line={f.locations[0].line} max={36} /> : '–'}{f.locations.length > 1 && <span className="block text-[11px] text-ink-3">+{f.locations.length - 1} more</span>}</td>
                        <td className="tabular px-3 py-2 text-right align-top">{f.usageCount.toLocaleString()}</td>
                      </tr>
                      {expanded && <tr><td colSpan={7} className="p-0"><Detail f={f} ctx={ctx} onGo={onGo} /></td></tr>}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="px-4 py-8 text-center text-[12.5px] text-ink-2">No findings match these filters.</p>}
        <Pager {...slice} total={rows.length} noun="Findings" onPage={setPage} />
      </div>
    </>
  )
}

export default function DriftPage({ onNavigate, onGo }: PageProps) {
  return (
    <GovernanceGate header={HEADER} onNavigate={onNavigate}>
      {(ctx) => (
        <>
          <GovernanceHeader header={HEADER} ctx={ctx} onGo={onGo} summaries={ctx.summaries} />
          <Body ctx={ctx} onGo={onGo} />
          <div className="mt-6"><Note>Values written through a variable are judged once, where the variable is defined, and listed as a token definition. Stylesheet declarations have no line numbers yet, so those findings point to the file. Tailwind colour utilities and values from a tailwind.config the scan cannot read are listed as possible, never confirmed.</Note></div>
        </>
      )}
    </GovernanceGate>
  )
}
