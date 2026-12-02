import { useEffect, useMemo, useState } from 'react'
import { SearchX } from 'lucide-react'
import type { AuditCategory, Severity } from '../../../intelligence'
import { Button, EmptyState, SearchInput, SegmentedControl, Select } from '../../../components/common'
import { readQueryParamOnce } from '../../../hooks/useQueryParam'
import type { AuditApi } from '../IntelligencePage'
import { CATEGORIES, CATEGORY_LABEL, IssueCard, SEVERITIES, SEVERITY_LABEL } from '../shared'
import { NoAudit } from './NoAudit'

export function IssuesView({ audit }: { audit: AuditApi }) {
  const r = audit.result
  const [query, setQuery] = useState('')
  const [severity, setSeverity] = useState<Severity | 'all'>('all')
  const [category, setCategory] = useState<AuditCategory | 'all'>('all')
  useEffect(() => {
    const s = readQueryParamOnce('severity') as Severity | null
    if (s && SEVERITIES.includes(s)) setSeverity(s)
    const c = readQueryParamOnce('category') as AuditCategory | null
    if (c && CATEGORIES.includes(c)) setCategory(c)
  }, [])

  const issues = useMemo(() => {
    if (!r) return []
    const q = query.trim().toLowerCase()
    return r.issues.filter((i) => (severity === 'all' || i.severity === severity) && (category === 'all' || i.category === category) && (!q || i.title.toLowerCase().includes(q) || i.description.toLowerCase().includes(q) || i.affected.some((a) => a.label.toLowerCase().includes(q)) || i.ruleId.includes(q)))
  }, [r, query, severity, category])

  if (!r) return <NoAudit audit={audit} what="the audit results" />
  const clear = () => { setQuery(''); setSeverity('all'); setCategory('all') }

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Filter issues" className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Search issues, tokens, components or rule ids" ariaLabel="Search issues" className="w-[320px] max-w-full" />
        <SegmentedControl ariaLabel="Severity" size="sm" value={severity} onChange={setSeverity} options={[{ value: 'all', label: `All ${r.issues.length}` }, ...SEVERITIES.map((s) => ({ value: s, label: `${SEVERITY_LABEL[s]} ${r.counts[s]}` }))]} />
        <label className="sr-only" htmlFor="issue-category">Category</label>
        <Select id="issue-category" selectSize="sm" value={category} onChange={(e) => setCategory(e.target.value as AuditCategory | 'all')} className="w-[200px]" options={[{ value: 'all', label: 'All categories' }, ...CATEGORIES.map((c) => ({ value: c, label: `${CATEGORY_LABEL[c]} (${r.counts.byCategory[c] ?? 0})` }))]} />
        <span className="ml-auto text-[12.5px] text-ink-3" aria-live="polite">{issues.length} of {r.issues.length}</span>
      </div>
      {issues.length === 0 ? (
        <EmptyState icon={<SearchX size={18} />} title={r.issues.length === 0 ? 'No issues found' : 'No issues match'} description={r.issues.length === 0 ? 'Every enabled rule passed for this system.' : 'Try a shorter search or clear the filters.'} action={r.issues.length > 0 ? <Button onClick={clear}>Clear filters</Button> : undefined} />
      ) : (
        <ul className="flex flex-col gap-2">{issues.map((i) => <IssueCard key={i.id} issue={i} />)}</ul>
      )}
    </div>
  )
}
