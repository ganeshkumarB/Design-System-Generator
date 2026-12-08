import { useMemo } from 'react'
import { SearchInput } from '../../components/common'
import { CATEGORIES, COMPONENTS, type ComponentDef } from '../../components/ui-library'
import { cx } from '../../utils/format'

export function ComponentRail({ selected, onSelect, query, onQuery }: { selected: string; onSelect: (id: string) => void; query: string; onQuery: (q: string) => void }) {
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const match = (c: ComponentDef) => !q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
    return CATEGORIES.map((cat) => ({ ...cat, items: COMPONENTS.filter((c) => c.category === cat.id && match(c)) })).filter((g) => g.items.length > 0)
  }, [query])

  return (
    <aside className="flex max-h-[240px] w-full shrink-0 flex-col gap-3 self-start rounded-card border border-line bg-surface p-3 lg:sticky lg:top-0 lg:max-h-[calc(100vh-7rem)] lg:w-[220px] lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0" aria-label="Component list">
      <SearchInput value={query} onChange={onQuery} placeholder="Find a component" ariaLabel="Find a component" />
      <nav className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pr-1" aria-label="Components">
        {groups.length === 0 && <p className="px-2 py-6 text-center text-[12.5px] text-ink-3">No components match “{query}”.</p>}
        {groups.map((g) => (
          <div key={g.id} className="mb-3">
            <p className="mb-1 flex items-center justify-between px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">
              {g.name}
              <span className="tabular font-medium text-ink-4">{g.items.length}</span>
            </p>
            <ul className="flex flex-col gap-px">
              {g.items.map((c) => {
                const current = c.id === selected
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      aria-current={current ? 'true' : undefined}
                      onClick={() => onSelect(c.id)}
                      className={cx(
                        'flex h-8 w-full items-center rounded-full px-3 text-left text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-1',
                        current ? 'bg-ink font-medium text-on-ink' : 'text-ink-2 hover:bg-slate-200/60 hover:text-ink',
                      )}
                    >
                      <span className="truncate">{c.name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  )
}
