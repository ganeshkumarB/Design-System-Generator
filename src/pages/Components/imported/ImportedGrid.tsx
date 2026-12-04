import { useMemo } from 'react'
import type { DesignSystem, ImportedStatus } from '../../../types/designSystem'
import { SegmentedControl } from '../../../components/common'
import { useQueryParam } from '../../../hooks/useQueryParam'
import { ImportedPreview, StatusBadge, importedHref } from './importedUi'

type Filter = 'all' | ImportedStatus
const FILTERS = ['all', 'review', 'replaced', 'ready'] as const

/**
 * Every imported component as a card: preview, name, source file, variants and status.
 * The filter lives in the URL so a link to "Needs review" stays one.
 */
export function ImportedGrid({ ds, route, headingId }: { ds: DesignSystem; route: 'overview' | 'components'; headingId?: string }) {
  const [filter, setFilter] = useQueryParam<Filter>(route, 'status', 'all', FILTERS)
  const all = useMemo(() => ds.components ?? [], [ds.components])
  const counts = useMemo(() => ({ all: all.length, review: all.filter((c) => c.status === 'review').length, replaced: all.filter((c) => c.status === 'replaced').length, ready: all.filter((c) => c.status === 'ready').length }), [all])
  const shown = filter === 'all' ? all : all.filter((c) => c.status === filter)

  return (
    <div className="flex flex-col gap-4">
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
      {shown.length === 0 ? (
        <p className="rounded-control border border-dashed border-line px-4 py-8 text-center text-[13px] text-ink-3">
          {filter === 'review' ? 'Nothing left to review.' : filter === 'replaced' ? 'No component has been replaced yet.' : 'No components in this group.'}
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
    </div>
  )
}
