import { useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, ChevronUp, Layers, Sparkles, X } from 'lucide-react'
import { Button } from '../../../components/common'
import { useDesignSystem } from '../../../store/designSystemStore'
import { CATALOG_CATEGORIES, catalogEntry, countOf, type CatalogCategory } from '../../../studio/catalog'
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
      <div className="flex flex-col items-center px-5 py-8 text-center">
        <span className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-ink-3"><Layers size={16} aria-hidden /></span>
        <p className="text-[13px] font-medium text-ink">Nothing selected yet</p>
        <p className="mt-1 text-[12.5px] text-ink-3">Tick the components your system needs.</p>
      </div>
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

function NextStep() {
  return (
    <div className="flex gap-2.5 rounded-[10px] bg-accent-50 p-3.5">
      <Sparkles size={16} aria-hidden className="mt-0.5 shrink-0 text-accent-600" />
      <div>
        <p className="text-[13px] font-semibold text-accent-800">Next step</p>
        <p className="mt-0.5 text-[12.5px] leading-[1.5] text-ink-2">Choose a visual style for each selected component and customize its variants.</p>
      </div>
    </div>
  )
}

/** Continue validates here, so the reason shows next to the button instead of a silent disabled state */
function useContinue(count: number, onContinue: () => void) {
  const [blocked, setBlocked] = useState(false)
  const go = () => { if (count === 0) { setBlocked(true); return } setBlocked(false); onContinue() }
  return { go, error: blocked && count === 0 ? 'Select at least one component to continue.' : '' }
}

/** The persistent panel beside the grid on wide screens */
export function SelectionSummary({ ids, onRemove, onContinue, className }: SummaryProps & { className?: string }) {
  const { active } = useDesignSystem()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const { go, error } = useContinue(ids.length, onContinue)
  return (
    <aside aria-labelledby="selection-title" className={cx('max-h-[calc(100dvh-21rem)] min-h-[300px] flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card', className)}>
      <header className="border-b border-line px-4 pb-3.5 pt-4">
        <div className="flex items-center gap-2">
          <Layers size={17} strokeWidth={1.75} aria-hidden className="text-accent-600" />
          <h2 id="selection-title" ref={headingRef} tabIndex={-1} className="text-[15px] font-semibold text-ink outline-none">Your Selection</h2>
          <span className="tabular ml-auto rounded-[7px] bg-accent-50 px-2 py-0.5 text-[13px] font-semibold text-accent-800" aria-label={countOf(ids.length, 'component')}>{ids.length}</span>
        </div>
        <p className="mt-1 truncate text-[12.5px] text-ink-3">Components chosen for {active.name}</p>
      </header>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <SummaryList ids={ids} onRemove={onRemove} focusAfterRemove={() => headingRef.current?.focus()} />
      </div>
      <div className="space-y-3 border-t border-line p-4">
        <NextStep />
        {error && <p role="alert" className="text-[12.5px] text-red-700">{error}</p>}
        <Button variant="accent" className="h-10 w-full" iconRight={<ArrowRight size={15} />} onClick={go}>Continue to Component Styles</Button>
      </div>
    </aside>
  )
}

/** The same summary for tablets and phones: a bar pinned to the bottom that opens into the list */
export function SelectionBar({ ids, onRemove, onContinue }: SummaryProps) {
  const [open, setOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const { go, error } = useContinue(ids.length, onContinue)
  const panel = useId()
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-8 border-t border-line bg-surface shadow-[0_-4px_16px_rgb(0_0_0/0.05)] sm:-mx-6 xl:hidden">
      {open && (
        <div id={panel} className="scrollbar-thin max-h-[50dvh] overflow-y-auto border-b border-line">
          <SummaryList ids={ids} onRemove={onRemove} focusAfterRemove={() => toggleRef.current?.focus()} />
          <div className="p-4"><NextStep /></div>
        </div>
      )}
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
        <button
          ref={toggleRef}
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-10 items-center gap-2 rounded-control pr-2 text-[13px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
        >
          <span className="tabular rounded-[7px] bg-accent-50 px-2 py-0.5 text-[13px] font-semibold text-accent-800">{ids.length}</span>
          Your Selection
          {open ? <ChevronDown size={15} aria-hidden className="text-ink-3" /> : <ChevronUp size={15} aria-hidden className="text-ink-3" />}
        </button>
        {error && <p role="alert" className="hidden text-[12.5px] text-red-700 md:block">{error}</p>}
        <Button variant="accent" className="ml-auto" iconRight={<ArrowRight size={15} />} onClick={go} aria-label="Continue to Component Styles">
          <span className="sm:hidden">Continue</span><span className="hidden sm:inline">Continue to Component Styles</span>
        </Button>
      </div>
      {error && <p role="alert" className="px-4 pb-3 text-[12.5px] text-red-700 md:hidden">{error}</p>}
    </div>
  )
}
