import { useMemo, useState } from 'react'
import { ExternalLink, SearchX, X } from 'lucide-react'
import type { TokenRowStatus } from '../../../intelligence'
import { useDesignSystem } from '../../../store/designSystemStore'
import { buildTokenIndex } from '../../../engine/tokenModel'
import { Badge, Button, EmptyState, IconButton, KeyValue, SearchInput, Select } from '../../../components/common'
import { ResolvedValue } from '../../Tokens/TokenTable'
import type { AuditApi } from '../IntelligencePage'
import { IssueCard, StatTile } from '../shared'
import { NoAudit } from './NoAudit'
import { cx } from '../../../utils/format'

const STATUS_LABEL: Record<TokenRowStatus, string> = { active: 'Active', unused: 'Unused', duplicate: 'Duplicate', broken: 'Broken', hardcoded: 'Hard-coded', naming: 'Naming' }
const STATUS_TONE: Record<TokenRowStatus, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = { active: 'success', unused: 'warning', duplicate: 'warning', broken: 'danger', hardcoded: 'warning', naming: 'info' }

export function TokensView({ audit }: { audit: AuditApi }) {
  const r = audit.result
  const { active, activeTheme } = useDesignSystem()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<TokenRowStatus | 'all'>('all')
  const [category, setCategory] = useState('all')
  const [selected, setSelected] = useState<string | null>(null)
  const index = useMemo(() => buildTokenIndex(active, activeTheme), [active, activeTheme])

  const rows = useMemo(() => {
    if (!r) return []
    const q = query.trim().toLowerCase()
    return r.tokenRows.filter((t) => (status === 'all' || t.status === status) && (category === 'all' || t.category === category) && (!q || t.path.toLowerCase().includes(q) || t.value.toLowerCase().includes(q) || t.resolved.toLowerCase().includes(q)))
  }, [r, query, status, category])
  const categories = useMemo(() => (r ? Array.from(new Set(r.tokenRows.map((t) => t.category))) : []), [r])

  if (!r) return <NoAudit audit={audit} what="the token analysis" />
  const row = selected ? r.tokenRows.find((t) => t.path === selected) ?? null : null
  const entry = selected ? index.find((e) => e.path === selected) ?? null : null
  const rowIssues = row ? r.issues.filter((i) => row.issueIds.includes(i.id)) : []
  const s = r.tokenStats

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
        <StatTile label="Total" value={s.total} onClick={() => setStatus('all')} active={status === 'all'} />
        <StatTile label="Active" value={s.active} tone="success" onClick={() => setStatus('active')} active={status === 'active'} />
        <StatTile label="Unused" value={s.unused} tone="warning" onClick={() => setStatus('unused')} active={status === 'unused'} />
        <StatTile label="Duplicates" value={s.duplicates} tone="warning" onClick={() => setStatus('duplicate')} active={status === 'duplicate'} />
        <StatTile label="Broken refs" value={s.brokenReferences} tone="danger" onClick={() => setStatus('broken')} active={status === 'broken'} />
        <StatTile label="Hard-coded" value={s.hardcodedValues} tone="warning" onClick={() => setStatus('hardcoded')} active={status === 'hardcoded'} />
        <StatTile label="Naming" value={s.namingInconsistencies} tone="info" onClick={() => setStatus('naming')} active={status === 'naming'} />
      </div>
      <div role="group" aria-label="Filter tokens" className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Search token, value or resolved value" ariaLabel="Search tokens" className="w-[300px] max-w-full" />
        <label className="sr-only" htmlFor="tok-cat">Category</label>
        <Select id="tok-cat" selectSize="sm" value={category} onChange={(e) => setCategory(e.target.value)} className="w-[180px]" options={[{ value: 'all', label: 'All categories' }, ...categories.map((c) => ({ value: c, label: c }))]} />
        <span className="ml-auto text-[12.5px] text-ink-3" aria-live="polite">{rows.length} of {r.tokenRows.length}</span>
      </div>

      <div className={cx(row && 'grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]')}>
        {rows.length === 0 ? (
          <EmptyState icon={<SearchX size={18} />} title="No tokens match" description="Change the status or category filter." action={<Button onClick={() => { setQuery(''); setStatus('all'); setCategory('all') }}>Clear filters</Button>} />
        ) : (
          <div className="overflow-hidden rounded-card border border-line bg-surface">
            <div className="scrollbar-thin max-h-[calc(100vh-420px)] min-h-[200px] overflow-auto">
              <table className="w-full border-collapse text-[12.5px]">
                <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_var(--color-line)]">
                  <tr className="text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">
                    <th className="h-9 px-4 font-semibold">Token</th><th className="h-9 px-3 font-semibold">Category</th><th className="h-9 px-3 font-semibold">Value</th><th className="h-9 px-3 text-right font-semibold">Usage</th><th className="h-9 px-3 font-semibold">Status</th><th className="h-9 px-4 font-semibold">Recommendation</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => (
                    <tr key={t.path} onClick={() => setSelected(t.path)} aria-selected={t.path === selected} className={cx('h-9 cursor-pointer border-b border-line last:border-b-0', t.path === selected ? 'bg-accent-50/70' : 'hover:bg-slate-50/70')}>
                      <td className="whitespace-nowrap px-4 font-mono text-[12px] text-ink">{t.path}</td>
                      <td className="whitespace-nowrap px-3 text-ink-3">{t.category}<span className="text-ink-4"> · {t.tier}</span></td>
                      <td className="max-w-[220px] truncate whitespace-nowrap px-3 font-mono text-[11.5px] text-ink-2" title={t.value}>{t.value}</td>
                      <td className="whitespace-nowrap px-3 text-right font-mono tabular text-ink">{t.usageCount}</td>
                      <td className="whitespace-nowrap px-3"><Badge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Badge></td>
                      <td className="max-w-[320px] truncate px-4 text-ink-2" title={t.recommendation}>{t.recommendation ?? <span className="text-ink-4">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {row && (
          <aside className="flex flex-col rounded-card border border-line bg-surface xl:sticky xl:top-0 xl:self-start" aria-label={`Token ${row.path}`}>
            <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
              <div className="min-w-0">
                <p className="break-all font-mono text-[13px] font-medium text-ink">{row.path}</p>
                <p className="mt-1 flex flex-wrap gap-1.5"><Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge><Badge>{row.category}</Badge><Badge>{row.tier}</Badge></p>
              </div>
              <IconButton label="Close" onClick={() => setSelected(null)}><X size={14} /></IconButton>
            </header>
            <div className="flex flex-col gap-3 px-4 py-3 text-[12.5px]">
              {entry && <div className="rounded-control border border-line bg-slate-50 px-3 py-2"><ResolvedValue token={entry} /></div>}
              <dl className="divide-y divide-line">
                <KeyValue label="Usage count" value={row.usageCount} mono />
                <KeyValue label="Value" value={<span className="font-mono text-[12px]">{row.value}</span>} />
                {row.statusDetail && <KeyValue label="Status" value={row.statusDetail} />}
                {entry && <KeyValue label="References" value={entry.references.length ? entry.references.join(', ') : 'Literal'} mono />}
                {entry && <KeyValue label="Referenced by" value={entry.referencedBy.length} mono />}
              </dl>
              {row.recommendation && <p className="rounded-control bg-accent-50 px-3 py-2 text-[12.5px] leading-[1.5] text-accent-900">{row.recommendation}</p>}
              {rowIssues.length > 0 && <ul className="flex flex-col gap-2">{rowIssues.map((i) => <IssueCard key={i.id} issue={i} />)}</ul>}
              <a href={`#/tokens?t=${encodeURIComponent(row.path)}`} className="inline-flex items-center gap-1 text-[12.5px] text-accent-700 hover:underline">Open in Token Explorer<ExternalLink size={12} aria-hidden /></a>
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
