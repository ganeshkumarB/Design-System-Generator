import { useMemo, useState, type ReactNode } from 'react'
import { ChevronRight, UserRoundCheck } from 'lucide-react'
import {
  CATEGORIES, CATEGORY_NAME, MANUAL_CHECKS, MANUAL_STATUSES, MANUAL_STATUS_LABEL, manualProgress, manualStatusOf, wcagLabel,
  type ManualCategory, type ManualCheck, type ManualEntry, type ManualState, type ManualStatus,
} from '../../accessibility'
import { Card, EmptyState, Button } from '../../components/common'
import { cx, formatRelative } from '../../utils/format'
import { DEFAULT_MANUAL_FILTER, selectClass, type ManualFilter } from './constants'
import { FilterSelect, ManualStatusIcon } from './ui'

const categoryName = (c: ManualCategory) => (c === 'general' ? 'General' : CATEGORY_NAME[c])

function NoteField({ id, value, onCommit }: { id: string; value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState(value)
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-[11.5px] font-medium text-ink-3">Reviewer note (optional)</label>
      <textarea
        id={id}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (draft.trim() !== value) onCommit(draft.trim()) }}
        rows={2}
        maxLength={2000}
        placeholder="What you tested, where it failed, a ticket reference"
        className="min-h-[56px] w-full resize-y rounded-control border border-line bg-surface px-2.5 py-1.5 text-[13px] leading-[1.5] text-ink placeholder:text-ink-3 hover:border-line-strong focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-200"
      />
    </div>
  )
}

function CheckRow({ check, entry, open, onToggle, onUpdate }: { check: ManualCheck; entry: ManualEntry | undefined; open: boolean; onToggle: () => void; onUpdate: (patch: Partial<ManualEntry>) => void }) {
  const status = entry?.status ?? 'not-reviewed'
  const base = `a11y-manual-${check.id}`
  return (
    <li className="border-b border-line last:border-b-0">
      <div className={cx('flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-2', open && 'bg-slate-50')}>
        <button type="button" id={`${base}-toggle`} aria-expanded={open} aria-controls={`${base}-panel`} onClick={onToggle} className="flex min-w-0 flex-1 basis-[260px] items-start gap-2.5 rounded text-left">
          <ChevronRight size={14} aria-hidden className={cx('mt-1 shrink-0 text-ink-3 motion-safe:transition-transform', open && 'rotate-90')} />
          <span className="min-w-0">
            <span className="block text-[13px] font-medium leading-5 text-ink">{check.title}</span>
            <span className="block text-[12px] leading-[1.45] text-ink-3">{categoryName(check.category)} · <span className="font-mono text-[11.5px]">{check.wcag.id}</span> {check.wcag.name}{entry?.note ? ' · has a note' : ''}</span>
          </span>
        </button>
        <span className="flex shrink-0 items-center gap-1.5 pl-6 sm:pl-0">
          <ManualStatusIcon status={status} />
          <select aria-label={`Reviewer status for: ${check.title}`} value={status} onChange={(e) => onUpdate({ status: e.target.value as ManualStatus })} className={cx(selectClass, 'w-[150px] border-dashed')}>
            {MANUAL_STATUSES.map((s) => <option key={s} value={s}>{MANUAL_STATUS_LABEL[s]}</option>)}
          </select>
        </span>
      </div>
      {open && (
        <div id={`${base}-panel`} role="region" aria-labelledby={`${base}-toggle`} className="grid grid-cols-1 gap-4 border-t border-line px-4 pb-4 pt-3 sm:pl-[42px] lg:grid-cols-2">
          <div className="min-w-0">
            <h4 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">What to check</h4>
            <p className="mt-1 max-w-[68ch] text-[13px] leading-[1.55] text-ink">{check.what}</p>
            <p className="mt-2 text-[12.5px] text-ink-2">Criterion: {wcagLabel(check.wcag)}</p>
          </div>
          <div className="min-w-0">
            <h4 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">How to test</h4>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-[13px] leading-[1.55] text-ink">
              {check.steps.map((s) => <li key={s}>{s}</li>)}
            </ol>
          </div>
          <div className="min-w-0 lg:col-span-2">
            <NoteField id={`${base}-note`} value={entry?.note ?? ''} onCommit={(note) => onUpdate({ note })} />
            {entry?.at && <p className="mt-1 text-[12px] text-ink-3">Last updated {formatRelative(entry.at)}.</p>}
          </div>
        </div>
      )}
    </li>
  )
}

export function ManualTab({ state, onUpdate, filter, onFilter, scannerSection }: {
  state: ManualState
  onUpdate: (checkId: string, patch: Partial<ManualEntry>) => void
  filter: ManualFilter
  onFilter: (f: ManualFilter) => void
  /** Scanner findings that need a person, already filtered by the same category */
  scannerSection: ReactNode
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const progress = useMemo(() => manualProgress(state), [state])
  const visible = useMemo(() => MANUAL_CHECKS.filter((c) => (filter.category === 'all' || c.category === filter.category) && (filter.status === 'all' || manualStatusOf(state, c.id) === filter.status)), [state, filter])
  const toggle = (id: string) => setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const groups = useMemo(() => {
    const order: ManualCategory[] = [...CATEGORIES.map((c) => c.id), 'general']
    return order.map((id) => ({ id, checks: visible.filter((c) => c.category === id) })).filter((g) => g.checks.length)
  }, [visible])

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="a11y-manual-heading">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 max-w-[640px]">
            <h2 id="a11y-manual-heading" className="flex items-center gap-2 text-[15px] font-semibold text-ink"><UserRoundCheck size={16} aria-hidden className="text-ink-3" />Manual review checklist</h2>
            <p className="mt-1 text-[12.5px] leading-[1.5] text-ink-2">Checks that static analysis cannot decide. A reviewer sets each status; they are saved in this browser for this design system and reported apart from automated results.</p>
            <p className="mt-1.5 text-[13px] text-ink"><strong className="tabular font-semibold">{progress.reviewed} of {progress.total} reviewed</strong><span className="text-ink-2">: <span className="tabular">{progress.pass}</span> pass, <span className="tabular">{progress.fail}</span> fail, <span className="tabular">{progress.na}</span> not applicable, <span className="tabular">{progress.notReviewed}</span> not reviewed</span></p>
          </div>
          <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:grid-cols-[190px_160px]">
            <FilterSelect<ManualCategory | 'all'> label="Category" value={filter.category} onChange={(category) => onFilter({ ...filter, category })} options={[{ value: 'all', label: 'All categories' }, ...CATEGORIES.map((c) => ({ value: c.id as ManualCategory, label: c.name })), { value: 'general', label: 'General' }]} />
            <FilterSelect<ManualStatus | 'all'> label="Status" value={filter.status} onChange={(status) => onFilter({ ...filter, status })} options={[{ value: 'all', label: 'All statuses' }, ...MANUAL_STATUSES.map((s) => ({ value: s, label: MANUAL_STATUS_LABEL[s] }))]} />
          </div>
        </div>
        <p role="status" aria-live="polite" className="mb-2 text-[12.5px] text-ink-2">{visible.length === MANUAL_CHECKS.length ? `Showing all ${MANUAL_CHECKS.length} checks.` : `Showing ${visible.length} of ${MANUAL_CHECKS.length} checks.`}</p>
        {visible.length === 0 ? (
          <EmptyState title="No checks match these filters" description="Change the category or status to see other checks." action={<Button size="sm" onClick={() => onFilter(DEFAULT_MANUAL_FILTER)}>Show all checks</Button>} />
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map((g) => (
              <Card key={g.id} padded={false} as="div" className="overflow-hidden border-dashed">
                <h3 className="border-b border-line bg-slate-50 px-4 py-2 text-[13px] font-semibold text-ink">{categoryName(g.id)}</h3>
                <ul>
                  {g.checks.map((c) => <CheckRow key={c.id} check={c} entry={state[c.id]} open={expanded.has(c.id)} onToggle={() => toggle(c.id)} onUpdate={(patch) => onUpdate(c.id, patch)} />)}
                </ul>
              </Card>
            ))}
          </div>
        )}
      </section>
      {scannerSection}
    </div>
  )
}
