import { useMemo } from 'react'
import { Pencil } from 'lucide-react'
import { searchGallery } from '../../component-generator/gallery'
import { catalogEntry } from '../../studio/catalog'
import { useComponentSelection } from '../../studio/useComponentSelection'
import { cx } from '../../utils/format'

/**
 * The components chosen in Build Components, carried into the style gallery. Each chip searches the
 * gallery for that component's styles; a component the gallery has no styles for says so.
 */
export function SelectionStrip({ query, onQuery }: { query: string; onQuery: (q: string) => void }) {
  const { ids } = useComponentSelection()
  const chips = useMemo(() => ids.map((id) => {
    const e = catalogEntry(id)!
    const q = (e.galleryQuery ?? e.name).toLowerCase()
    return { id, name: e.name, q, styles: searchGallery(q, 'all').length }
  }), [ids])
  if (!chips.length) return null
  const withStyles = chips.filter((c) => c.styles > 0).length
  const current = query.trim().toLowerCase()
  return (
    <section aria-labelledby="gallery-selection" className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-2">
      <h2 id="gallery-selection" className="mr-1 text-[12.5px] font-medium text-ink-3" title={`${withStyles} of ${chips.length} selected components have styles here`}>Your selection</h2>
      <ul className="contents">
        {chips.map((c) => {
          const on = current === c.q
          return (
            <li key={c.id}>
              {c.styles > 0 ? (
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onQuery(on ? '' : c.q)}
                  title={`Show ${c.styles} ${c.styles === 1 ? 'style' : 'styles'} for ${c.name}`}
                  className={cx('flex h-7 items-center gap-1.5 rounded-[7px] border px-2.5 text-[12.5px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-500', on ? 'border-ink bg-ink text-on-ink' : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink')}
                >
                  {c.name}<span className={cx('tabular text-[11.5px]', on ? 'text-on-ink/70' : 'text-ink-3')}>{c.styles}</span>
                </button>
              ) : (
                <span title="No styles here yet; the library default is used" className="flex h-7 items-center rounded-[7px] border border-dashed border-line px-2.5 text-[12.5px] text-ink-3">
                  {c.name}<span className="sr-only">, no styles yet</span>
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <a href="#/components" className="ml-1 inline-flex h-7 items-center gap-1 rounded-control px-1.5 text-[12.5px] font-medium text-ink-2 outline-none hover:bg-slate-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500">
        <Pencil size={12} aria-hidden />Edit
      </a>
    </section>
  )
}
