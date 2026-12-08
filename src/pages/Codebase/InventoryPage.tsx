import { useDeferredValue, useId, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown, Download, SearchX } from 'lucide-react'
import type { PageProps } from '../../App'
import type { AnalysisStatus, ComponentKind, ScannedComponent } from '../../codebase/types'
import { Badge, Button, EmptyState, Menu, PageHeader, SearchInput, SegmentedControl, Select } from '../../components/common'
import { downloadText } from '../../utils/download'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { useToast } from '../../hooks/useToast'
import { cx } from '../../utils/format'
import { ComponentDetailDialog } from './ComponentDetail'
import { CategoryBadge } from './ClassificationPanel'
import { CATEGORIES, CATEGORY_BY_ID, categoryCounts, classifyScan, withOverrides, type CategoryId, type Classification } from '../../codebase/classify'
import { useCategoryOverrides } from '../../codebase/categoryStore'
import { sourceKey } from '../../codebase/store'
import { CheckFilter, Chip, FilePath, Pager, ScanBar, ScanGate, StatusBadge, type HeaderText } from './codebaseUi'
import { inventoryCsv, inventoryJson, inventoryMarkdown } from './deps'
import { KIND_LABEL, NO_FILTERS, emptyScanDescription, STATUS_LABEL, activeFilterCount, defaultDir, elementList, exportLabel, fileStem, filterComponents, moduleName, pageSlice, plural, sortComponents, variantSummary, type InventoryFilters, type ScanIndex, type SortKey, type SortState } from './helpers'
import { ComponentThumb } from './ComponentThumb'
import { useDsStyle } from '../../components/common/previewTheme'
import { useDesignSystem } from '../../store/designSystemStore'
import { useFontLoader } from '../../hooks/useFontLoader'
import type { CSSProperties } from 'react'
import type { DesignSystem } from '../../types/designSystem'
import { readInventoryView, writeInventoryView, type CodebaseContext, type InventoryView } from './useCodebase'

const HEADER: HeaderText = {
  title: 'Component inventory',
  description: 'Every component in the scanned code, with usage.',
}
const TABLE_PAGE = 100
const GALLERY_PAGE = 48

const COLUMNS: Array<{ key: SortKey; label: string; numeric?: boolean; width: string }> = [
  { key: 'name', label: 'Component', width: 'w-[200px]' },
  { key: 'category', label: 'Category', width: 'w-[200px]' },
  { key: 'file', label: 'Source file', width: 'w-[260px]' },
  { key: 'kind', label: 'Type', width: 'w-[104px]' },
  { key: 'export', label: 'Export', width: 'w-[104px]' },
  { key: 'usages', label: 'Usages', numeric: true, width: 'w-[84px]' },
  { key: 'modules', label: 'Modules', width: 'w-[190px]' },
  { key: 'dependencies', label: 'Deps', numeric: true, width: 'w-[72px]' },
  { key: 'variants', label: 'Variants', width: 'w-[200px]' },
  { key: 'props', label: 'Props', numeric: true, width: 'w-[72px]' },
  { key: 'tokens', label: 'Tokens', numeric: true, width: 'w-[78px]' },
  { key: 'status', label: 'Status', width: 'w-[110px]' },
]
const COLUMN_HELP: Partial<Record<SortKey, string>> = {
  dependencies: 'Components this one renders, from the project and from packages',
  tokens: 'Distinct token references and colour literals',
  usages: 'Places in the scanned code where the component is rendered',
  category: 'Category detected from the source, or the one you set',
}

function ModulesCell({ c, index }: { c: ScannedComponent; index: ScanIndex }) {
  if (c.modules.length === 0) return <span className="text-ink-3">None</span>
  const names = c.modules.map((m) => moduleName(index, m))
  return (
    <span title={names.join(', ')} className="flex min-w-0 items-center gap-1">
      <span className="truncate">{names.slice(0, 2).join(', ')}</span>
      {names.length > 2 && <span className="tabular shrink-0 text-ink-3">+{names.length - 2}<span className="sr-only"> more: {names.slice(2).join(', ')}</span></span>}
    </span>
  )
}

/** The active system, scoped once for every thumbnail on the page */
interface ThumbContext { ds: DesignSystem; vars: CSSProperties }

function InventoryTable({ rows, index, classes, sort, onSort, onOpen, selectedId, thumb }: { rows: ScannedComponent[]; index: ScanIndex; classes: Map<string, Classification>; sort: SortState; onSort: (k: SortKey) => void; onOpen: (id: string) => void; selectedId: string | null; thumb: ThumbContext }) {
  return (
    <div className="scrollbar-thin max-h-[calc(100vh-200px)] min-h-[240px] overflow-auto" tabIndex={0} role="region" aria-label="Component inventory table">
      <table className="w-full min-w-[1808px] table-fixed border-separate border-spacing-0 text-left text-[12.5px]">
        <caption className="sr-only">Components in the scan. Column headers sort the table.</caption>
        <thead>
          <tr>
            {COLUMNS.map((col, i) => {
              const active = sort.key === col.key
              const Icon = !active ? ChevronsUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                  className={cx('sticky top-0 z-20 border-b border-line bg-surface-2 p-0 text-[11.5px] font-semibold text-ink-2', col.width, i === 0 && 'left-0 z-30 border-r')}
                >
                  <button
                    type="button"
                    onClick={() => onSort(col.key)}
                    title={COLUMN_HELP[col.key] ?? `Sort by ${col.label.toLowerCase()}`}
                    className={cx('flex h-9 w-full items-center gap-1 px-3 hover:bg-slate-100 hover:text-ink', col.numeric && 'justify-end', active && 'text-ink')}
                  >
                    {col.label}
                    <Icon size={12} aria-hidden className={active ? 'text-accent-700' : 'text-ink-3'} />
                  </button>
                </th>
              )
            }).flatMap((th, i) => (i === 0 ? [th, (
              <th key="preview" scope="col" title="Approximation: the matching library component drawn with the styles found in the code" className="sticky top-0 z-20 w-[136px] border-b border-line bg-surface-2 px-3 text-[11.5px] font-semibold text-ink-2">Preview</th>
            )] : [th]))}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            const variants = variantSummary(c)
            const selected = c.id === selectedId
            const cell = 'border-b border-line px-3 py-1.5 align-middle'
            return (
              <tr key={c.id} className={cx('group', selected ? 'bg-accent-50' : 'hover:bg-surface-2')}>
                <th scope="row" className={cx(cell, 'sticky left-0 z-10 border-r font-medium', selected ? 'bg-accent-50' : 'bg-surface group-hover:bg-surface-2')}>
                  <button type="button" onClick={() => onOpen(c.id)} title={`Open details for ${c.name}`} className="block max-w-full truncate rounded-[4px] text-left text-ink underline decoration-line-strong underline-offset-2 hover:text-accent-800 hover:decoration-accent-600">
                    {c.name}
                  </button>
                </th>
                <td className={cx(cell, 'py-1')}>
                  {/* Mouse shortcut to the details; the name is the keyboard and screen reader route */}
                  <div aria-hidden onClick={() => onOpen(c.id)} className="w-fit cursor-pointer rounded-[6px] hover:ring-2 hover:ring-accent-200">
                    <ComponentThumb c={c} k={classes.get(c.id)} ds={thumb.ds} vars={thumb.vars} />
                  </div>
                </td>
                <td className={cell}><CategoryBadge k={classes.get(c.id)} /></td>
                <td className={cell}><FilePath path={c.file} max={34} className="block truncate" /></td>
                <td className={cx(cell, 'text-ink-2')}>{KIND_LABEL[c.kind]}</td>
                <td className={cx(cell, 'text-ink-2')} title={c.exportName && c.exportName !== 'default' ? `Exported as ${c.exportName}` : undefined}>{exportLabel(c)}</td>
                <td className={cx(cell, 'tabular text-right', c.usageCount === 0 ? 'font-semibold text-amber-800' : 'text-ink')}>{c.usageCount.toLocaleString()}</td>
                <td className={cx(cell, 'text-ink-2')}><ModulesCell c={c} index={index} /></td>
                <td className={cx(cell, 'tabular text-right text-ink-2')}>{c.dependencies.length + c.externalDependencies.length}</td>
                <td className={cx(cell, 'text-ink-2')}>{variants ? <span title={variants} className="block truncate font-mono text-[11.5px]">{variants}</span> : <span className="text-ink-3">None</span>}</td>
                <td className={cx(cell, 'tabular text-right text-ink-2')}>{c.props.length}</td>
                <td className={cx(cell, 'tabular text-right text-ink-2')}>{c.tokenRefs.length}</td>
                <td className={cell}><StatusBadge status={c.status} notes={c.notes} /></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function GalleryCard({ c, index, k, onOpen, thumb }: { c: ScannedComponent; index: ScanIndex; k: Classification | undefined; onOpen: (id: string) => void; thumb: ThumbContext }) {
  const elements = elementList(c)
  const modules = c.modules.map((m) => moduleName(index, m))
  return (
    <li className="flex min-w-0 flex-col rounded-card border border-line bg-surface p-4 shadow-card">
      <div aria-hidden onClick={() => onOpen(c.id)} className="mb-3 cursor-pointer rounded-[6px] hover:ring-2 hover:ring-accent-200">
        <ComponentThumb c={c} k={k} ds={thumb.ds} vars={thumb.vars} size="card" />
      </div>
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 text-[13.5px] font-semibold leading-5">
          <button type="button" onClick={() => onOpen(c.id)} className="block max-w-full truncate rounded-[4px] text-left text-ink underline decoration-line-strong underline-offset-2 hover:text-accent-800 hover:decoration-accent-600" title={`Open details for ${c.name}`}>{c.name}</button>
        </h3>
        <StatusBadge status={c.status} notes={c.notes} />
      </div>
      <p className="mt-1.5 min-w-0"><CategoryBadge k={k} /></p>
      <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11.5px] text-ink-3">
        <span className="shrink-0">{KIND_LABEL[c.kind]}</span><span aria-hidden>·</span><FilePath path={c.file} max={30} className="min-w-0 truncate" />
      </p>
      <dl className="mt-3 flex flex-1 flex-col gap-2.5 text-[12px]">
        <div>
          <dt className="mb-1 text-[11.5px] font-medium text-ink-3">Renders</dt>
          <dd className="flex flex-wrap gap-1">
            {elements.length === 0 ? <span className="text-ink-2">No HTML elements directly</span> : elements.slice(0, 8).map(([tag, n]) => <Chip key={tag} mono>{tag}{n > 1 && <span className="tabular ml-1 text-ink-3">×{n}</span>}</Chip>)}
            {elements.length > 8 && <span className="tabular self-center text-ink-3">+{elements.length - 8}</span>}
          </dd>
        </div>
        <div>
          <dt className="mb-1 text-[11.5px] font-medium text-ink-3">Variants</dt>
          <dd className="flex flex-col gap-1">
            {c.variants.length === 0 ? <span className="text-ink-2">None declared</span> : c.variants.slice(0, 3).map((v) => (
              <span key={v.prop} className="flex flex-wrap items-center gap-1">
                <span className="font-mono text-[11.5px] text-ink-2">{v.prop}</span>
                {v.values.slice(0, 5).map((x) => <Chip key={x} mono>{x}</Chip>)}
                {v.values.length > 5 && <span className="tabular text-ink-3">+{v.values.length - 5}</span>}
              </span>
            ))}
            {c.variants.length > 3 && <span className="tabular text-ink-3">+{c.variants.length - 3} more variant props</span>}
          </dd>
        </div>
      </dl>
      <p className="mt-3 border-t border-line pt-2.5 text-[12px] text-ink-2">
        <span className={cx('tabular font-semibold', c.usageCount === 0 ? 'text-amber-800' : 'text-ink')}>{plural(c.usageCount, 'usage')}</span>
        {modules.length > 0 ? <> in <span title={modules.join(', ')}>{modules.slice(0, 2).join(', ')}{modules.length > 2 && <span className="tabular text-ink-3"> +{modules.length - 2}</span>}</span></> : c.usageCount === 0 ? <>, not used in the scanned code</> : null}
      </p>
    </li>
  )
}

/** Category filter with counts: the taxonomy stays visible, empty categories are disabled */
function CategoryStrip({ value, counts, total, onChange }: { value: InventoryFilters['category']; counts: Map<CategoryId | 'none', number>; total: number; onChange: (v: InventoryFilters['category']) => void }) {
  const items: Array<{ id: InventoryFilters['category']; letter?: string; label: string; count: number; title: string }> = [
    { id: 'all', label: 'All categories', count: total, title: 'Show every component' },
    ...CATEGORIES.map((c) => ({ id: c.id, letter: c.letter, label: c.label, count: counts.get(c.id) ?? 0, title: c.description })),
    { id: 'none', label: 'Unclassified', count: counts.get('none') ?? 0, title: 'Components whose evidence is too weak or split to place in a category' },
  ]
  return (
    <div role="group" aria-label="Filter by category" className="mb-3 flex flex-wrap gap-1.5">
      {items.map((it) => {
        const on = value === it.id
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={on}
            disabled={!it.count && !on}
            title={it.title}
            onClick={() => onChange(on && it.id !== 'all' ? 'all' : it.id)}
            className={cx('inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] font-medium disabled:cursor-not-allowed disabled:opacity-45', on ? 'bg-slate-200/70 text-ink' : 'text-ink-2 hover:bg-slate-100 hover:text-ink')}
          >
            {it.letter && <span aria-hidden className="font-mono text-[10.5px] text-ink-3">{it.letter}</span>}
            {it.label}
            <span className="tabular text-ink-3">{it.count.toLocaleString()}</span>
          </button>
        )
      })}
    </div>
  )
}

function InventoryBody({ scan, index, summaries, onGo }: CodebaseContext & { onGo: PageProps['onGo'] }) {
  const { toast } = useToast()
  const resultId = useId()
  const [view, setView] = useState<InventoryView>(readInventoryView)
  const [linkedId] = useState(() => readQueryParamOnce('c'))
  const [selectedId, setSelectedId] = useState<string | null>(linkedId)
  const [filters, setFilters] = useState<InventoryFilters>(() => {
    const m = readQueryParamOnce('m')
    const q = readQueryParamOnce('q')
    const cat = readQueryParamOnce('cat')
    const category = cat === 'none' || CATEGORY_BY_ID.has(cat as CategoryId) ? (cat as CategoryId | 'none') : 'all'
    return { ...NO_FILTERS, module: m && index.moduleById.has(m) ? m : 'all', query: q ?? '', category }
  })
  const detected = useMemo(() => classifyScan(scan), [scan])
  const overrides = useCategoryOverrides(sourceKey(scan))
  const classes = useMemo(() => withOverrides(detected, overrides), [detected, overrides])
  const { active } = useDesignSystem()
  const thumbVars = useDsStyle(active)
  useFontLoader(active.typography)
  const thumb = useMemo(() => ({ ds: active, vars: thumbVars }), [active, thumbVars])
  const counts = useMemo(() => categoryCounts(classes), [classes])
  const iconIds = useMemo(() => new Set([...classes].filter(([, k]) => k.category === 'icon').map(([id]) => id)), [classes])
  const [sort, setSort] = useState<SortState>({ key: 'usages', dir: 'desc' })
  const [page, setPage] = useState(1)
  const [linkMissing, setLinkMissing] = useState(() => !!linkedId && !index.byId.has(linkedId))

  // Typing stays instant; the 2,000-row filter runs on the deferred value
  const deferredFilters = useDeferredValue(filters)
  const filtered = useMemo(() => filterComponents(scan.components, deferredFilters, index, classes), [scan, deferredFilters, index, classes])
  const sorted = useMemo(() => sortComponents(filtered, sort, classes), [filtered, sort, classes])
  const size = view === 'table' ? TABLE_PAGE : GALLERY_PAGE
  const slice = useMemo(() => pageSlice(sorted, page, size), [sorted, page, size])
  const stale = deferredFilters !== filters

  const patch = (p: Partial<InventoryFilters>) => { setFilters((f) => ({ ...f, ...p })); setPage(1) }
  const onSort = (key: SortKey) => { setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: defaultDir(key) })); setPage(1) }
  const changeView = (v: InventoryView) => { setView(v); writeInventoryView(v); setPage(1) }
  const selected = selectedId ? index.byId.get(selectedId) ?? null : null

  const moduleOptions = useMemo(() => [{ value: 'all', label: 'All modules' }, ...[...scan.modules].sort((a, b) => a.name.localeCompare(b.name)).map((m) => ({ value: m.id, label: m.name }))], [scan])
  const kindOptions = useMemo(() => { const present = new Set(scan.components.map((c) => c.kind)); return [{ value: 'all', label: 'All types' }, ...(Object.keys(KIND_LABEL) as ComponentKind[]).filter((k) => present.has(k)).map((k) => ({ value: k, label: KIND_LABEL[k] }))] }, [scan])
  const statusOptions = [{ value: 'all', label: 'Any status' }, ...(Object.keys(STATUS_LABEL) as AnalysisStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }))]
  const filterCount = activeFilterCount(filters)

  const stem = fileStem(scan.source.label)
  const exportAs = (ext: 'json' | 'csv' | 'md') => {
    try {
      const filename = `${stem}-components.${ext}`
      if (ext === 'json') downloadText(filename, inventoryJson(scan), 'application/json')
      else if (ext === 'csv') downloadText(filename, inventoryCsv(scan), 'text/csv')
      else downloadText(filename, inventoryMarkdown(scan), 'text/markdown')
      toast({ title: `Downloaded ${filename}`, description: `All ${plural(scan.components.length, 'component')} in the scan, without the filters on screen.` })
    } catch (err) {
      toast({ title: 'Export failed', description: err instanceof Error ? err.message : 'The file could not be created.', variant: 'error' })
    }
  }

  return (
    <>
      <PageHeader
        {...HEADER}
        actions={
          <Menu
            label="Export inventory"
            trigger={(props) => <Button {...props} icon={<Download size={14} aria-hidden />}>Export</Button>}
            items={[
              { id: 'json', label: 'JSON', onSelect: () => exportAs('json') },
              { id: 'csv', label: 'CSV', onSelect: () => exportAs('csv') },
              { id: 'md', label: 'Markdown', onSelect: () => exportAs('md') },
            ]}
          />
        }
      />
      <ScanBar scan={scan} summaries={summaries} />

      {linkMissing && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-card border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12.5px] text-ink">
          <p>This component isn’t in this scan. It may have moved or been removed.</p>
          <Button size="xs" onClick={() => setLinkMissing(false)}>Dismiss</Button>
        </div>
      )}

      <section aria-label="Filters" className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={filters.query} onChange={(v) => patch({ query: v })} placeholder="Search name, file path or prop" ariaLabel="Search components by name, file path or prop name" className="w-full sm:w-[280px]" />
        <Select aria-label="Module" selectSize="sm" className="w-[170px] max-w-full" value={filters.module} onChange={(e) => patch({ module: e.target.value })} options={moduleOptions} />
        <Select aria-label="Component type" selectSize="sm" className="w-[150px] max-w-full" value={filters.kind} onChange={(e) => patch({ kind: e.target.value as InventoryFilters['kind'] })} options={kindOptions} />
        <Select aria-label="Analysis status" selectSize="sm" className="w-[140px] max-w-full" value={filters.status} onChange={(e) => patch({ status: e.target.value as InventoryFilters['status'] })} options={statusOptions} />
        <CheckFilter label="Exported only" checked={filters.exportedOnly} onChange={(v) => patch({ exportedOnly: v })} />
        <CheckFilter label="Has variants" checked={filters.hasVariants} onChange={(v) => patch({ hasVariants: v })} />
        <CheckFilter label="Unused" checked={filters.unusedOnly} onChange={(v) => patch({ unusedOnly: v })} />
        {filterCount > 0 && <Button size="sm" variant="ghost" onClick={() => { setFilters(NO_FILTERS); setPage(1) }}>Clear {plural(filterCount, 'filter')}</Button>}
      </section>
      <CategoryStrip value={filters.category} counts={counts} total={scan.components.length} onChange={(category) => patch({ category })} />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p id={resultId} role="status" className="tabular text-[12.5px] text-ink-2">
          {filtered.length === scan.components.length
            ? plural(scan.components.length, 'component')
            : `${filtered.length.toLocaleString()} of ${plural(scan.components.length, 'component')} match`}
          {filters.module !== 'all' && <span> (defined or used in {moduleName(index, filters.module)})</span>}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {view === 'gallery' && (
            <>
              <Select aria-label="Sort by" selectSize="sm" className="w-[150px]" value={sort.key} onChange={(e) => { const key = e.target.value as SortKey; setSort({ key, dir: defaultDir(key) }); setPage(1) }} options={COLUMNS.map((c) => ({ value: c.key, label: `Sort: ${c.label}` }))} />
              <Button size="sm" onClick={() => { setSort((s) => ({ ...s, dir: s.dir === 'asc' ? 'desc' : 'asc' })); setPage(1) }} icon={sort.dir === 'asc' ? <ArrowUp size={13} aria-hidden /> : <ArrowDown size={13} aria-hidden />}>{sort.dir === 'asc' ? 'Ascending' : 'Descending'}</Button>
            </>
          )}
          <SegmentedControl<InventoryView> ariaLabel="View" value={view} onChange={changeView} options={[{ value: 'table', label: 'Table' }, { value: 'gallery', label: 'Gallery' }]} />
        </div>
      </div>

      {scan.components.length === 0 ? (
        <EmptyState title="No components were found in this scan" description={emptyScanDescription(scan)} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<SearchX size={18} aria-hidden />} title="No component matches these filters" description="Try a shorter search or remove a filter." action={<Button size="sm" onClick={() => { setFilters(NO_FILTERS); setPage(1) }}>Clear filters</Button>} />
      ) : view === 'table' ? (
        <section aria-describedby={resultId} aria-busy={stale} className={cx('overflow-hidden rounded-card border border-line bg-surface shadow-card', stale && 'opacity-70')}>
          <InventoryTable key={slice.page} rows={slice.items} index={index} classes={classes} sort={sort} onSort={onSort} onOpen={setSelectedId} selectedId={selectedId} thumb={thumb} />
          <Pager {...slice} total={sorted.length} noun="Inventory" onPage={setPage} />
        </section>
      ) : (
        <section aria-describedby={resultId} aria-busy={stale} className={cx(stale && 'opacity-70')}>
          <p className="mb-3 flex items-start gap-2 text-[12.5px] leading-[1.5] text-ink-2">
            <Badge>Source summary</Badge>
            <span>Summaries are built from source code. Components are not rendered because the app never runs your code.</span>
          </p>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {slice.items.map((c) => <GalleryCard key={c.id} c={c} index={index} k={classes.get(c.id)} onOpen={setSelectedId} thumb={thumb} />)}
          </ul>
          <div className="mt-3 overflow-hidden rounded-card border border-line bg-surface [&>nav]:border-t-0"><Pager {...slice} total={sorted.length} noun="Gallery" onPage={setPage} /></div>
        </section>
      )}

      <ComponentDetailDialog scan={scan} index={index} classification={selected ? classes.get(selected.id) : undefined} iconIds={iconIds} component={selected} onClose={() => setSelectedId(null)} onGo={onGo} onSelect={setSelectedId} />
    </>
  )
}

export default function InventoryPage({ onNavigate, onGo }: PageProps) {
  return <ScanGate header={HEADER} onNavigate={onNavigate}>{(ctx) => <InventoryBody key={ctx.scan.id} {...ctx} onGo={onGo} />}</ScanGate>
}
