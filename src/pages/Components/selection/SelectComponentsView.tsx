import { useMemo, useState } from 'react'
import { SearchX } from 'lucide-react'
import { Button, EmptyState, SearchInput, Select, Tabs, useDsStyle } from '../../../components/common'
import { useDesignSystem } from '../../../store/designSystemStore'
import { CATALOG, CATALOG_CATEGORIES, SORT_OPTIONS, countOf, matchesQuery, sortEntries, type CatalogCategory, type CatalogSort } from '../../../studio/catalog'
import { useComponentSelection } from '../../../studio/useComponentSelection'
import { useQueryParam } from '../../../hooks/useQueryParam'
import { CatalogCard } from './parts'
import { SelectionBar } from './SelectionSummary'

type Filter = CatalogCategory | 'all'
const FILTERS: readonly Filter[] = ['all', ...CATALOG_CATEGORIES.map((c) => c.id)]
const SORTS = SORT_OPTIONS.map((o) => o.value)
const TOTAL_IN = Object.fromEntries(CATALOG_CATEGORIES.map((c) => [c.id, CATALOG.filter((e) => e.category === c.id).length])) as Record<CatalogCategory, number>
const FILTER_TABS = FILTERS.map((f) => ({ id: f, label: f === 'all' ? 'All' : CATALOG_CATEGORIES.find((c) => c.id === f)!.name, count: f === 'all' ? CATALOG.length : TOTAL_IN[f] }))

/** Select all / Clear for a set of components, as a quiet text button */
function BulkToggle({ ids, selected, onSet, label }: { ids: string[]; selected: Set<string>; onSet: (ids: string[], on: boolean) => void; label: string }) {
  const all = ids.length > 0 && ids.every((id) => selected.has(id))
  return (
    <button
      type="button"
      onClick={() => onSet(ids, !all)}
      aria-label={`${all ? 'Clear' : 'Select all'}: ${label}`}
      className="h-7 shrink-0 rounded-control px-2 text-[12.5px] font-medium text-ink-2 outline-none hover:bg-slate-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500"
    >
      {all ? 'Clear' : 'Select all'}
    </button>
  )
}

/**
 * Build Components, step one: choose which components the design system includes.
 * The category and sort live in the URL so the view can be linked; the selection lives on the system.
 */
export function SelectComponentsView({ onGo }: { onGo: (href: string) => void }) {
  const { active, activeTheme } = useDesignSystem()
  const dsStyle = useDsStyle(active, activeTheme)
  const { selected, ids, toggle, setMany } = useComponentSelection()
  const [filter, setFilter] = useQueryParam<Filter>('components', 'cat', 'all', FILTERS)
  const [sort, setSort] = useQueryParam<CatalogSort>('components', 'sort', 'popular', SORTS)
  const [query, setQuery] = useState('')

  const visible = useMemo(
    () => sortEntries(CATALOG.filter((e) => (filter === 'all' || e.category === filter) && matchesQuery(e, query)), sort),
    [filter, query, sort],
  )
  const groups = useMemo(
    () => CATALOG_CATEGORIES.map((c) => ({ ...c, items: visible.filter((e) => e.category === c.id) })).filter((g) => g.items.length > 0),
    [visible],
  )
  const searching = query.trim() !== ''
  const continueToStyles = () => onGo('#/cg-gallery?from=selection')

  return (
    <section aria-label="Components">
      <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search components" ariaLabel="Search components" className="w-full sm:w-[220px]" />
        <Tabs variant="pills" ariaLabel="Component categories" value={filter} onChange={setFilter} items={FILTER_TABS} className="min-w-0 max-w-full" />
        <div className="ml-auto flex items-center gap-1">
          <BulkToggle ids={visible.map((e) => e.id)} selected={selected} onSet={setMany} label={searching ? 'all results' : 'all shown'} />
          <Select selectSize="sm" aria-label="Sort components" value={sort} onChange={(e) => setSort(e.target.value as CatalogSort)} options={SORT_OPTIONS} className="w-[140px]" />
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{searching ? `${countOf(visible.length, 'component')} match` : ''}</p>

      {groups.length === 0 ? (
        <EmptyState
          icon={<SearchX size={18} aria-hidden />}
          title={`No components match “${query.trim()}”`}
          description="Try another name, like “field” or “menu”."
          action={
            <div className="flex gap-2">
              <Button size="sm" onClick={() => setQuery('')}>Clear search</Button>
              {filter !== 'all' && <Button size="sm" variant="ghost" onClick={() => setFilter('all')}>Search all categories</Button>}
            </div>
          }
        />
      ) : (
        <div className="flex flex-col gap-9">
          {groups.map((g) => {
            const groupIds = g.items.map((e) => e.id)
            const on = groupIds.filter((id) => selected.has(id)).length
            const headingId = `cat-${g.id}`
            return (
              <section key={g.id} aria-labelledby={headingId}>
                <div className="mb-3 flex items-center gap-2">
                  <h3 id={headingId} className="text-[14px] font-semibold text-ink">
                    {g.name} <span className="tabular font-normal text-ink-3">{g.items.length}</span>
                  </h3>
                  {on > 0 && <span className="tabular rounded-[6px] bg-accent-50 px-1.5 text-[11.5px] font-medium text-accent-800">{on} selected</span>}
                  <span className="ml-auto"><BulkToggle ids={groupIds} selected={selected} onSet={setMany} label={g.name} /></span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(164px,1fr))]">
                  {g.items.map((e) => (
                    <CatalogCard key={e.id} entry={e} selected={selected.has(e.id)} onToggle={() => toggle(e.id)} dsStyle={dsStyle} />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <SelectionBar ids={ids} onRemove={toggle} onClear={() => setMany(ids, false)} onContinue={continueToStyles} />
    </section>
  )
}
