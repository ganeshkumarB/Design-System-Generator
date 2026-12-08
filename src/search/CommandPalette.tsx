import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { AppWindow, Blocks, BookOpen, Boxes, Braces, Clock, CornerDownLeft, FileCode2, Folder, LayoutTemplate, Layers, Package, Search, Settings, Shapes, Star, type LucideIcon } from 'lucide-react'
import { useDesignSystem } from '../store/designSystemStore'
import { useComponentLibrary } from '../component-generator/store/componentLibraryStore'
import { ComponentRenderer } from '../component-generator/render/ComponentRenderer'
import { TEMPLATES, templateById } from '../component-generator/templates'
import { GALLERY, GALLERY_CATEGORIES, galleryItemById, galleryPreview } from '../component-generator/gallery'
import type { ComponentDefinition } from '../component-generator/types/component.types'
import { useActiveScan } from '../codebase/store'
import { SYSTEM_TEMPLATES } from '../templates/systemTemplates'
import { useUserTemplates } from '../templates/userTemplates'
import { cx } from '../utils/format'
import { KIND_LABEL, KIND_ORDER, buildSearchIndex, search, type SearchItem, type SearchKind, type StyleSource } from './searchIndex'
import { loadFavorites, loadRecent, resolvePins, saveFavorites, saveRecent, toggledFavorite, withRecent, type Pin } from './pins'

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
  variant: Layers,
  style: Shapes,
  template: LayoutTemplate,
  codebase: Package,
  module: Boxes,
  file: FileCode2,
  doc: BookOpen,
  setting: Settings,
}

const SEARCHABLE = 'projects, pages, tokens, components, variants, component styles, codebase components, product modules, source files and documentation'

const CODEBASE_KINDS: readonly SearchKind[] = ['codebase', 'module', 'file']
const GALLERY_NAME = new Map<string, string>(GALLERY_CATEGORIES.map((c) => [c.id, c.name]))
const GALLERY_SOURCES: StyleSource[] = GALLERY.map((g) => ({ id: g.id, name: g.name, category: GALLERY_NAME.get(g.category) ?? g.category, group: g.group, description: g.description }))
const TEMPLATE_SOURCES: StyleSource[] = TEMPLATES.map((t) => ({ id: t.id, name: t.name, category: t.category.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()), description: t.description }))

/** One block of rows in the list: a kind, or the recents and favourites shown before anything is typed */
interface Section { key: string; label: string; icon?: LucideIcon; items: SearchItem[]; total: number }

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
        'mx-auto mb-0 mt-[10vh] w-[900px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[20px] border border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-navy-950/40 backdrop:backdrop-blur-[2px]',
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
  const { scan, loading: scanLoading } = useActiveScan()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<SearchKind | 'all'>('all')
  const [style, setStyle] = useState('all')
  const [activeIndex, setActiveIndex] = useState(0)
  const [recent] = useState<Pin[]>(loadRecent)
  const [favorites, setFavorites] = useState<Pin[]>(loadFavorites)
  const [notice, setNotice] = useState('')
  const baseId = useId()
  const listRef = useRef<HTMLDivElement>(null)

  const index = useMemo(
    () => buildSearchIndex({ systems, active, activeTheme, customComponents: components, templates: [...SYSTEM_TEMPLATES, ...userTemplates], componentTemplates: TEMPLATE_SOURCES, gallery: GALLERY_SOURCES, scan }),
    [systems, active, activeTheme, components, userTemplates, scan],
  )
  const byId = useMemo(() => new Map(index.map((i) => [i.id, i])), [index])
  const kinds = useMemo(() => KIND_ORDER.filter((k) => index.some((i) => i.kind === k)), [index])
  const styles = useMemo(() => [...new Set(index.filter((i) => i.kind === 'style' && i.style).map((i) => i.style as string))], [index])
  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites])
  const trimmed = query.trim()

  const sections = useMemo<Section[]>(() => {
    const groups: Section[] = search(index, query, { kinds: kind === 'all' ? undefined : [kind], style: kind === 'style' && style !== 'all' ? style : undefined }).map((g) => ({ key: g.kind, label: g.label, items: g.items, total: g.total }))
    if (trimmed !== '' || kind !== 'all') return groups
    // Nothing typed and no filter: what the person used last and what they starred come first
    const pending = (p: Pin) => scanLoading && (CODEBASE_KINDS.includes(p.kind) || p.id.startsWith('variant:codebase:'))
    const pinned: Section[] = []
    const recents = resolvePins(recent, byId, pending)
    const favs = resolvePins(favorites, byId, pending)
    if (recents.length) pinned.push({ key: 'recent', label: 'Recently used', icon: Clock, items: recents, total: recents.length })
    if (favs.length) pinned.push({ key: 'favorites', label: 'Favourites', icon: Star, items: favs, total: favs.length })
    return [...pinned, ...groups]
  }, [index, query, trimmed, kind, style, recent, favorites, byId, scanLoading])

  const flat = useMemo(() => sections.flatMap((g) => g.items), [sections])
  const total = sections.reduce((n, g) => n + g.total, 0)
  // Clamped so a result set that shrinks under the selection (data changed while open) stays valid
  const current = Math.min(activeIndex, flat.length - 1)
  const currentItem = current >= 0 ? flat[current] : undefined

  const inputId = `${baseId}-input`
  const listId = `${baseId}-list`
  const optionId = (i: number) => `${baseId}-opt-${i}`

  const activate = (item: SearchItem) => {
    saveRecent(withRecent(recent, item))
    if (item.kind === 'project' && item.projectId) onOpenProject(item.projectId)
    else if (item.href) onGo(item.href)
    onClose()
  }

  const toggleFavorite = (item: SearchItem) => {
    const next = toggledFavorite(favorites, item)
    setFavorites(next)
    saveFavorites(next)
    setNotice(next.length > favorites.length ? `${item.title} added to favourites` : `${item.title} removed from favourites`)
  }

  const resetList = () => { setActiveIndex(0); setNotice(''); listRef.current?.scrollTo({ top: 0 }) }
  const pickKind = (k: SearchKind | 'all') => { setKind(k); setStyle('all'); resetList(); inputRef.current?.focus() }
  const pickStyle = (v: string) => { setStyle(v); resetList(); inputRef.current?.focus() }

  const move = (next: number) => {
    setActiveIndex(next)
    setNotice('')
    // Scrolling here, not in an effect, so hovering a half-visible row never shifts the list under the pointer
    if (next === 0) listRef.current?.scrollTo({ top: 0 })
    else document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    // Alt+F stars the highlighted result. `code`, because Alt changes the character on some keyboards.
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyF') { e.preventDefault(); if (currentItem) toggleFavorite(currentItem); return }
    // Leave modified keys (Shift+Home selects text) to the input
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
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

  const filterName = kind === 'all' ? '' : KIND_LABEL[kind].toLowerCase()
  const status = notice || (flat.length === 0
    ? 'No results'
    : trimmed === '' && kind === 'all'
      ? `${flat.length} recent items, projects and pages`
      : total > flat.length
        ? `Showing ${flat.length} of ${total} results`
        : `${flat.length} result${flat.length === 1 ? '' : 's'}`)

  // Index of each section's first row in the flat list the arrow keys walk
  const starts = sections.map((_, i) => sections.slice(0, i).reduce((n, x) => n + x.items.length, 0))

  return (
    // Clicks on rows, labels or the footer must not take focus from the input, or typing and arrow keys stop working
    <div className="flex max-h-[calc(90vh-1rem)] flex-col" onMouseDown={(e) => { if (e.target !== inputRef.current) e.preventDefault() }}>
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
          onChange={(e) => { setQuery(e.target.value); resetList() }}
          onKeyDown={onKeyDown}
          placeholder="Search components, tokens, modules, files…"
          // The row's accent underline is the focus indicator; the default ring would box a borderless field
          className="h-12 min-w-0 flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-3 focus:outline-hidden"
        />
      </div>

      <div className="shrink-0 border-b border-line px-3 py-2">
        <FilterRow label="Category" value={kind} onChange={pickKind} options={[{ value: 'all', label: 'All' }, ...kinds.map((k) => ({ value: k, label: KIND_LABEL[k] }))]} />
        {kind === 'style' && styles.length > 1 && (
          <FilterRow label="Style" value={style} onChange={pickStyle} className="mt-1.5" options={[{ value: 'all', label: 'All styles' }, ...styles.map((v) => ({ value: v, label: v }))]} />
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Search results"
            tabIndex={-1}
            hidden={flat.length === 0}
            className="scrollbar-thin max-h-[440px] min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 pb-1.5"
          >
            {sections.map((section, i) => (
              <ResultGroup key={section.key} section={section} start={starts[i]} baseId={baseId} current={current} favoriteIds={favoriteIds} onHover={setActiveIndex} onActivate={activate} />
            ))}
          </div>

          {flat.length === 0 && (
            <div className="px-6 py-10 text-center">
              <p className="break-words text-[13.5px] font-medium text-ink">{trimmed ? <>No results for “{trimmed}”{filterName && <> in {filterName}</>}</> : <>Nothing in {filterName} yet</>}</p>
              <p className="mx-auto mt-1 max-w-[46ch] text-[12.5px] leading-[1.5] text-ink-2">
                {kind !== 'all' && trimmed
                  ? <>Try <button type="button" onClick={() => pickKind('all')} className="font-medium text-accent-700 underline underline-offset-2 hover:text-accent-800">all categories</button>, or a shorter term.</>
                  : <>Check the spelling or try a shorter term.{!scan && !scanLoading && ' Codebase components, modules and files appear here after you scan a codebase.'}</>}
              </p>
            </div>
          )}
        </div>
        {currentItem && <PreviewPane item={currentItem} favorite={favoriteIds.has(currentItem.id)} onToggleFavorite={() => toggleFavorite(currentItem)} onOpen={() => activate(currentItem)} />}
      </div>

      <div className="flex shrink-0 items-center gap-4 border-t border-line bg-slate-50 px-4 py-2 text-[11.5px] text-ink-3">
        <p className="hidden items-center gap-3 sm:flex">
          <span className="inline-flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> to move</span>
          <span className="inline-flex items-center gap-1"><Kbd>Enter</Kbd> to open</span>
          <span className="inline-flex items-center gap-1"><Kbd>Alt</Kbd><Kbd>F</Kbd> to favourite</span>
          <span className="inline-flex items-center gap-1"><Kbd>Esc</Kbd> to close</span>
        </p>
        <p role="status" aria-live="polite" className="tabular ml-auto truncate">{status}</p>
      </div>
    </div>
  )
}

function FilterRow<T extends string>({ label, value, onChange, options, className }: { label: string; value: T; onChange: (v: T) => void; options: Array<{ value: T; label: string }>; className?: string }) {
  return (
    <div role="group" aria-label={`${label} filter`} className={cx('scrollbar-thin flex items-center gap-1 overflow-x-auto', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-7 shrink-0 rounded-full border px-2.5 text-[12px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-1',
            o.value === value ? 'border-accent-300 bg-accent-100 text-accent-800' : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Details of the highlighted result. Components the app owns are rendered; scanned product code never is. */
function PreviewPane({ item, favorite, onToggleFavorite, onOpen }: { item: SearchItem; favorite: boolean; onToggleFavorite: () => void; onOpen: () => void }) {
  const { active, activeTheme } = useDesignSystem()
  const lib = useComponentLibrary()
  const def = useMemo<ComponentDefinition | null>(() => {
    const r = item.render
    if (!r) return null
    try {
      if (r.from === 'custom') return lib.byId[r.id] ?? null
      if (r.from === 'gallery') { const g = galleryItemById(r.id); return g ? galleryPreview(g) : null }
      return templateById(r.id)?.build() ?? null
    } catch { return null }
  }, [item, lib.byId])
  const Icon = KIND_ICON[item.kind]
  const fromCode = item.kind === 'codebase' || item.id.startsWith('variant:codebase:')
  return (
    <aside aria-label="Preview of the highlighted result" className="scrollbar-thin hidden w-[300px] shrink-0 flex-col gap-3 overflow-y-auto border-l border-line bg-surface-2 p-4 md:flex" style={{ maxHeight: 440 }}>
      <div>
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3"><Icon size={13} aria-hidden />{KIND_LABEL[item.kind]}</p>
        <p className={cx('mt-1 break-words text-ink', item.kind === 'token' || item.kind === 'file' ? 'font-mono text-[12.5px]' : 'text-[14px] font-semibold')}>{item.title}</p>
        {item.subtitle && <p className="mt-1 break-words text-[12px] leading-[1.5] text-ink-2">{item.subtitle}</p>}
      </div>
      {item.swatch && <div aria-hidden className="h-16 rounded-[12px] border border-navy-950/10" style={{ background: item.swatch }} />}
      {def && (
        <div className="flex min-h-[96px] items-center justify-center overflow-hidden rounded-[12px] border border-line bg-surface p-3">
          <div inert className="max-w-full">
            <ComponentRenderer def={def} ds={active} theme={activeTheme} ctx={{ variantId: def.defaultVariantId, sizeId: def.defaultSizeId, state: 'default', viewportWidth: 280, library: lib.byId }} />
          </div>
        </div>
      )}
      {item.facts && item.facts.length > 0 && (
        <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[12px]">
          {item.facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-3">{k}</dt><dd className="break-words text-ink">{v}</dd></div>)}
        </dl>
      )}
      {fromCode && <p className="text-[11.5px] leading-[1.5] text-ink-3">Summary from source. Product components are not rendered because the app never runs scanned code.</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={onOpen} className="inline-flex h-8 items-center rounded-[10px] bg-ink px-3 text-[12.5px] font-medium text-on-ink outline-none hover:bg-ink-hover focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2">Open</button>
        <button type="button" aria-pressed={favorite} onClick={onToggleFavorite} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-3 text-[12.5px] font-medium text-ink outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2">
          <Star size={13} aria-hidden className={favorite ? 'fill-amber-400 text-amber-500' : 'text-ink-3'} />Favourite
        </button>
      </div>
    </aside>
  )
}

function ResultGroup({ section: group, start, baseId, current, favoriteIds, onHover, onActivate }: {
  section: Section
  favoriteIds: Set<string>
  /** Position of the group's first option in the flat list the arrow keys walk */
  start: number
  baseId: string
  current: number
  onHover: (index: number) => void
  onActivate: (item: SearchItem) => void
}) {
  const labelId = `${baseId}-group-${group.key}`
  const HeadIcon = group.icon
  return (
    <div role="group" aria-labelledby={labelId}>
      <div id={labelId} role="presentation" className="flex items-baseline justify-between gap-3 px-2.5 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">
        <span className="inline-flex items-center gap-1.5">{HeadIcon && <HeadIcon size={12} aria-hidden />}{group.label}</span>
        {group.total > group.items.length && <span className="tabular font-medium normal-case tracking-normal">{group.items.length} of {group.total}</span>}
      </div>
      {group.items.map((item, i) => (
        <ResultRow key={item.id} item={item} id={`${baseId}-opt-${start + i}`} index={start + i} active={start + i === current} favorite={favoriteIds.has(item.id)} onHover={onHover} onActivate={onActivate} />
      ))}
    </div>
  )
}

function ResultRow({ item, id, index, active, favorite, onHover, onActivate }: {
  favorite: boolean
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
      <span className={cx('max-w-[65%] shrink-0 truncate text-ink', item.kind === 'token' || item.kind === 'file' ? 'font-mono text-[12.5px]' : 'text-[13px] font-medium')}>{item.title}</span>
      {/* slate-500 on the slate-100 highlight falls just short of 4.5:1, so the active row steps the subtitle up */}
      {item.subtitle && <span className={cx('min-w-0 flex-1 truncate text-[12px]', active ? 'text-ink-2' : 'text-ink-3')}>{item.subtitle}</span>}
      {favorite && <><Star size={12} aria-hidden className="shrink-0 fill-amber-400 text-amber-500" /><span className="sr-only">Favourite</span></>}
      {/* A second, non-colour cue for the active row; the grey fill alone is faint */}
      {active && <CornerDownLeft size={13} aria-hidden className="ml-auto shrink-0 text-ink-2" />}
    </div>
  )
}

function Kbd({ children }: { children: string }) {
  return <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] border border-line-strong bg-surface px-1 font-mono text-[10.5px] text-ink-2">{children}</kbd>
}
