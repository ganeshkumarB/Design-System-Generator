import { useMemo, useState } from 'react'
import { SearchInput } from '../../components/common'
import { cx } from '../../utils/format'

import { sourceKey, type SourceItem, type SourceKind } from './sources'

const GROUP_LABEL: Record<SourceKind, string> = { saved: 'My components', gallery: 'Discovery gallery', template: 'Templates' }

/** Components to generate from, grouped by where they come from; arrow keys move through the list */
export function SourceList({ items, selected, onSelect }: { items: SourceItem[]; selected: string; onSelect: (item: SourceItem) => void }) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const shown = useMemo(() => items.filter((i) => !q || i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)), [items, q])
  const groups = (['saved', 'gallery', 'template'] as const).map((k) => ({ kind: k, items: shown.filter((i) => i.kind === k) })).filter((g) => g.items.length || g.kind === 'saved')
  const move = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const all = Array.from(e.currentTarget.closest('nav')?.querySelectorAll<HTMLButtonElement>('button[data-source]') ?? [])
    const i = all.indexOf(e.currentTarget)
    all[Math.min(all.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus()
  }
  return (
    <nav aria-label="Components" className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-line p-2"><SearchInput value={query} onChange={setQuery} placeholder="Find a component" ariaLabel="Find a component" /></div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-1.5">
        {groups.map((g) => (
          <section key={g.kind} aria-label={GROUP_LABEL[g.kind]} className="mb-2">
            <h3 className="px-2 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-ink-4">{GROUP_LABEL[g.kind]} <span className="tabular">{g.items.length}</span></h3>
            {g.items.length === 0 && <p className="px-2 py-1 text-[12px] text-ink-4">{q ? 'No match.' : 'None saved yet. Save one in the builder, or start from the gallery below.'}</p>}
            <ul>
              {g.items.map((i) => {
                const active = sourceKey(i) === selected
                return (
                  <li key={sourceKey(i)}>
                    <button type="button" data-source onKeyDown={move} aria-current={active ? 'true' : undefined} onClick={() => onSelect(i)} className={cx('flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-[12.5px] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-500', active ? 'bg-accent-50 font-medium text-accent-800' : 'text-ink-2 hover:bg-slate-100')}>
                      <span className="min-w-0 flex-1 truncate">{i.name}</span>
                      {i.note ? <span className="shrink-0 rounded-[6px] bg-amber-50 px-1.5 text-[10.5px] text-amber-800" title={i.note}>{i.note}</span> : <span className="shrink-0 text-[11px] text-ink-4">{i.category}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  )
}
