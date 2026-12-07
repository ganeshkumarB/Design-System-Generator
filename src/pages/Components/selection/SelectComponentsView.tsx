import { useMemo, useState } from 'react'
import { ChevronDown, SearchX } from 'lucide-react'
import { Button, EmptyState, SearchInput, Select, useDsStyle } from '../../../components/common'
import { useDesignSystem } from '../../../store/designSystemStore'
import { CATALOG, CATALOG_CATEGORIES, SORT_OPTIONS, countOf, matchesQuery, sortEntries, type CatalogCategory, type CatalogSort } from '../../../studio/catalog'
import { useComponentSelection } from '../../../studio/useComponentSelection'
import { useQueryParam } from '../../../hooks/useQueryParam'
import { cx } from '../../../utils/format'
import { CatalogCard, TriCheckbox } from './parts'
import { CATEGORY_ICON } from './categoryIcons'
import { SelectionSummary, SelectionBar } from './SelectionSummary'

type Filter = CatalogCategory | 'all'
const FILTERS: readonly Filter[] = ['all', ...CATALOG_CATEGORIES.map((c) => c.id)]
const SORTS = SORT_OPTIONS.map((o) => o.value)
const TOTAL_IN = Object.fromEntries(CATALOG_CATEGORIES.map((c) => [c.id, CATALOG.filter((e) => e.category === c.id).length])) as Record<CatalogCategory, number>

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
  const [collapsed, setCollapsed] = useState<Set<CatalogCategory>>(new Set())

  const visible = useMemo(
    () => sortEntries(CATALOG.filter((e) => (filter === 'all' || e.category === filter) && matchesQuery(e, query)), sort),
    [filter, query, sort],
  )
  const groups = useMemo(
    () => CATALOG_CATEGORIES.map((c) => ({ ...c, items: visible.filter((e) => e.category === c.id) })).filter((g) => g.items.length > 0),
    [visible],
  )
  const visibleIds = visible.map((e) => e.id)
  const visibleOn = visibleIds.filter((id) => selected.has(id)).length
  const searching = query.trim() !== ''

  const toggleGroup = (id: CatalogCategory) => setCollapsed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const continueToStyles = () => onGo('#/cg-gallery?from=selection')

  return (
    <div className="flex items-start gap-6">
      {/* Category filter: a list beside the grid on wide screens, chips above it otherwise */}
      <nav aria-label="Component categories" className="sticky top-0 hidden w-[184px] shrink-0 xl:block">
        <ul className="flex flex-col gap-0.5">
          {FILTERS.map((f) => {
            const Icon = CATEGORY_ICON[f]
            const on = f === filter
            const count = f === 'all' ? CATALOG.length : TOTAL_IN[f]
            return (
              <li key={f}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilter(f)}
                  className={cx(
                    'flex h-9 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-500',
                    on ? 'bg-accent-50 font-semibold text-accent-800' : 'text-ink-2 hover:bg-slate-100 hover:text-ink',
                  )}
                >
                  <Icon size={16} strokeWidth={1.75} aria-hidden className={on ? 'text-accent-600' : 'text-ink-3'} />
                  <span className="min-w-0 flex-1 truncate">{f === 'all' ? 'All Components' : CATALOG_CATEGORIES.find((c) => c.id === f)!.name}</span>
                  <span className={cx('tabular rounded-[6px] px-1.5 text-[11.5px] font-medium', on ? 'bg-accent-100 text-accent-800' : 'text-ink-3')}>{count}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <section aria-label="Components" className="min-w-0 flex-1">
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <SearchInput value={query} onChange={setQuery} placeholder="Search components" ariaLabel="Search components" className="w-full sm:w-[260px]" />
          <TriCheckbox
            checked={visible.length > 0 && visibleOn === visible.length}
            mixed={visibleOn > 0}
            onChange={(on) => setMany(visibleIds, on)}
            label={`${searching ? 'Select all results' : 'Select all shown'}, ${visible.length}`}
          >
            <span aria-hidden>{searching ? 'Select all results' : 'Select all'} <span className="tabular text-ink-3">({visible.length})</span></span>
          </TriCheckbox>
          <div className="ml-auto flex items-center gap-2">
            <label htmlFor="component-sort" className="text-[12.5px] text-ink-3">Sort by</label>
            <Select id="component-sort" selectSize="sm" value={sort} onChange={(e) => setSort(e.target.value as CatalogSort)} options={SORT_OPTIONS} className="w-[150px]" />
          </div>
        </div>

        <div role="group" aria-label="Component categories" className="scrollbar-none -mx-1 mb-5 flex gap-1.5 overflow-x-auto px-1 pb-1 xl:hidden">
          {FILTERS.map((f) => {
            const on = f === filter
            return (
              <button
                key={f}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(f)}
                className={cx('flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-500', on ? 'border-accent-500 bg-accent-50 font-semibold text-accent-800' : 'border-line bg-surface text-ink-2 hover:border-line-strong')}
              >
                {f === 'all' ? 'All' : CATALOG_CATEGORIES.find((c) => c.id === f)!.name}
                <span className="tabular text-[11.5px] text-ink-3">{f === 'all' ? CATALOG.length : TOTAL_IN[f]}</span>
              </button>
            )
          })}
        </div>

        <p className="sr-only" aria-live="polite">{searching ? `${countOf(visible.length, 'component')} match` : ''}</p>

        {groups.length === 0 ? (
          <EmptyState
            icon={<SearchX size={18} aria-hidden />}
            title={`No components match “${query.trim()}”`}
            description={filter === 'all' ? 'Try another name, like “field” or “menu”.' : 'Try another name, or search all categories.'}
            action={
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setQuery('')}>Clear search</Button>
                {filter !== 'all' && <Button size="sm" variant="ghost" onClick={() => setFilter('all')}>Search all categories</Button>}
              </div>
            }
          />
        ) : (
          <div className="flex flex-col gap-7">
            {groups.map((g) => {
              const groupIds = g.items.map((e) => e.id)
              const on = groupIds.filter((id) => selected.has(id)).length
              const open = !collapsed.has(g.id)
              const headingId = `cat-${g.id}`
              return (
                <section key={g.id} aria-labelledby={headingId}>
                  <div className="mb-3 flex items-center gap-3">
                    <h3 id={headingId} className="min-w-0">
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={`${headingId}-items`}
                        onClick={() => toggleGroup(g.id)}
                        className="flex items-center gap-1.5 rounded-control py-1 pr-1.5 text-[14px] font-semibold text-ink outline-none hover:text-ink-2 focus-visible:ring-2 focus-visible:ring-accent-500"
                      >
                        <ChevronDown size={15} aria-hidden className={cx('text-ink-3 motion-safe:transition-transform', !open && '-rotate-90')} />
                        {g.name}
                        <span className="tabular font-normal text-ink-3">({g.items.length})</span>
                      </button>
                    </h3>
                    {on > 0 && <span className="tabular text-[12px] text-accent-700">{on} selected</span>}
                    <TriCheckbox className="ml-auto text-[12.5px]" checked={on === g.items.length} mixed={on > 0} onChange={(next) => setMany(groupIds, next)} label={`Select all ${g.name}`}>
                      <span aria-hidden>Select all</span>
                    </TriCheckbox>
                  </div>
                  <div id={`${headingId}-items`} hidden={!open} className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(136px,1fr))]">
                    {g.items.map((e) => (
                      <CatalogCard key={e.id} entry={e} selected={selected.has(e.id)} onToggle={() => toggle(e.id)} dsStyle={dsStyle} />
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        )}

        <SelectionBar ids={ids} onRemove={toggle} onContinue={continueToStyles} />
      </section>

      <SelectionSummary ids={ids} onRemove={toggle} onContinue={continueToStyles} className="sticky top-0 hidden w-[300px] shrink-0 xl:flex" />
    </div>
  )
}
