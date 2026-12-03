import { useDeferredValue, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { PageProps } from '../../App'
import type { DuplicateGroup, ScannedComponent, UnusedComponent } from '../../codebase/types'
import { Badge, Button, EmptyState, PageHeader, SearchInput, SegmentedControl, Select, Tabs } from '../../components/common'
import { downloadText } from '../../utils/download'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { useToast } from '../../hooks/useToast'
import { cx } from '../../utils/format'
import { Chip, ComponentLink, FilePath, Pager, ScanBar, ScanGate, type HeaderText } from './codebaseUi'
import { CONFIDENCE_LABEL, KIND_LABEL, REASON_LABEL, duplicateRows, elementList, fileStem, moduleName, pageSlice, percent, plural, unusedCsv, type DuplicateRow, type ScanIndex } from './helpers'
import type { CodebaseContext } from './useCodebase'

const HEADER: HeaderText = {
  title: 'Duplicates and unused',
  description: 'Components that look like copies of each other, and components nothing in the scanned code uses. Both lists are candidates for review.',
}
type Tab = 'duplicates' | 'unused'
type Ctx = CodebaseContext & { onGo: PageProps['onGo'] }
const GROUPS_PER_PAGE = 15
const UNUSED_PER_PAGE = 100

/* ───────────── Duplicates ───────────── */

const REASON_TONE: Record<DuplicateGroup['reason'], 'accent' | 'info' | 'neutral'> = { 'same-name': 'accent', 'same-structure': 'info', similar: 'neutral' }
const REASON_HELP: Record<DuplicateGroup['reason'], string> = {
  'same-name': 'Same name: defined more than once under the same name in different files.',
  'same-structure': 'Same structure: the JSX has the same shape, whatever the names are.',
  similar: 'Similar: the structure and props overlap, but are not identical.',
}

function Member({ c, index, onGo }: { c: ScannedComponent; index: ScanIndex; onGo: PageProps['onGo'] }) {
  const elements = elementList(c)
  const row = 'grid grid-cols-[84px_minmax(0,1fr)] gap-2 py-1'
  return (
    <li className="min-w-0 rounded-[12px] border border-line bg-surface-2 p-3">
      <h4 className="truncate text-[13px] font-semibold"><ComponentLink component={c} onGo={onGo} /></h4>
      <dl className="mt-1.5 divide-y divide-line text-[12px]">
        <div className={row}><dt className="text-ink-3">File</dt><dd className="min-w-0"><FilePath path={c.file} line={c.line} max={40} className="[overflow-wrap:anywhere]" /></dd></div>
        <div className={row}><dt className="text-ink-3">Usages</dt><dd className={cx('tabular font-semibold', c.usageCount === 0 ? 'text-amber-800' : 'text-ink')}>{c.usageCount.toLocaleString()}</dd></div>
        <div className={row}><dt className="text-ink-3">Modules</dt><dd className="text-ink-2">{c.modules.length ? c.modules.map((m) => moduleName(index, m)).join(', ') : 'Not used in any module'}</dd></div>
        <div className={row}>
          <dt className="text-ink-3">Props <span className="tabular">{c.props.length}</span></dt>
          <dd className="flex flex-wrap gap-1">{c.props.length ? <>{c.props.slice(0, 12).map((p) => <Chip key={p.name} mono>{p.name}</Chip>)}{c.props.length > 12 && <span className="tabular self-center text-ink-3">+{c.props.length - 12}</span>}</> : <span className="text-ink-2">None found</span>}</dd>
        </div>
        <div className={row}>
          <dt className="text-ink-3">Elements</dt>
          <dd className="flex flex-wrap gap-1">{elements.length ? <>{elements.slice(0, 10).map(([t, n]) => <Chip key={t} mono>{t}{n > 1 && <span className="tabular ml-1 text-ink-3">×{n}</span>}</Chip>)}{elements.length > 10 && <span className="tabular self-center text-ink-3">+{elements.length - 10}</span>}</> : <span className="text-ink-2">None directly</span>}</dd>
        </div>
        <div className={row}><dt className="text-ink-3">Lines</dt><dd className="tabular text-ink-2">{c.loc.toLocaleString()}</dd></div>
      </dl>
    </li>
  )
}

function Group({ row, index, onGo }: { row: DuplicateRow; index: ScanIndex; onGo: PageProps['onGo'] }) {
  const { group, members } = row
  const title = [...new Set(members.map((m) => m.name))].slice(0, 3).join(', ') || 'Unknown components'
  return (
    <li className="rounded-card border border-line bg-surface shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2 border-b border-line px-5 py-3">
        <div className="min-w-0 flex-1 basis-[260px]">
          <h3 className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold text-ink">
            <span className="[overflow-wrap:anywhere]">{title}</span>
            <Badge tone={REASON_TONE[group.reason]}>{REASON_LABEL[group.reason]}</Badge>
          </h3>
          <p className="mt-1 text-[12.5px] leading-[1.5] text-ink-2">{group.explanation || 'The scan did not record an explanation for this group.'}</p>
        </div>
        <dl className="flex shrink-0 gap-5 text-right">
          <div><dt className="text-[11.5px] text-ink-3">Similarity</dt><dd className="tabular text-[15px] font-semibold text-ink">{percent(group.similarity)}</dd></div>
          <div><dt className="text-[11.5px] text-ink-3">Components</dt><dd className="tabular text-[15px] font-semibold text-ink">{group.components.length}</dd></div>
          <div><dt className="text-[11.5px] text-ink-3">Total usages</dt><dd className="tabular text-[15px] font-semibold text-ink">{row.totalUsages.toLocaleString()}</dd></div>
        </dl>
      </header>
      <div className="p-4">
        <ul className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))' }}>
          {members.map((c) => <Member key={c.id} c={c} index={index} onGo={onGo} />)}
        </ul>
        {row.missing > 0 && <p className="mt-2 text-[12px] text-ink-2">{plural(row.missing, 'member')} of this group could not be matched to a component in the scan.</p>}
      </div>
    </li>
  )
}

function Duplicates({ scan, index, onGo }: Ctx) {
  const [reason, setReason] = useState<DuplicateGroup['reason'] | 'all'>('all')
  const [order, setOrder] = useState<'impact' | 'similarity'>('impact')
  const [page, setPage] = useState(1)
  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const g of scan.duplicates) c[g.reason] = (c[g.reason] ?? 0) + 1; return c }, [scan])
  const rows = useMemo(() => {
    const list = duplicateRows(scan, index, reason)
    return order === 'impact' ? list : [...list].sort((a, b) => b.group.similarity - a.group.similarity || b.totalUsages - a.totalUsages)
  }, [scan, index, reason, order])
  const slice = pageSlice(rows, page, GROUPS_PER_PAGE)
  if (scan.duplicates.length === 0) return <EmptyState title="No duplicate candidates were found" description="No two components in this scan share a name or a structure closely enough to be flagged." />
  const reasons = (Object.keys(REASON_LABEL) as DuplicateGroup['reason'][]).filter((r) => counts[r])
  return (
    <div>
      <div className="mb-4 rounded-card border border-line bg-surface px-4 py-3 text-[12.5px] leading-[1.55] text-ink-2">
        <p><span className="font-semibold text-ink">These are candidates for review, not confirmed duplicates.</span> Groups are found by comparing names and the structure of the JSX in source. Two components can look alike and still be different on purpose.</p>
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4">{reasons.map((r) => <li key={r}>{REASON_HELP[r]}</li>)}</ul>
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<DuplicateGroup['reason'] | 'all'>
          ariaLabel="Filter by reason"
          value={reason}
          onChange={(r) => { setReason(r); setPage(1) }}
          options={[{ value: 'all', label: `All ${scan.duplicates.length}` }, ...reasons.map((r) => ({ value: r, label: `${REASON_LABEL[r]} ${counts[r]}` }))]}
        />
        <Select aria-label="Sort groups" selectSize="sm" className="w-[220px] max-w-full" value={order} onChange={(e) => { setOrder(e.target.value as 'impact' | 'similarity'); setPage(1) }} options={[{ value: 'impact', label: 'Sort: impact (total usages)' }, { value: 'similarity', label: 'Sort: similarity' }]} />
      </div>
      <ul className="flex flex-col gap-4">{slice.items.map((row) => <Group key={row.group.id} row={row} index={index} onGo={onGo} />)}</ul>
      <div className="mt-4 overflow-hidden rounded-card border border-line bg-surface [&>nav]:border-t-0"><Pager {...slice} total={rows.length} noun="Duplicate group" onPage={setPage} /></div>
    </div>
  )
}

/* ───────────── Unused ───────────── */

const CONFIDENCE_TONE: Record<UnusedComponent['confidence'], 'danger' | 'warning' | 'neutral'> = { high: 'danger', medium: 'warning', low: 'neutral' }
const CONFIDENCE_HELP: Record<UnusedComponent['confidence'], string> = {
  high: 'Nothing in the scanned code references it. Usually safe to review for removal.',
  medium: 'No usage was found, but the scan could not rule one out. Check before removing.',
  low: 'It is exported from an entry file or barrel, so it may be used outside the scanned code. Do not remove without checking other projects.',
}

function Unused({ scan, index, onGo }: Ctx) {
  const { toast } = useToast()
  const [confidence, setConfidence] = useState<UnusedComponent['confidence'] | 'all'>('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const deferred = useDeferredValue(query)
  const counts = useMemo(() => { const c = { high: 0, medium: 0, low: 0 }; for (const u of scan.unused) c[u.confidence]++; return c }, [scan])
  const rows = useMemo(() => {
    const rank = { high: 0, medium: 1, low: 2 }
    const terms = deferred.toLowerCase().split(/\s+/).filter(Boolean)
    return scan.unused
      .filter((u) => (confidence === 'all' || u.confidence === confidence) && terms.every((t) => (index.haystack.get(u.id) ?? u.id.toLowerCase()).includes(t)))
      .sort((a, b) => rank[a.confidence] - rank[b.confidence] || (index.byId.get(a.id)?.name ?? a.id).localeCompare(index.byId.get(b.id)?.name ?? b.id))
  }, [scan, index, confidence, deferred])
  const slice = pageSlice(rows, page, UNUSED_PER_PAGE)
  if (scan.unused.length === 0) return <EmptyState title="No unused components were found" description="Every component in this scan is used at least once in the scanned code." />
  const filtered = rows.length !== scan.unused.length
  const exportCsv = () => {
    const filename = `${fileStem(scan.source.label)}-unused.csv`
    downloadText(filename, unusedCsv(scan, index, rows), 'text/csv')
    toast({ title: `Downloaded ${filename}`, description: filtered ? `${plural(rows.length, 'component')} matching the filters on screen.` : `All ${plural(rows.length, 'unused component')}.` })
  }
  return (
    <div>
      <div className="mb-4 rounded-card border border-line bg-surface px-4 py-3 text-[12.5px] leading-[1.55] text-ink-2">
        <p><span className="font-semibold text-ink">Zero usages in the scanned code.</span> Confidence says how sure the scan is that the component is really unused:</p>
        <dl className="mt-1.5 space-y-1">
          {(['high', 'medium', 'low'] as const).map((k) => (
            <div key={k} className="flex flex-wrap gap-x-2"><dt className="font-semibold text-ink">{CONFIDENCE_LABEL[k]}</dt><dd>{CONFIDENCE_HELP[k]}</dd></div>
          ))}
        </dl>
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl<UnusedComponent['confidence'] | 'all'>
            ariaLabel="Filter by confidence"
            value={confidence}
            onChange={(c) => { setConfidence(c); setPage(1) }}
            options={[{ value: 'all', label: `All ${scan.unused.length}` }, ...(['high', 'medium', 'low'] as const).map((k) => ({ value: k, label: `${CONFIDENCE_LABEL[k]} ${counts[k]}` }))]}
          />
          <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1) }} placeholder="Search name or file path" ariaLabel="Search unused components" className="w-full sm:w-[240px]" />
        </div>
        <Button icon={<Download size={14} aria-hidden />} disabled={rows.length === 0} onClick={exportCsv}>{filtered ? `Export ${rows.length.toLocaleString()} as CSV` : 'Export CSV'}</Button>
      </div>
      {rows.length === 0 ? <EmptyState title="No unused component matches" description="Try another confidence level or search." action={<Button size="sm" onClick={() => { setConfidence('all'); setQuery(''); setPage(1) }}>Clear filters</Button>} /> : (
        <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
          <div className="scrollbar-thin max-h-[calc(100vh-220px)] min-h-[200px] overflow-auto" tabIndex={0} role="region" aria-label="Unused components table">
            <table className="w-full min-w-[980px] border-separate border-spacing-0 text-left text-[12.5px]">
              <caption className="sr-only">Components with no usages in the scanned code, most confident first</caption>
              <thead>
                <tr className="text-[11.5px] text-ink-2">
                  {['Component', 'Source file', 'Module', 'Type', 'Exported', 'Confidence', 'Reason'].map((h) => <th key={h} scope="col" className="sticky top-0 z-10 border-b border-line bg-surface-2 px-3 py-2 font-semibold">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {slice.items.map((u) => {
                  const c = index.byId.get(u.id)
                  const cell = 'border-b border-line px-3 py-1.5 align-top'
                  return (
                    <tr key={u.id} className="hover:bg-surface-2">
                      <th scope="row" className={cx(cell, 'max-w-[220px] font-medium')}>{c ? <ComponentLink component={c} onGo={onGo} className="[overflow-wrap:anywhere]" /> : <span className="font-mono text-[11.5px] text-ink-2 [overflow-wrap:anywhere]" title="Not matched to a component in this scan">{u.id}</span>}</th>
                      <td className={cell}>{c ? <FilePath path={c.file} line={c.line} max={38} /> : <span className="text-ink-3">Unknown</span>}</td>
                      <td className={cx(cell, 'text-ink-2')}>{c ? moduleName(index, c.module) : 'Unknown'}</td>
                      <td className={cx(cell, 'text-ink-2')}>{c ? KIND_LABEL[c.kind] : 'Unknown'}</td>
                      <td className={cx(cell, 'text-ink-2')}>{c ? (c.exported ? 'Yes' : 'No') : 'Unknown'}</td>
                      <td className={cell}><Badge tone={CONFIDENCE_TONE[u.confidence]}>{CONFIDENCE_LABEL[u.confidence]}</Badge></td>
                      <td className={cx(cell, 'min-w-[240px] text-ink-2')}>{u.reason}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Pager {...slice} total={rows.length} noun="Unused component" onPage={setPage} />
        </div>
      )}
    </div>
  )
}

function ReportsBody(ctx: Ctx) {
  const [tab, setTab] = useState<Tab>(() => (readQueryParamOnce('tab') === 'unused' ? 'unused' : 'duplicates'))
  return (
    <>
      <PageHeader {...HEADER} />
      <ScanBar scan={ctx.scan} summaries={ctx.summaries} />
      <Tabs<Tab>
        ariaLabel="Reports"
        value={tab}
        onChange={setTab}
        className="mb-4"
        items={[{ id: 'duplicates', label: 'Duplicates', count: ctx.scan.duplicates.length }, { id: 'unused', label: 'Unused', count: ctx.scan.unused.length }]}
      />
      {tab === 'duplicates' ? <Duplicates {...ctx} /> : <Unused {...ctx} />}
    </>
  )
}

export default function ReportsPage({ onNavigate, onGo }: PageProps) {
  return <ScanGate header={HEADER} onNavigate={onNavigate}>{(ctx) => <ReportsBody key={ctx.scan.id} {...ctx} onGo={onGo} />}</ScanGate>
}
