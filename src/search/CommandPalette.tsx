import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { AppWindow, Blocks, BookOpen, Braces, CornerDownLeft, Folder, LayoutTemplate, Search, Settings, type LucideIcon } from 'lucide-react'
import { useDesignSystem } from '../store/designSystemStore'
import { useComponentLibrary } from '../component-generator/store/componentLibraryStore'
import { SYSTEM_TEMPLATES } from '../templates/systemTemplates'
import { useUserTemplates } from '../templates/userTemplates'
import { cx } from '../utils/format'
import { buildSearchIndex, search, type SearchGroup, type SearchItem, type SearchKind } from './searchIndex'

export interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  /** Follow a hash such as `#/tokens?t=color.primary.500` */
  onGo: (href: string) => void
  onOpenProject: (id: string) => void
}

const KIND_ICON: Record<SearchKind, LucideIcon> = {
  project: Folder,
  page: AppWindow,
  token: Braces,
  component: Blocks,
  template: LayoutTemplate,
  doc: BookOpen,
  setting: Settings,
}

const SEARCHABLE = 'projects, pages, tokens, components, templates and documentation'

/**
 * Global search. Same native <dialog> approach as common/Dialog (modal, Escape and
 * backdrop dismissal from the platform) with a top-anchored layout, and the WAI-ARIA
 * combobox pattern: focus stays in the input while the active option is announced.
 */
export function CommandPalette({ open, onClose, onGo, onOpenProject }: CommandPaletteProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) {
      returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      el.showModal()
      inputRef.current?.focus()
    }
    if (!open && el.open) {
      el.close()
      const target = returnTo.current
      returnTo.current = null
      if (target?.isConnected) target.focus()
    }
  }, [open])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onCancel = (e: Event) => { e.preventDefault(); onClose() }
    el.addEventListener('cancel', onCancel)
    return () => el.removeEventListener('cancel', onCancel)
  }, [onClose])

  return (
    <dialog
      ref={ref}
      aria-label="Search"
      onClick={(e) => { if (e.target === ref.current) onClose() }}
      className={cx(
        'mx-auto mb-0 mt-[12vh] w-[640px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[20px] border border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-navy-950/40 backdrop:backdrop-blur-[2px]',
        'open:motion-safe:animate-[scale-in_160ms_ease-out] backdrop:motion-safe:animate-[fade-in_160ms_ease-out]',
      )}
    >
      {/* Mounted only while open: the index is built on demand and query and selection start fresh each time */}
      {open && <PaletteBody inputRef={inputRef} onClose={onClose} onGo={onGo} onOpenProject={onOpenProject} />}
    </dialog>
  )
}

function PaletteBody({ inputRef, onClose, onGo, onOpenProject }: Omit<CommandPaletteProps, 'open'> & { inputRef: RefObject<HTMLInputElement | null> }) {
  const { systems, active, activeTheme } = useDesignSystem()
  const { components } = useComponentLibrary()
  const userTemplates = useUserTemplates()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const baseId = useId()
  const listRef = useRef<HTMLDivElement>(null)

  const index = useMemo(
    () => buildSearchIndex({ systems, active, activeTheme, customComponents: components, templates: [...SYSTEM_TEMPLATES, ...userTemplates] }),
    [systems, active, activeTheme, components, userTemplates],
  )
  const groups = useMemo(() => search(index, query), [index, query])
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups])
  const total = groups.reduce((n, g) => n + g.total, 0)
  // Clamped so a result set that shrinks under the selection (data changed while open) stays valid
  const current = Math.min(activeIndex, flat.length - 1)

  const inputId = `${baseId}-input`
  const listId = `${baseId}-list`
  const optionId = (i: number) => `${baseId}-opt-${i}`
  const trimmed = query.trim()

  const activate = (item: SearchItem) => {
    if (item.kind === 'project' && item.projectId) onOpenProject(item.projectId)
    else if (item.href) onGo(item.href)
    onClose()
  }

  const move = (next: number) => {
    setActiveIndex(next)
    // Scrolling here, not in an effect, so hovering a half-visible row never shifts the list under the pointer
    if (next === 0) listRef.current?.scrollTo({ top: 0 })
    else document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Leave IME confirmation and modified keys (Shift+Home selects text) to the input
    if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const n = flat.length
    if (n === 0) return
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); move((current + 1) % n); break
      case 'ArrowUp': e.preventDefault(); move((current - 1 + n) % n); break
      case 'Home': e.preventDefault(); move(0); break
      case 'End': e.preventDefault(); move(n - 1); break
      case 'Enter': e.preventDefault(); activate(flat[current]); break
    }
  }

  const status = flat.length === 0
    ? 'No results'
    : trimmed === ''
      ? `${flat.length} projects and pages`
      : total > flat.length
        ? `Showing ${flat.length} of ${total} results`
        : `${flat.length} result${flat.length === 1 ? '' : 's'}`

  // Index of each group's first row in the flat list the arrow keys walk
  const sections = groups.map((g, i) => ({ group: g, start: groups.slice(0, i).reduce((n, x) => n + x.items.length, 0) }))

  return (
    // Clicks on rows, labels or the footer must not take focus from the input, or typing and arrow keys stop working
    <div className="flex max-h-[calc(88vh-1rem)] flex-col" onMouseDown={(e) => { if (e.target !== inputRef.current) e.preventDefault() }}>
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 focus-within:shadow-[inset_0_-2px_0_0_var(--color-accent-600)]">
        <Search size={16} aria-hidden className="shrink-0 text-ink-3" />
        <label htmlFor={inputId} className="sr-only">Search {SEARCHABLE}</label>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={flat.length > 0}
          aria-controls={listId}
          aria-activedescendant={current >= 0 ? optionId(current) : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); listRef.current?.scrollTo({ top: 0 }) }}
          onKeyDown={onKeyDown}
          placeholder="Search projects, pages, tokens, components…"
          // The row's accent underline is the focus indicator; the default ring would box a borderless field
          className="h-12 min-w-0 flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-3 focus:outline-hidden"
        />
      </div>

      <div
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label="Search results"
        tabIndex={-1}
        hidden={flat.length === 0}
        className="scrollbar-thin max-h-[420px] min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 pb-1.5"
      >
        {sections.map(({ group, start }) => (
          <ResultGroup key={group.kind} group={group} start={start} baseId={baseId} current={current} onHover={setActiveIndex} onActivate={activate} />
        ))}
      </div>

      {flat.length === 0 && (
        <div className="px-6 py-10 text-center">
          <p className="break-words text-[13.5px] font-medium text-ink">No results for “{trimmed}”</p>
          <p className="mx-auto mt-1 max-w-[46ch] text-[12.5px] leading-[1.5] text-ink-2">You can search {SEARCHABLE}. Check the spelling or try a shorter term.</p>
        </div>
      )}

      <div className="flex shrink-0 items-center gap-4 border-t border-line bg-slate-50 px-4 py-2 text-[11.5px] text-ink-3">
        <p className="hidden items-center gap-3 sm:flex">
          <span className="inline-flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> to move</span>
          <span className="inline-flex items-center gap-1"><Kbd>Enter</Kbd> to open</span>
          <span className="inline-flex items-center gap-1"><Kbd>Esc</Kbd> to close</span>
        </p>
        <p role="status" aria-live="polite" className="tabular ml-auto">{status}</p>
      </div>
    </div>
  )
}

function ResultGroup({ group, start, baseId, current, onHover, onActivate }: {
  group: SearchGroup
  /** Position of the group's first option in the flat list the arrow keys walk */
  start: number
  baseId: string
  current: number
  onHover: (index: number) => void
  onActivate: (item: SearchItem) => void
}) {
  const labelId = `${baseId}-group-${group.kind}`
  return (
    <div role="group" aria-labelledby={labelId}>
      <div id={labelId} role="presentation" className="flex items-baseline justify-between gap-3 px-2.5 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">
        <span>{group.label}</span>
        {group.total > group.items.length && <span className="tabular font-medium normal-case tracking-normal">{group.items.length} of {group.total}</span>}
      </div>
      {group.items.map((item, i) => (
        <ResultRow key={item.id} item={item} id={`${baseId}-opt-${start + i}`} index={start + i} active={start + i === current} onHover={onHover} onActivate={onActivate} />
      ))}
    </div>
  )
}

function ResultRow({ item, id, index, active, onHover, onActivate }: {
  item: SearchItem
  id: string
  index: number
  active: boolean
  onHover: (index: number) => void
  onActivate: (item: SearchItem) => void
}) {
  const Icon = KIND_ICON[item.kind]
  return (
    <div
      id={id}
      role="option"
      aria-selected={active}
      // mousemove, not mouseenter: rows sliding under a resting pointer during keyboard scrolling must not steal the selection
      onMouseMove={() => onHover(index)}
      onClick={() => onActivate(item)}
      className={cx('flex cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 py-1.5', active && 'bg-slate-100')}
    >
      <span aria-hidden className="flex h-4 w-4 shrink-0 items-center justify-center text-ink-3">
        {item.swatch ? <span className="h-3 w-3 rounded-[3px] border border-navy-950/15" style={{ background: item.swatch }} /> : <Icon size={15} />}
      </span>
      <span className={cx('max-w-[65%] shrink-0 truncate text-ink', item.kind === 'token' ? 'font-mono text-[12.5px]' : 'text-[13px] font-medium')}>{item.title}</span>
      {/* slate-500 on the slate-100 highlight falls just short of 4.5:1, so the active row steps the subtitle up */}
      {item.subtitle && <span className={cx('min-w-0 flex-1 truncate text-[12px]', active ? 'text-ink-2' : 'text-ink-3')}>{item.subtitle}</span>}
      {/* A second, non-colour cue for the active row; the grey fill alone is faint */}
      {active && <CornerDownLeft size={13} aria-hidden className="ml-auto shrink-0 text-ink-2" />}
    </div>
  )
}

function Kbd({ children }: { children: string }) {
  return <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] border border-line-strong bg-surface px-1 font-mono text-[10.5px] text-ink-2">{children}</kbd>
}
