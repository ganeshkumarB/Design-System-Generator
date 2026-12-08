import { useCallback, useMemo, useState } from 'react'
import { ArrowLeft, Moon, SearchX, Sun } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { Button, EmptyState, PageHeader, SearchInput, SegmentedControl, Tabs } from '../../components/common'
import { usePreviewTheme } from '../../components/common'
import { GALLERY, GALLERY_CATEGORIES, isGalleryCategory, searchGallery, type GalleryCategory, type GalleryItem } from '../../component-generator/gallery'
import { useComponentSelection } from '../../studio/useComponentSelection'
import { slugify } from '../../utils/id'
import { GalleryCard } from './GalleryCard'
import { StyleComponentsView } from './StyleComponentsView'

type Scope = GalleryCategory | 'all'
const TOTALS = Object.fromEntries(GALLERY_CATEGORIES.map((c) => [c.id, GALLERY.filter((g) => g.category === c.id).length])) as Record<GalleryCategory, number>

/**
 * The components step's styles. With components chosen in Build Components it is a per-component checklist
 * ("Style your components"); "Browse all styles", or no selection, shows the whole gallery by category.
 */
export default function ComponentGalleryPage({ onGo }: { onNavigate: (id: RouteId) => void; onGo: (href: string) => void }) {
  const { ids } = useComponentSelection()
  const [browse, setBrowse] = useState(() => readQueryParamOnce('browse') === '1')
  if (ids.length > 0 && !browse) return <StyleComponentsView onGo={onGo} onBrowse={() => setBrowse(true)} />
  return <BrowseGallery onGo={onGo} onBack={ids.length > 0 ? () => setBrowse(false) : undefined} />
}

/**
 * Every gallery style by category, to explore and open one in the builder.
 * Every preview is the real component drawn by the renderer with the active design system;
 * only the styles in view (one category, or the search results) are mounted.
 */
function BrowseGallery({ onGo, onBack }: { onGo: (href: string) => void; onBack?: () => void }) {
  const { active, activeTheme } = useDesignSystem()
  const [category, setCategory] = useState<GalleryCategory>(() => { const c = readQueryParamOnce('cat'); return isGalleryCategory(c) ? c : 'buttons' })
  const [query, setQuery] = useState('')
  // While searching, results span every category unless the user narrows them with a tab
  const [searchScope, setSearchScope] = useState<Scope>('all')
  const startTheme = usePreviewTheme(active, activeTheme)
  const [themeId, setThemeId] = useState(startTheme.id)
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
        eyebrow={onBack && <button type="button" onClick={onBack} className="-ml-1 inline-flex items-center gap-1 rounded-control px-1 text-[12.5px] font-medium text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500"><ArrowLeft size={13} aria-hidden />Your components</button>}
        title="All styles"
        description={onBack ? `Every style in the gallery, by category. Customize one to build your own. Previews use ${active.name}’s tokens.` : `Every style in the gallery. Choose components in Build Components to pick a style for each. Previews use ${active.name}’s tokens.`}
        actions={active.themes.length > 1
          ? <SegmentedControl ariaLabel="Preview theme" value={theme.id} onChange={setThemeId} options={active.themes.map((t) => ({ value: t.id, label: <>{t.mode === 'dark' ? <Moon size={12} aria-hidden /> : <Sun size={12} aria-hidden />}{t.name}</> }))} />
          : <p className="text-[12.5px] text-ink-3">This system has one theme: {theme.name}.</p>}
      />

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
              {section.items.map((item) => <li key={item.id} className="min-w-0"><GalleryCard item={item} ds={active} theme={theme} onCustomize={select} /></li>)}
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
