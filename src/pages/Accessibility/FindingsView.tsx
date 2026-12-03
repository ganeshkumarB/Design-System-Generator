import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  CATEGORIES, DEFAULT_FILTER, SOURCES, SOURCE_LABEL, criteriaIn, filterFindings, groupFindings, paginate, rulesIn,
  type CategoryId, type FindingFilter, type FindingSource, type GroupBy, type Outcome, type OutcomeFilter, type WorkspaceFinding,
} from '../../accessibility'
import { Button, Card, EmptyState, SearchInput, SegmentedControl } from '../../components/common'
import { FindingRow, type FindingActions } from './FindingRow'
import { OUTCOME_ONE, OUTCOME_PLURAL, findingButtonId } from './constants'
import { FilterSelect, OutcomeIcon } from './ui'

const PAGE_SIZE = 50
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export interface FindingsViewProps {
  /** Everything this view can show, before filters */
  findings: WorkspaceFinding[]
  filter: FindingFilter
  onFilter: (next: FindingFilter) => void
  groupBy: GroupBy
  onGroupBy: (g: GroupBy) => void
  actions: FindingActions
  /** Themes to offer as a filter (design-system and component findings carry a theme) */
  themes?: Array<{ id: string; name: string }>
  /** Cross-source views show where each finding comes from and can filter by it */
  sourceFilter?: { value: FindingSource | 'all'; onChange: (s: FindingSource | 'all') => void }
  /** Finding to reveal, expand and focus (deep link) */
  focusId?: string | null
  /** Shown instead of the list when there is nothing to check at all */
  empty?: ReactNode
  /** Said under the result count, e.g. that codebase passes are not counted */
  note?: ReactNode
  affectedLabel: string
  title: string
}

export function FindingsView({ findings, filter, onFilter, groupBy, onGroupBy, actions, themes, sourceFilter, focusId, empty, note, affectedLabel, title }: FindingsViewProps) {
  const query = useDeferredValue(filter.query)
  const sourceValue = sourceFilter?.value ?? 'all'
  const scoped = useMemo(() => (sourceValue !== 'all' ? findings.filter((f) => f.source === sourceValue) : findings), [findings, sourceValue])
  const criteria = useMemo(() => criteriaIn(scoped), [scoped])
  const rules = useMemo(() => rulesIn(scoped), [scoped])
  const categories = useMemo(() => { const present = new Set(scoped.map((f) => f.category)); return CATEGORIES.filter((c) => present.has(c.id)) }, [scoped])

  // Outcome counts follow every other filter, so the numbers on the outcome control always match the list they open
  const inScope = useMemo(() => filterFindings(scoped, { ...filter, query, outcome: 'all' }), [scoped, filter, query])
  const counts = useMemo(() => { const c: Record<Outcome, number> = { pass: 0, warning: 0, failure: 0, manual: 0 }; for (const f of inScope) c[f.outcome]++; return c }, [inScope])
  const groups = useMemo(() => groupFindings(filterFindings(inScope, { ...DEFAULT_FILTER, outcome: filter.outcome }), groupBy), [inScope, filter.outcome, groupBy])
  const ordered = useMemo(() => groups.flatMap((g) => g.findings.map((f) => ({ f, group: g }))), [groups])

  // The page resets whenever the list it indexes changes; a deep-linked finding picks the first page shown
  const viewKey = `${JSON.stringify({ ...filter, query })}|${groupBy}|${sourceValue}`
  const [paging, setPaging] = useState<{ key: string | null; page: number }>({ key: null, page: 1 })
  const focusIndex = focusId ? ordered.findIndex((x) => x.f.id === focusId) : -1
  const wanted = paging.key === viewKey ? paging.page : paging.key === null && focusIndex >= 0 ? Math.floor(focusIndex / PAGE_SIZE) + 1 : 1
  const window_ = paginate(ordered, wanted, PAGE_SIZE)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(focusId ? [focusId] : []))
  const toggle = useCallback((id: string) => setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n }), [])

  const statusRef = useRef<HTMLParagraphElement>(null)
  const focused = useRef(false)
  const focusPresent = focusIndex >= 0
  useEffect(() => {
    if (!focusId || !focusPresent || focused.current) return
    // Marked done only once it ran: an effect that is torn down first (StrictMode, a fast re-render) must be able to try again
    // A timer, not an animation frame: frames do not run while the tab is in the background
    const timer = window.setTimeout(() => {
      const el = document.getElementById(findingButtonId(focusId))
      if (!el) return
      focused.current = true
      el.focus()
      el.scrollIntoView({ block: 'center' })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [focusId, focusPresent])

  const set = (patch: Partial<FindingFilter>) => { setPaging({ key: 'changed', page: 1 }); onFilter({ ...filter, ...patch }) }
  const goTo = (page: number) => { setPaging({ key: viewKey, page }); window.setTimeout(() => statusRef.current?.focus(), 0) }
  // Applying a fix usually removes the row that had focus; move focus to the result count so it is not lost
  const rowActions = useMemo<FindingActions>(() => ({
    ...actions,
    onApplyFix: (f) => { actions.onApplyFix(f); window.setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) statusRef.current?.focus() }, 60) },
  }), [actions])

  if (findings.length === 0 && empty) return <>{empty}</>

  const shown = ordered.length
  const open = counts.failure + counts.warning + counts.manual
  const filtered = filter.category !== 'all' || filter.criterion !== 'all' || filter.themeId !== 'all' || filter.rule !== 'all' || filter.query.trim() !== ''
  const outcomeOptions: Array<{ value: OutcomeFilter; label: ReactNode }> = [
    { value: 'issues', label: `Open ${open}` },
    { value: 'failure', label: <><OutcomeIcon outcome="failure" size={12} />Failures {counts.failure}</> },
    { value: 'warning', label: <><OutcomeIcon outcome="warning" size={12} />Warnings {counts.warning}</> },
    ...(counts.manual || filter.outcome === 'manual' ? [{ value: 'manual' as const, label: <><OutcomeIcon outcome="manual" size={12} />Manual {counts.manual}</> }] : []),
    { value: 'pass', label: <><OutcomeIcon outcome="pass" size={12} />Passed {counts.pass}</> },
    { value: 'all', label: `All ${inScope.length}` },
  ]
  const summary = shown === 0 ? 'No findings match these filters.' : `Showing ${window_.from} to ${window_.to} of ${plural(shown, 'finding')}${filter.outcome === 'issues' ? ' that need attention' : ''}.`

  let lastGroup: string | null = null
  const sections: Array<{ group: (typeof ordered)[number]['group']; rows: WorkspaceFinding[] }> = []
  for (const { f, group } of window_.items) {
    if (group.key !== lastGroup) { sections.push({ group, rows: [] }); lastGroup = group.key }
    sections[sections.length - 1].rows.push(f)
  }

  return (
    <section aria-label={title}>
      <div className="mb-3 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <SegmentedControl<OutcomeFilter> ariaLabel="Outcome" value={filter.outcome} onChange={(outcome) => set({ outcome })} options={outcomeOptions} />
          <SegmentedControl<GroupBy> ariaLabel="Group findings by" size="sm" value={groupBy} onChange={(g) => { setPaging({ key: 'changed', page: 1 }); onGroupBy(g) }} options={[{ value: 'rule', label: 'By rule' }, { value: 'affected', label: affectedLabel }]} />
        </div>
        <div className="grid grid-cols-2 items-end gap-x-3 gap-y-2 md:flex md:flex-wrap">
          {sourceFilter && <FilterSelect<FindingSource | 'all'> label="Source" value={sourceFilter.value} onChange={(v) => { setPaging({ key: 'changed', page: 1 }); sourceFilter.onChange(v) }} options={[{ value: 'all', label: 'All sources' }, ...SOURCES.map((s) => ({ value: s, label: SOURCE_LABEL[s] }))]} className="md:w-[180px]" />}
          <FilterSelect<CategoryId | 'all'> label="Category" value={filter.category} onChange={(category) => set({ category })} options={[{ value: 'all', label: 'All categories' }, ...categories.map((c) => ({ value: c.id, label: c.name })), ...(filter.category !== 'all' && !categories.some((c) => c.id === filter.category) ? CATEGORIES.filter((c) => c.id === filter.category).map((c) => ({ value: c.id, label: c.name })) : [])]} className="md:w-[190px]" />
          <FilterSelect label="WCAG criterion" value={filter.criterion} onChange={(criterion) => set({ criterion })} options={[{ value: 'all', label: 'All criteria' }, ...criteria.map((c) => ({ value: c.id, label: `${c.id} ${c.name}` })), ...(filter.criterion !== 'all' && !criteria.some((c) => c.id === filter.criterion) ? [{ value: filter.criterion, label: filter.criterion }] : [])]} className="md:w-[220px]" />
          <FilterSelect label="Rule" value={filter.rule} onChange={(rule) => set({ rule })} options={[{ value: 'all', label: 'All rules' }, ...rules.map((r) => ({ value: r.rule, label: r.name })), ...(filter.rule !== 'all' && !rules.some((r) => r.rule === filter.rule) ? [{ value: filter.rule, label: filter.rule }] : [])]} className="md:w-[220px]" />
          {themes && themes.length > 1 && <FilterSelect label="Theme" value={filter.themeId} onChange={(themeId) => set({ themeId })} options={[{ value: 'all', label: 'All themes' }, ...themes.map((t) => ({ value: t.id, label: t.name }))]} className="md:w-[150px]" />}
          <div className="col-span-2 flex min-w-0 flex-col gap-1 md:ml-auto md:w-[240px]">
            <span className="text-[11.5px] font-medium text-ink-3" aria-hidden>Search</span>
            <SearchInput value={filter.query} onChange={(q) => set({ query: q })} placeholder="Title, token, component, file" ariaLabel={`Search ${title.toLowerCase()}`} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p ref={statusRef} tabIndex={-1} role="status" aria-live="polite" className="rounded text-[12.5px] text-ink-2">{summary}</p>
          {filtered && <Button size="xs" variant="ghost" onClick={() => { setPaging({ key: 'changed', page: 1 }); onFilter({ ...DEFAULT_FILTER, outcome: filter.outcome }) }}>Clear filters</Button>}
        </div>
        {note && <p className="text-[12.5px] leading-[1.5] text-ink-2">{note}</p>}
      </div>

      {shown === 0 ? (
        filter.outcome === 'issues' && !filtered ? (
          <EmptyState
            title="No open issues from the automated checks in this view"
            description={counts.pass > 0 ? `${plural(counts.pass, 'automated check')} passed. They cover only part of WCAG 2.2 AA, so this is not a statement that the product conforms. The manual review covers what automation cannot decide.` : 'The rules that ran reported nothing. They cover only part of WCAG 2.2 AA, so this is not a statement that the product conforms.'}
            action={counts.pass > 0 ? <Button size="sm" onClick={() => set({ outcome: 'pass' })}>Show passed checks</Button> : undefined}
          />
        ) : (
          <EmptyState title="No findings match these filters" description="Change the outcome or clear the filters to see other results." action={<Button size="sm" onClick={() => { setPaging({ key: 'changed', page: 1 }); onFilter({ ...DEFAULT_FILTER, outcome: 'all' }) }}>Show all findings</Button>} />
        )
      ) : (
        <div className="flex flex-col gap-3">
          {sections.map(({ group, rows }) => (
            <Card key={group.key} padded={false} as="div" className="overflow-hidden">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line bg-slate-50 px-4 py-2">
                <h3 className="min-w-0 text-[13px] font-semibold text-ink"><span className="break-words">{group.label}</span>{group.detail && <span className="ml-2 break-all text-[12px] font-normal text-ink-3">{group.detail}</span>}</h3>
                <p className="flex flex-wrap items-center gap-x-3 text-[12px] text-ink-2">
                  {(['failure', 'warning', 'manual', 'pass'] as const).filter((o) => group.counts[o] > 0).map((o) => (
                    <span key={o} className="inline-flex items-center gap-1"><OutcomeIcon outcome={o} size={12} /><span className="tabular">{group.counts[o]}</span> {(group.counts[o] === 1 ? OUTCOME_ONE[o] : OUTCOME_PLURAL[o]).toLowerCase()}</span>
                  ))}
                </p>
              </div>
              <ul>
                {rows.map((f) => <FindingRow key={f.id} f={f} open={expanded.has(f.id)} onToggle={toggle} actions={rowActions} showSource={Boolean(sourceFilter)} />)}
              </ul>
            </Card>
          ))}
          {window_.pages > 1 && (
            <nav aria-label={`${title} pages`} className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12.5px] tabular text-ink-2">Page {window_.page} of {window_.pages}</p>
              <div className="flex items-center gap-2">
                <Button size="sm" icon={<ChevronLeft size={14} aria-hidden />} disabled={window_.page <= 1} onClick={() => goTo(window_.page - 1)}>Previous</Button>
                <Button size="sm" iconRight={<ChevronRight size={14} aria-hidden />} disabled={window_.page >= window_.pages} onClick={() => goTo(window_.page + 1)}>Next</Button>
              </div>
            </nav>
          )}
        </div>
      )}
    </section>
  )
}
