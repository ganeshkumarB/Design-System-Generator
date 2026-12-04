import { useMemo, useState } from 'react'
import type { DesignSystem, ImportedStatus } from '../../../types/designSystem'
import { Button, SearchInput, SegmentedControl } from '../../../components/common'
import { useQueryParam } from '../../../hooks/useQueryParam'
import { ImportedPreview, StatusBadge, importedHref } from './importedUi'

type Filter = 'all' | ImportedStatus
const FILTERS = ['all', 'review', 'replaced', 'ready'] as const

/**
 * Every imported component as a card: preview, name, source file, variants and status.
 * The filter lives in the URL so a link to "Needs review" stays one. Large codebases import
 * hundreds of components, so cards are drawn a page at a time: on the Overview one page with a
 * link to the full list, on Components with "Show more".
 */
export function ImportedGrid({ ds, route, headingId }: { ds: DesignSystem; route: 'overview' | 'components'; headingId?: string }) {
  const pageSize = route === 'overview' ? 12 : 48
  const [query, setQuery] = useState('')
  const [pages, setPages] = useState({ key: '', n: 1 })
  const [filter, setFilter] = useQueryParam<Filter>(route, 'status', 'all', FILTERS)
  const all = useMemo(() => ds.components ?? [], [ds.components])
  const counts = useMemo(() => ({ all: all.length, review: all.filter((c) => c.status === 'review').length, replaced: all.filter((c) => c.status === 'replaced').length, ready: all.filter((c) => c.status === 'ready').length }), [all])
  const q = query.trim().toLowerCase()
  const matching = all.filter((c) => (filter === 'all' || c.status === filter) && (!q || c.name.toLowerCase().includes(q) || c.sourceFile.toLowerCase().includes(q)))
  // Back to the first page whenever the filter or search changes
  const pageKey = `${filter}|${q}`
  const limit = (pages.key === pageKey ? pages.n : 1) * pageSize
  const shown = matching.slice(0, limit)
  const fullList = `#/components?view=imported${filter === 'all' ? '' : `&status=${filter}`}`

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
      <SegmentedControl
        ariaLabel="Show components"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: <>All <span className="tabular text-ink-3">{counts.all}</span></> },
          { value: 'review', label: <>Needs review <span className="tabular text-ink-3">{counts.review}</span></> },
          { value: 'replaced', label: <>Replaced <span className="tabular text-ink-3">{counts.replaced}</span></> },
          { value: 'ready', label: <>Ready <span className="tabular text-ink-3">{counts.ready}</span></> },
        ]}
        className="self-start"
      />
      {all.length > pageSize && (
        <SearchInput value={query} onChange={setQuery} placeholder="Search by name or file" ariaLabel="Search imported components" className="w-full max-w-[320px]" />
      )}
      </div>
      {shown.length === 0 ? (
        <p className="rounded-control border border-dashed border-line px-4 py-8 text-center text-[13px] text-ink-3">
          {q ? `No component matches “${query.trim()}”.` : filter === 'review' ? 'Nothing left to review.' : filter === 'replaced' ? 'No component has been replaced yet.' : 'No components in this group.'}
        </p>
      ) : (
        <ul aria-labelledby={headingId} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map((c) => {
            const variants = c.variants.reduce((n, v) => n + v.values.length, 0)
            return (
              <li key={c.id}>
                <a href={importedHref(c.id)} className="group flex h-full flex-col gap-3 rounded-card border border-line bg-surface p-3 shadow-card outline-none transition-colors hover:border-line-strong focus-visible:ring-2 focus-visible:ring-accent-500">
                  <ImportedPreview c={c} ds={ds} fit />
                  <span className="flex min-w-0 items-start justify-between gap-2 px-1">
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-semibold text-ink group-hover:underline">{c.name}</span>
                      <span className="block truncate font-mono text-[11.5px] text-ink-3" title={c.sourceFile}>{c.sourceFile}</span>
                      <span className="block text-[12px] text-ink-3">{variants ? `${variants} ${variants === 1 ? 'variant' : 'variants'}` : 'No variants'}</span>
                    </span>
                    <StatusBadge status={c.status} />
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      )}
      {matching.length > shown.length && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[12.5px] text-ink-3 tabular" role="status">Showing {shown.length} of {matching.length}</span>
          {route === 'overview'
            ? <a href={fullList} className="text-[12.5px] font-medium text-accent-700 hover:underline">View all {matching.length} in Components</a>
            : <Button size="sm" onClick={() => setPages({ key: pageKey, n: (pages.key === pageKey ? pages.n : 1) + 1 })}>Show {Math.min(pageSize, matching.length - shown.length)} more</Button>}
        </div>
      )}
    </div>
  )
}
