import { useMemo, useState } from 'react'
import { SearchX } from 'lucide-react'
import { Button, ConfirmDialog, EmptyState, SearchInput, SegmentedControl, Select, useDsStyle } from '../../../components/common'
import { useDesignSystem } from '../../../store/designSystemStore'
import { useToast } from '../../../hooks/useToast'
import { CATALOG, CATALOG_CATEGORIES, SORT_OPTIONS, countOf, matchesQuery, selectionDiff, sortEntries, type CatalogSort, type StartingSet } from '../../../studio/catalog'
import { useComponentSelection } from '../../../studio/useComponentSelection'
import { useQueryParam } from '../../../hooks/useQueryParam'
import { cx } from '../../../utils/format'
import { CatalogCard, CheckMark } from './parts'
import { SelectionBar } from './SelectionSummary'

type Show = 'all' | 'selected' | 'unselected'
const SHOWS: readonly Show[] = ['all', 'selected', 'unselected']
const SORTS = SORT_OPTIONS.map((o) => o.value)

/** The starting sets as buttons: choosing one replaces the selection, so it is an action, not a radio to arrow through */
function StartFrom({ sets, current, edited, onPick }: { sets: StartingSet[]; current?: StartingSet; edited: boolean; onPick: (s: StartingSet) => void }) {
  return (
    <section aria-labelledby="start-from" className="mb-6">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
        <h3 id="start-from" className="text-[13px] font-semibold text-ink">Start from</h3>
        <p className="text-[12.5px] text-ink-3">You can add or remove anything after.</p>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {sets.map((s) => {
          const on = current?.id === s.id
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(s)}
              className={cx(
                'flex items-start gap-2.5 rounded-[10px] border px-3 py-2.5 text-left outline-none transition-[border-color,box-shadow,background-color] duration-150',
                'focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
                on ? 'border-accent-500 bg-accent-50 shadow-[0_0_0_1px_var(--color-accent-500)]' : 'border-line bg-surface hover:border-line-strong',
              )}
            >
              <span aria-hidden className={cx('mt-0.5 h-4 w-4 shrink-0 rounded-full bg-surface', on ? 'shadow-[inset_0_0_0_5px_var(--color-accent-600)]' : 'shadow-[inset_0_0_0_1.5px_var(--color-line-strong)]')} />
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold text-ink">{s.name}</span>
                <span className="mt-0.5 block text-[12px] leading-[1.4] text-ink-3">{on && edited ? 'Edited since. Choose again to go back to it.' : s.summary}</span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

/** Select or clear a whole category from its heading */
function GroupCheck({ ids, selected, onSet, label }: { ids: string[]; selected: Set<string>; onSet: (ids: string[], on: boolean) => void; label: string }) {
  const n = ids.filter((id) => selected.has(id)).length
  const all = ids.length > 0 && n === ids.length
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={all ? true : n > 0 ? 'mixed' : false}
      aria-label={`All ${label}`}
      onClick={() => onSet(ids, !all)}
      className="group -m-1 flex h-6 w-6 items-center justify-center rounded-[6px] outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
    >
      <CheckMark state={all ? true : n > 0 ? 'mixed' : false} />
    </button>
  )
}

/**
 * Build Components, step one: choose which components the design system includes, starting from a set.
 * The filter and sort live in the URL so the view can be linked; the selection and its starting set live on the system.
 */
export function SelectComponentsView({ onGo }: { onGo: (href: string) => void }) {
  const { active, activeTheme } = useDesignSystem()
  const { toast } = useToast()
  const dsStyle = useDsStyle(active, activeTheme)
  const { selected, ids, toggle, setMany, sets, base, applySet } = useComponentSelection()
  const [show, setShow] = useQueryParam<Show>('components', 'show', 'all', SHOWS)
  const [sort, setSort] = useQueryParam<CatalogSort>('components', 'sort', 'popular', SORTS)
  const [query, setQuery] = useState('')
  const [confirm, setConfirm] = useState<StartingSet | null>(null)

  const diff = useMemo(() => (base ? selectionDiff(base.ids, ids) : { added: [], removed: [] }), [base, ids])
  const edited = diff.added.length + diff.removed.length > 0

  const visible = useMemo(
    () => sortEntries(CATALOG.filter((e) => (show === 'all' || (show === 'selected') === selected.has(e.id)) && matchesQuery(e, query)), sort),
    [show, selected, query, sort],
  )
  const groups = useMemo(
    () => CATALOG_CATEGORIES.map((c) => ({ ...c, items: visible.filter((e) => e.category === c.id) })).filter((g) => g.items.length > 0),
    [visible],
  )
  const searching = query.trim() !== ''
  const continueToStyles = () => onGo('#/cg-gallery?from=selection')

  const apply = (s: StartingSet) => {
    applySet(s)
    setConfirm(null)
    toast({ title: s.id === 'empty' ? 'Selection cleared' : `Started from ${s.name}`, description: s.id === 'empty' ? undefined : `${countOf(s.ids.length, 'component')} selected.` })
  }
  // Choosing a set replaces the selection, so ask first whenever that would lose picks the user made by hand
  const pick = (s: StartingSet) => {
    const same = s.ids.length === ids.length && s.ids.every((id) => selected.has(id))
    if (same) { if (base?.id !== s.id) applySet(s); return }
    const handPicked = ids.length > 0 && (!base || edited)
    if (handPicked) setConfirm(s); else apply(s)
  }

  return (
    <section aria-label="Components">
      <StartFrom sets={sets} current={base} edited={edited} onPick={pick} />

      <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search components" ariaLabel="Search components" className="w-full sm:w-[240px]" />
        <SegmentedControl
          ariaLabel="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: 'all', label: <>All <span className="tabular text-ink-4">{CATALOG.length}</span></> },
            { value: 'selected', label: <>Selected <span className="tabular text-ink-4">{ids.length}</span></> },
            { value: 'unselected', label: <>Not selected <span className="tabular text-ink-4">{CATALOG.length - ids.length}</span></> },
          ]}
        />
        <Select selectSize="sm" aria-label="Sort components" value={sort} onChange={(e) => setSort(e.target.value as CatalogSort)} options={SORT_OPTIONS} className="ml-auto w-[150px]" />
      </div>

      <p className="sr-only" aria-live="polite">{searching ? `${countOf(visible.length, 'component')} match` : ''}</p>

      {groups.length === 0 ? (
        searching ? (
          <EmptyState
            icon={<SearchX size={18} aria-hidden />}
            title={`No components match “${query.trim()}”`}
            description={show === 'all' ? 'Try another name, like “field” or “menu”.' : 'Some may be in the other list.'}
            action={
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setQuery('')}>Clear search</Button>
                {show !== 'all' && <Button size="sm" variant="ghost" onClick={() => setShow('all')}>Search all components</Button>}
              </div>
            }
          />
        ) : (
          <EmptyState
            title={show === 'selected' ? 'Nothing selected yet' : 'Every component is selected'}
            description={show === 'selected' ? 'Start from a set above, or pick components one by one.' : 'Your system includes all of them.'}
            action={<Button size="sm" onClick={() => setShow('all')}>Show all components</Button>}
          />
        )
      ) : (
        <div className="flex flex-col gap-8">
          {groups.map((g) => {
            const groupIds = g.items.map((e) => e.id)
            const on = groupIds.filter((id) => selected.has(id)).length
            const headingId = `cat-${g.id}`
            return (
              <section key={g.id} aria-labelledby={headingId}>
                <div className="mb-3 flex items-center gap-2.5">
                  <GroupCheck ids={groupIds} selected={selected} onSet={setMany} label={g.name} />
                  <h3 id={headingId} className="text-[14px] font-semibold text-ink">{g.name}</h3>
                  <span className="tabular text-[12.5px] text-ink-3">{on} of {g.items.length}</span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(156px,1fr))]">
                  {g.items.map((e) => (
                    <CatalogCard key={e.id} entry={e} selected={selected.has(e.id)} onToggle={() => toggle(e.id)} dsStyle={dsStyle} />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <SelectionBar ids={ids} base={base} diff={diff} onRemove={toggle} onClear={() => setMany(ids, false)} onContinue={continueToStyles} />

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm?.id === 'empty' ? 'Clear your selection?' : `Start from ${confirm?.name ?? ''}?`}
        description={
          confirm?.id === 'empty'
            ? `This removes all ${countOf(ids.length, 'component')} you selected.`
            : `This replaces your ${countOf(ids.length, 'component')} with the ${countOf(confirm?.ids.length ?? 0, 'component')} in ${confirm?.name ?? ''}. Changes you made by hand are lost.`
        }
        confirmLabel={confirm?.id === 'empty' ? 'Clear selection' : 'Replace selection'}
        onConfirm={() => confirm && apply(confirm)}
      />
    </section>
  )
}
