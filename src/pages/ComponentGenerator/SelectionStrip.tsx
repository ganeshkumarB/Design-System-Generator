import { useMemo } from 'react'
import { ArrowLeft } from 'lucide-react'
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
    <section aria-labelledby="gallery-selection" className="mb-6 rounded-card border border-line bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="gallery-selection" className="text-[13.5px] font-semibold text-ink">
          Styles for your selection <span className="font-normal text-ink-3">· {withStyles} of {chips.length} have styles here</span>
        </h2>
        <a href="#/components" className="inline-flex items-center gap-1 rounded-control text-[12.5px] font-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent-500">
          <ArrowLeft size={13} aria-hidden />Edit selection
        </a>
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {chips.map((c) => {
          const on = current === c.q
          return (
            <li key={c.id}>
              {c.styles > 0 ? (
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onQuery(on ? '' : c.q)}
                  className={cx('flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-500', on ? 'border-accent-500 bg-accent-50 font-semibold text-accent-800' : 'border-line bg-surface text-ink hover:border-line-strong')}
                >
                  {c.name}<span className="tabular text-[11.5px] text-ink-3">{c.styles}</span>
                </button>
              ) : (
                <span title="No styles in the gallery yet; the library default is used" className="flex h-8 items-center gap-1.5 rounded-full border border-dashed border-line px-3 text-[12.5px] text-ink-3">
                  {c.name}<span className="sr-only">, no styles yet</span>
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
