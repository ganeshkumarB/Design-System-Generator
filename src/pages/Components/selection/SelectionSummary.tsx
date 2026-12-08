import { useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, ChevronUp, X } from 'lucide-react'
import { Button } from '../../../components/common'
import { CATALOG_CATEGORIES, catalogEntry, type CatalogCategory, type StartingSet } from '../../../studio/catalog'
import { cx } from '../../../utils/format'
import { CATEGORY_ICON } from './categoryIcons'

interface SummaryProps {
  ids: string[]
  onRemove: (id: string) => void
  onContinue: () => void
}

/** Selected components by category, each row opening to its components */
function SummaryList({ ids, onRemove, focusAfterRemove }: Pick<SummaryProps, 'ids' | 'onRemove'> & { focusAfterRemove: () => void }) {
  const uid = useId()
  const groups = CATALOG_CATEGORIES.map((c) => ({ ...c, items: ids.map(catalogEntry).filter((e) => e?.category === c.id) as NonNullable<ReturnType<typeof catalogEntry>>[] })).filter((g) => g.items.length > 0)
  const [open, setOpen] = useState<Set<CatalogCategory>>(() => new Set(groups.slice(0, 1).map((g) => g.id)))
  const listRef = useRef<HTMLDivElement>(null)
  const pending = useRef<{ groupId: CatalogCategory; index: number } | null>(null)
  // Runs after the list re-renders without the removed component
  useEffect(() => {
    const p = pending.current
    if (!p) return
    pending.current = null
    const root = listRef.current
    const next = root?.querySelectorAll<HTMLButtonElement>(`[data-remove-in="${p.groupId}"]`)
    const target = (next && next.length ? next[Math.min(p.index, next.length - 1)] : null) ?? root?.querySelector<HTMLButtonElement>(`[data-cat="${p.groupId}"]`)
    if (target) target.focus(); else focusAfterRemove()
  }, [ids, focusAfterRemove])

  if (!groups.length) {
    return (
      <p className="px-4 py-6 text-center text-[12.5px] text-ink-3">Nothing selected yet.</p>
    )
  }

  // Removing moves focus to the next remove button, or the category row, so keyboard users keep their place
  const remove = (id: string, groupId: CatalogCategory, index: number) => {
    pending.current = { groupId, index }
    onRemove(id)
  }

  return (
    <div ref={listRef} className="flex flex-col">
      {groups.map((g) => {
        const Icon = CATEGORY_ICON[g.id]
        const isOpen = open.has(g.id)
        const panel = `${uid}-${g.id}`
        return (
          <div key={g.id} className="border-b border-line last:border-b-0">
            <button
              type="button"
              data-cat={g.id}
              aria-expanded={isOpen}
              aria-controls={panel}
              onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n })}
              className="flex h-11 w-full items-center gap-2.5 px-4 text-left text-[13px] font-medium text-ink outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-500"
            >
              <Icon size={15} strokeWidth={1.75} aria-hidden className="text-ink-3" />
              <span className="min-w-0 flex-1 truncate">{g.name}</span>
              <span className="tabular rounded-[6px] bg-slate-100 px-1.5 text-[11.5px] font-semibold text-ink-2">{g.items.length}</span>
              <ChevronDown size={14} aria-hidden className={cx('text-ink-3 motion-safe:transition-transform', isOpen && 'rotate-180')} />
            </button>
            <ul id={panel} hidden={!isOpen} className="pb-2">
              {g.items.map((e, i) => (
                <li key={e.id} className="flex h-8 items-center gap-2 pl-10 pr-2.5 text-[13px] text-ink-2">
                  <span className="min-w-0 flex-1 truncate">{e.name}</span>
                  <button
                    type="button"
                    data-remove-in={g.id}
                    onClick={() => remove(e.id, g.id, i)}
                    aria-label={`Remove ${e.name}`}
                    title={`Remove ${e.name}`}
                    className="flex h-6 w-6 items-center justify-center rounded-[6px] text-ink-3 outline-none hover:bg-slate-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500"
                  >
                    <X size={13} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

/** Continue validates here, so the reason shows next to the button instead of a silent disabled state */
function useContinue(count: number, onContinue: () => void) {
  const [blocked, setBlocked] = useState(false)
  const go = () => { if (count === 0) { setBlocked(true); return } setBlocked(false); onContinue() }
  return { go, error: blocked && count === 0 ? 'Select at least one component first.' : '' }
}

/** Selected names, shortened to what fits a glance */
function namesOf(ids: string[], max = 3) {
  const names = ids.map((id) => catalogEntry(id)?.name).filter(Boolean) as string[]
  return names.length > max ? `${names.slice(0, max).join(', ')} +${names.length - max}` : names.join(', ')
}

/** "+1 Tree View" for one change, "+3" for several */
function change(sign: '+' | '−', ids: string[]) {
  return ids.length === 1 ? `${sign}1 ${catalogEntry(ids[0])?.name ?? ''}` : `${sign}${ids.length}`
}

/** The starting set and what changed since, or the names when there is no set to compare with */
function Summary({ ids, base, diff, error }: { ids: string[]; base?: StartingSet; diff: { added: string[]; removed: string[] }; error: string }) {
  // The error is also announced by the alert beside the bar, so it is hidden here from screen readers
  if (error) return <span aria-hidden className="text-red-700">{error}</span>
  if (ids.length === 0) return <>Start from a set, or pick the components your system needs.</>
  if (!base || base.id === 'empty') return <>{namesOf(ids)}</>
  return (
    <>
      {diff.added.length > 0 && <span className="mr-1.5 rounded-[5px] bg-emerald-50 px-1.5 py-px font-semibold text-emerald-800">{change('+', diff.added)}</span>}
      {diff.removed.length > 0 && <span className="mr-1.5 rounded-[5px] bg-red-50 px-1.5 py-px font-semibold text-red-800">{change('−', diff.removed)}</span>}
      <span>{diff.added.length + diff.removed.length ? `since ${base.name}` : base.name}</span>
    </>
  )
}

/**
 * The selection, pinned to the bottom of the page at every width: a count that opens the list,
 * the first few names, and the step's one call to action.
 */
export function SelectionBar({ ids, base, diff, onRemove, onClear, onContinue }: SummaryProps & { base?: StartingSet; diff: { added: string[]; removed: string[] }; onClear: () => void }) {
  const [open, setOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const { go, error } = useContinue(ids.length, onContinue)
  const panel = useId()
  const empty = ids.length === 0
  return (
    <div className="pointer-events-none sticky bottom-4 z-20 mt-12 flex justify-center">
      <div className="pointer-events-auto w-full max-w-[680px] overflow-hidden rounded-[14px] border border-line bg-surface shadow-pop">
        {open && !empty && (
          <div id={panel} className="scrollbar-thin max-h-[45dvh] overflow-y-auto border-b border-line">
            <SummaryList ids={ids} onRemove={onRemove} focusAfterRemove={() => toggleRef.current?.focus()} />
          </div>
        )}
        <div className="flex items-center gap-2 py-2 pl-2 pr-2">
          <button
            ref={toggleRef}
            type="button"
            aria-expanded={empty ? undefined : open}
            aria-controls={empty ? undefined : panel}
            disabled={empty}
            onClick={() => setOpen((v) => !v)}
            className="flex h-9 min-w-0 items-center gap-2 rounded-control pl-1.5 pr-2 text-[13px] text-ink outline-none enabled:hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            <span className={cx('tabular flex h-6 min-w-6 items-center justify-center rounded-[7px] px-1.5 text-[12.5px] font-semibold', empty ? 'bg-slate-100 text-ink-3' : 'bg-accent-600 text-white')}>{ids.length}</span>
            <span className="shrink-0 font-medium">selected</span>
            {!empty && (open ? <ChevronDown size={15} aria-hidden className="shrink-0 text-ink-3" /> : <ChevronUp size={15} aria-hidden className="shrink-0 text-ink-3" />)}
          </button>
          <p className="hidden min-w-0 flex-1 truncate text-[12.5px] text-ink-3 sm:block">
            <Summary ids={ids} base={base} diff={diff} error={error} />
          </p>
          {error && <p role="alert" className="sr-only">{error}</p>}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {!empty && <Button size="sm" variant="ghost" onClick={() => { onClear(); setOpen(false); toggleRef.current?.focus() }}>Clear</Button>}
            <Button variant="accent" size="sm" iconRight={<ArrowRight size={14} />} onClick={go} aria-label="Continue to component styles">
              <span className="sm:hidden">Continue</span><span className="hidden sm:inline">Continue to styles</span>
            </Button>
          </div>
        </div>
        {error && <p aria-hidden className="px-4 pb-2.5 text-[12.5px] text-red-700 sm:hidden">{error}</p>}
      </div>
    </div>
  )
}
