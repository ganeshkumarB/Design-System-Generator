import { memo, useCallback, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowRight, Check, Moon, SearchX, Sun } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { Button, DsPreview, EmptyState, PageHeader, SearchInput, SegmentedControl, Tabs } from '../../components/common'
import type { RenderContext } from '../../component-generator/types/component.types'
import { GALLERY, GALLERY_CATEGORIES, galleryPreview, isGalleryCategory, searchGallery, type GalleryCategory, type GalleryItem } from '../../component-generator/gallery'
import { ComponentRenderer } from '../../component-generator/render/ComponentRenderer'
import { slugify } from '../../utils/id'
import { cx } from '../../utils/format'
import { SelectionStrip } from './SelectionStrip'

type Scope = GalleryCategory | 'all'
const NO_LIBRARY = {}
const TOTALS = Object.fromEntries(GALLERY_CATEGORIES.map((c) => [c.id, GALLERY.filter((g) => g.category === c.id).length])) as Record<GalleryCategory, number>

/**
 * Discovery gallery: browse rendered style options, pick one and open it in the builder.
 * Every preview is the real component drawn by the renderer with the active design system;
 * only the styles in view (one category, or the search results) are mounted.
 */
export default function ComponentGalleryPage({ onGo }: { onNavigate: (id: RouteId) => void; onGo: (href: string) => void }) {
  const { active, activeTheme } = useDesignSystem()
  const [category, setCategory] = useState<GalleryCategory>(() => { const c = readQueryParamOnce('cat'); return isGalleryCategory(c) ? c : 'buttons' })
  const [query, setQuery] = useState('')
  // While searching, results span every category unless the user narrows them with a tab
  const [searchScope, setSearchScope] = useState<Scope>('all')
  const [themeId, setThemeId] = useState(activeTheme.id)
  const theme = active.themes.find((t) => t.id === themeId) ?? activeTheme

  const searching = query.trim() !== ''
  const scope: Scope = searching ? searchScope : category
  const matches = useMemo(() => searchGallery(query, 'all'), [query])
  const items = useMemo(() => (scope === 'all' ? matches : matches.filter((g) => g.category === scope)), [matches, scope])
  const countIn = (c: GalleryCategory) => (searching ? matches.filter((g) => g.category === c).length : TOTALS[c])
  const sections = useMemo(() => groupItems(items, scope), [items, scope])

  const onQuery = (v: string) => { setQuery(v); if (v.trim() === '') setSearchScope('all') }
  const onTab = (v: Scope) => { if (v !== 'all') setCategory(v); if (searching) setSearchScope(v) }
  const select = useCallback((item: GalleryItem, variantName: string) => onGo(`#/cg-builder?gallery=${item.id}&variant=${slugify(variantName)}`), [onGo])

  const tabs = [
    ...(searching ? [{ id: 'all' as Scope, label: 'All results', count: matches.length }] : []),
    ...GALLERY_CATEGORIES.map((c) => ({ id: c.id as Scope, label: c.name, count: countIn(c.id) })),
  ]

  return (
    <>
      <PageHeader
        title="Component gallery"
        description={`Pick a style to start from. Previews use ${active.name}’s tokens.`}
        actions={active.themes.length > 1
          ? <SegmentedControl ariaLabel="Preview theme" value={theme.id} onChange={setThemeId} options={active.themes.map((t) => ({ value: t.id, label: <>{t.mode === 'dark' ? <Moon size={12} aria-hidden /> : <Sun size={12} aria-hidden />}{t.name}</> }))} />
          : <p className="text-[12.5px] text-ink-3">This system has one theme: {theme.name}.</p>}
      />

      <SelectionStrip query={query} onQuery={onQuery} />

      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <Tabs ariaLabel="Style categories" value={scope} onChange={onTab} items={tabs} className="min-w-0" />
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <SearchInput value={query} onChange={onQuery} placeholder="Search styles" ariaLabel="Search styles by name, description or category" className="w-full sm:w-[260px]" />
          <p role="status" aria-live="polite" className="text-[12.5px] tabular text-ink-3">{items.length} {items.length === 1 ? 'style' : 'styles'}</p>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<SearchX size={18} aria-hidden />}
          title={scope !== 'all' && matches.length > 0 ? `No ${GALLERY_CATEGORIES.find((c) => c.id === scope)?.name.toLowerCase()} match "${query.trim()}"` : `No styles match "${query.trim()}"`}
          description={scope !== 'all' && matches.length > 0 ? `${matches.length} ${matches.length === 1 ? 'style matches' : 'styles match'} in other categories.` : 'Try a broader word such as button, glass, tabs or badge.'}
          action={scope !== 'all' && matches.length > 0 ? <Button variant="primary" size="sm" onClick={() => setSearchScope('all')}>Show all results</Button> : <Button size="sm" onClick={() => onQuery('')}>Clear search</Button>}
        />
      ) : (
        sections.map((section) => (
          <section key={section.title} className="mb-8" aria-labelledby={`gallery-${slugify(section.title)}`}>
            <h2 id={`gallery-${slugify(section.title)}`} className={section.heading ? 'mb-3 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3' : 'sr-only'}>{section.title}{section.heading && <span className="font-normal tabular text-ink-4"> {section.items.length}</span>}</h2>
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {section.items.map((item) => <li key={item.id} className="min-w-0"><GalleryCard item={item} ds={active} theme={theme} onSelect={select} /></li>)}
            </ul>
          </section>
        ))
      )}
    </>
  )
}

/** "Other" is split by group, cross-category results by category; a single category needs no heading */
function groupItems(items: GalleryItem[], scope: Scope): Array<{ title: string; heading: boolean; items: GalleryItem[] }> {
  const by = (key: (g: GalleryItem) => string) => {
    const out: Array<{ title: string; heading: boolean; items: GalleryItem[] }> = []
    for (const g of items) { const k = key(g); const found = out.find((s) => s.title === k); if (found) found.items.push(g); else out.push({ title: k, heading: true, items: [g] }) }
    return out
  }
  if (scope === 'all') return by((g) => GALLERY_CATEGORIES.find((c) => c.id === g.category)?.name ?? g.category)
  if (scope === 'other') return by((g) => g.group ?? 'Other')
  return [{ title: GALLERY_CATEGORIES.find((c) => c.id === scope)?.name ?? 'Styles', heading: false, items }]
}

interface CardProps { item: GalleryItem; ds: DesignSystem; theme: Theme; onSelect: (item: GalleryItem, variantName: string) => void }

/**
 * One style: live preview, name, description, variant picker and the action. Variant state is local, so
 * pointing at a chip re-renders this card only. The variant picker is a radio group with one tab stop.
 */
const GalleryCard = memo(function GalleryCard({ item, ds, theme, onSelect }: CardProps) {
  const def = useMemo(() => galleryPreview(item), [item])
  const [selectedId, setSelectedId] = useState(def.defaultVariantId)
  const [peekId, setPeekId] = useState<string | null>(null)
  const titleId = useId()
  const chips = useRef<HTMLDivElement>(null)
  const shownId = peekId ?? selectedId
  const shown = def.variants.find((v) => v.id === shownId) ?? def.variants[0]
  const selected = def.variants.find((v) => v.id === selectedId) ?? def.variants[0]
  const state = item.previewState ?? 'default'
  const ctx = useMemo<RenderContext>(() => ({ variantId: shown.id, sizeId: def.defaultSizeId, state, viewportWidth: 600, library: NO_LIBRARY }), [shown.id, def.defaultSizeId, state])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = def.variants.findIndex((v) => v.id === selectedId)
    const n = def.variants.length
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (next < 0) return
    e.preventDefault()
    setSelectedId(def.variants[next].id)
    setPeekId(null)
    chips.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }

  return (
    <article aria-labelledby={titleId} className="flex h-full min-w-0 flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <DsPreview ds={ds} theme={theme} className={cx('relative flex min-h-[176px] items-center justify-center overflow-hidden px-5 pb-6 pt-9', item.backdrop === 'mesh' && 'cg-backdrop-mesh')}>
        <p className="absolute left-2.5 top-2 inline-flex items-center gap-1 text-[10.5px] font-medium" style={{ color: 'var(--ds-color-text-secondary)' }}>
          {theme.mode === 'dark' ? <Moon size={11} aria-hidden /> : <Sun size={11} aria-hidden />}
          {theme.name} theme{state !== 'default' ? `, ${state} state held` : ''}
        </p>
        {/* The renderer root is a full-width centring row, so roots sized in percent get a definite width */}
        <ComponentRenderer def={def} ds={ds} theme={theme} ctx={ctx} className="flex w-full min-w-0 items-center justify-center" />
      </DsPreview>

      <div className="flex flex-1 flex-col gap-2.5 border-t border-line px-4 py-3.5">
        <div>
          <h3 id={titleId} className="text-[13.5px] font-semibold text-ink">{item.name}</h3>
          <p className="mt-0.5 text-[12.5px] leading-[1.45] text-ink-3">{item.description}</p>
        </div>

        <div ref={chips} role="radiogroup" aria-label={`Variants of ${item.name}`} className="flex flex-wrap gap-1" onKeyDown={onKeyDown} onMouseLeave={() => setPeekId(null)}>
          {def.variants.map((v) => {
            const isSelected = v.id === selectedId
            return (
              <button
                key={v.id} type="button" role="radio" aria-checked={isSelected} tabIndex={isSelected ? 0 : -1} title={v.description}
                onClick={() => { setSelectedId(v.id); setPeekId(null) }} onMouseEnter={() => setPeekId(v.id)} onFocus={() => setPeekId(null)}
                className={cx('inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11.5px] motion-safe:transition-colors', isSelected ? 'border-accent-300 bg-accent-50 font-medium text-accent-800' : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink')}
              >
                {isSelected && <Check size={11} aria-hidden />}
                {v.name}
              </button>
            )
          })}
        </div>
        <p className="text-[11.5px] text-ink-4">
          {def.variants.length} {def.variants.length === 1 ? 'variant' : 'variants'}, {def.sizes.length} {def.sizes.length === 1 ? 'size' : 'sizes'}
          {peekId && peekId !== selectedId ? `. Previewing ${shown.name}` : ''}
          {item.previewNote ? `. ${item.previewNote}` : ''}
        </p>

        <div className="mt-auto pt-1">
          <Button variant="primary" size="sm" iconRight={<ArrowRight size={13} aria-hidden />} onClick={() => onSelect(item, selected.name)} aria-label={`Select and customize ${item.name}, ${selected.name} variant`}>Select and customize</Button>
        </div>
      </div>
    </article>
  )
})
