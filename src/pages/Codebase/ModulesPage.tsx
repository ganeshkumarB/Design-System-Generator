import { useDeferredValue, useMemo, useState } from 'react'
import type { PageProps } from '../../App'
import type { ModuleInfo, ModuleKind, ScannedComponent } from '../../codebase/types'
import { Badge, Button, Card, EmptyState, PageHeader, SearchInput, Tabs } from '../../components/common'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { cx } from '../../utils/format'
import { Chip, ComponentLink, ComponentPicker, FilePath, GoLink, ScanBar, ScanGate, SourceRef, type HeaderText } from './codebaseUi'
import { buildMatrix, cbHref, groupUsages, intensityStep, moduleName, plural } from './helpers'
import type { CodebaseContext } from './useCodebase'

const HEADER: HeaderText = {
  title: 'Module usage map',
  description: 'Which parts of the product use which components. Modules are the route, feature and shared folders found in the scanned code.',
}
const MODULE_KIND: Record<ModuleKind, string> = { route: 'Route', feature: 'Feature', shared: 'Shared', root: 'Root' }
const LIST_CAP = 40
const MATRIX_STEP = 25
type View = 'modules' | 'matrix' | 'lookup'
type Ctx = CodebaseContext & { onGo: PageProps['onGo'] }

/* ───────────── Modules and their components ───────────── */

function CappedList<T>({ items, render, noun }: { items: T[]; render: (item: T) => React.ReactNode; noun: string }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, LIST_CAP)
  return (
    <>
      <ul className="divide-y divide-line">{shown.map(render)}</ul>
      {items.length > LIST_CAP && <Button size="xs" variant="ghost" className="mt-2" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? `Show first ${LIST_CAP}` : `Show all ${items.length.toLocaleString()} ${noun}`}</Button>}
    </>
  )
}

function ModuleDetail({ module: m, index, onGo }: Ctx & { module: ModuleInfo }) {
  const uses = useMemo(() => m.uses
    .map((id) => ({ component: index.byId.get(id), id, count: index.usageByModule.get(id)?.get(m.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || (a.component?.name ?? a.id).localeCompare(b.component?.name ?? b.id)), [m, index])
  const defines = useMemo(() => m.components.map((id) => index.byId.get(id)).filter((c): c is ScannedComponent => !!c).sort((a, b) => b.usageCount - a.usageCount || a.name.localeCompare(b.name)), [m, index])
  return (
    <Card
      title={m.name}
      description={<><Badge className="mr-1.5">{MODULE_KIND[m.kind]}</Badge><FilePath path={m.path || '/'} max={48} /></>}
      actions={<GoLink href={cbHref.inventory({ m: m.id })} onGo={onGo} className="text-[12.5px] font-medium">Open in inventory</GoLink>}
    >
      {m.routes.length > 0 && (
        <div className="mb-4">
          <h3 className="mb-1.5 text-[12px] font-semibold text-ink-2">Routes declared here <span className="tabular font-normal text-ink-3">{m.routes.length}</span></h3>
          <ul className="flex flex-wrap gap-1.5">{m.routes.map((r) => <li key={r}><Chip mono>{r}</Chip></li>)}</ul>
        </div>
      )}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <div className="min-w-0">
          <h3 className="mb-1.5 text-[12px] font-semibold text-ink-2">Components it uses <span className="tabular font-normal text-ink-3">{uses.length}</span></h3>
          {uses.length === 0 ? <p className="text-[12.5px] text-ink-2">This module uses no components from the scan.</p> : (
            <CappedList
              items={uses}
              noun="components"
              render={(u) => (
                <li key={u.id} className="flex items-baseline justify-between gap-3 py-1.5 text-[12.5px]">
                  <span className="min-w-0 truncate">{u.component ? <ComponentLink component={u.component} onGo={onGo} /> : <span className="font-mono text-[11.5px] text-ink-2" title="Not matched to a component in this scan">{u.id}</span>}</span>
                  <span className="tabular shrink-0 text-ink-2">{u.count > 0 ? plural(u.count, 'usage') + ' here' : 'No location recorded'}</span>
                </li>
              )}
            />
          )}
        </div>
        <div className="min-w-0">
          <h3 className="mb-1.5 text-[12px] font-semibold text-ink-2">Components it defines <span className="tabular font-normal text-ink-3">{m.components.length}</span></h3>
          {defines.length === 0 ? <p className="text-[12.5px] text-ink-2">No components are defined in this module.</p> : (
            <CappedList
              items={defines}
              noun="components"
              render={(c) => (
                <li key={c.id} className="flex items-baseline justify-between gap-3 py-1.5 text-[12.5px]">
                  <span className="min-w-0 truncate"><ComponentLink component={c} onGo={onGo} /></span>
                  <span className={cx('tabular shrink-0', c.usageCount === 0 ? 'font-semibold text-amber-800' : 'text-ink-2')}>{plural(c.usageCount, 'usage')} in scan</span>
                </li>
              )}
            />
          )}
        </div>
      </div>
    </Card>
  )
}

function ModulesView(ctx: Ctx & { initial: string | null }) {
  const { scan, index } = ctx
  const modules = useMemo(() => [...scan.modules].sort((a, b) => b.uses.length - a.uses.length || a.name.localeCompare(b.name)), [scan])
  const [selectedId, setSelectedId] = useState<string | null>(() => (ctx.initial && index.moduleById.has(ctx.initial) ? ctx.initial : modules[0]?.id ?? null))
  const selected = selectedId ? index.moduleById.get(selectedId) : undefined
  if (modules.length === 0) return <EmptyState title="No modules were found in this scan" description="Modules come from the folder structure of the scanned code. This scan did not record any." />
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
        <div className="scrollbar-thin max-h-[calc(100vh-220px)] min-h-[200px] overflow-auto" tabIndex={0} role="region" aria-label="Modules table">
          <table className="w-full min-w-[720px] border-separate border-spacing-0 text-left text-[12.5px]">
            <caption className="sr-only">Modules in the scan. Select a module to see the components it uses and defines.</caption>
            <thead>
              <tr className="text-[11.5px] text-ink-2">
                {['Module', 'Kind', 'Path', 'Routes', 'Files', 'Defines', 'Uses'].map((h, i) => (
                  <th key={h} scope="col" className={cx('sticky top-0 z-10 border-b border-line bg-surface-2 px-3 py-2 font-semibold', i >= 3 && 'text-right')} title={h === 'Defines' ? 'Components defined in the module' : h === 'Uses' ? 'Distinct components the module uses' : undefined}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {modules.map((m) => {
                const on = m.id === selectedId
                const cell = 'border-b border-line px-3 py-1.5'
                return (
                  <tr key={m.id} className={on ? 'bg-accent-50' : 'hover:bg-surface-2'}>
                    <th scope="row" className={cx(cell, 'font-medium')}>
                      <button type="button" aria-pressed={on} onClick={() => setSelectedId(m.id)} className={cx('rounded-[4px] text-left underline underline-offset-2', on ? 'text-accent-800 decoration-accent-600' : 'text-ink decoration-line-strong hover:text-accent-800')}>{m.name}</button>
                    </th>
                    <td className={cx(cell, 'text-ink-2')}>{MODULE_KIND[m.kind]}</td>
                    <td className={cell}><FilePath path={m.path || '/'} max={30} /></td>
                    <td className={cx(cell, 'tabular text-right text-ink-2')}>{m.routes.length}</td>
                    <td className={cx(cell, 'tabular text-right text-ink-2')}>{m.files.toLocaleString()}</td>
                    <td className={cx(cell, 'tabular text-right text-ink')}>{m.components.length.toLocaleString()}</td>
                    <td className={cx(cell, 'tabular text-right text-ink')}>{m.uses.length.toLocaleString()}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
      {selected ? <ModuleDetail key={selected.id} module={selected} {...ctx} /> : <EmptyState title="Select a module" description="Its components appear here." />}
    </div>
  )
}

/* ───────────── Matrix ───────────── */

// One hue, four steps. Text stays near-black on every step, so the count never depends on the colour.
const STEP_CLASS = ['', 'bg-accent-50', 'bg-accent-100', 'bg-accent-200', 'bg-accent-300'] as const

function MatrixView({ scan, index, onGo }: Ctx) {
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(MATRIX_STEP)
  const deferred = useDeferredValue(query)
  const matrix = useMemo(() => buildMatrix(scan, index, { limit, query: deferred }), [scan, index, limit, deferred])
  if (matrix.columns.length === 0) return <EmptyState title="No usages were recorded" description="The matrix needs at least one component usage with a known module. This scan has none." />
  return (
    <Card padded={false} title="Components by module" description="Each cell is the number of places the component is used in that module. Empty cells mean no usage. Select a count to open the component in the inventory.">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <SearchInput value={query} onChange={(v) => { setQuery(v); setLimit(MATRIX_STEP) }} placeholder="Filter components" ariaLabel="Filter matrix rows by component name, file path or prop" className="w-full sm:w-[260px]" />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-2">
          <span role="status" className="tabular">Top {matrix.rows.length.toLocaleString()} of {matrix.matched.toLocaleString()} used components by usage, {plural(matrix.columns.length, 'module')}</span>
          <span className="flex items-center gap-1.5" aria-hidden>
            Fewer
            {STEP_CLASS.slice(1).map((c) => <span key={c} className={cx('h-3.5 w-5 rounded-[3px] border border-line', c)} />)}
            More
          </span>
        </div>
      </div>
      {matrix.rows.length === 0 ? <p className="px-5 py-8 text-center text-[13px] text-ink-2">No used component matches "{query}".</p> : (
        <div className="scrollbar-thin max-h-[calc(100vh-240px)] min-h-[200px] overflow-auto" tabIndex={0} role="region" aria-label="Component by module matrix">
          <table className="border-separate border-spacing-0 text-[12px]">
            <caption className="sr-only">Usage counts of each component per module. The colour intensity repeats the number; the largest single cell in this scan is {matrix.max}.</caption>
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 top-0 z-30 w-[200px] min-w-[200px] border-b border-r border-line bg-surface-2 px-3 py-2 text-left text-[11.5px] font-semibold text-ink-2">Component</th>
                <th scope="col" className="sticky top-0 z-20 border-b border-line bg-surface-2 px-2 py-2 text-right text-[11.5px] font-semibold text-ink-2">Total</th>
                {matrix.columns.map((col) => (
                  <th key={col.id} scope="col" className="sticky top-0 z-20 min-w-[76px] border-b border-line bg-surface-2 px-2 py-2 text-right align-bottom text-[11.5px] font-semibold text-ink-2">
                    <GoLink href={cbHref.modules({ m: col.id })} onGo={onGo} title={`${col.name}: ${plural(col.total, 'usage')}`} plain className="ml-auto block w-[96px] truncate text-ink-2 hover:text-ink hover:underline">{col.name}</GoLink>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map((row) => (
                <tr key={row.component.id}>
                  <th scope="row" className="sticky left-0 z-10 w-[200px] min-w-[200px] max-w-[200px] border-b border-r border-line bg-surface px-3 py-1 text-left font-medium">
                    <GoLink href={cbHref.inventory({ c: row.component.id })} onGo={onGo} title={row.component.file} className="block truncate">{row.component.name}</GoLink>
                  </th>
                  <td className="tabular border-b border-line px-2 py-1 text-right font-semibold text-ink">{row.total.toLocaleString()}</td>
                  {row.cells.map((n, i) => {
                    const col = matrix.columns[i]
                    return (
                      <td key={col.id} className={cx('tabular border-b border-l border-line p-0 text-right', STEP_CLASS[intensityStep(n, matrix.max)])}>
                        {n > 0
                          ? <GoLink plain href={cbHref.inventory({ c: row.component.id, m: col.id })} onGo={onGo} ariaLabel={`${row.component.name} in ${col.name}: ${plural(n, 'usage')}`} className="block px-2 py-1 font-medium text-ink hover:underline">{n.toLocaleString()}</GoLink>
                          : <span className="sr-only">0</span>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {matrix.matched > matrix.rows.length && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          <Button size="sm" onClick={() => setLimit((l) => l + MATRIX_STEP)}>Show {Math.min(MATRIX_STEP, matrix.matched - matrix.rows.length)} more</Button>
          <Button size="sm" variant="ghost" onClick={() => setLimit(matrix.matched)}>Show all {matrix.matched.toLocaleString()}</Button>
        </div>
      )}
    </Card>
  )
}

/* ───────────── Reverse lookup: one component, its modules ───────────── */

function LookupView({ scan, index, onGo }: Ctx) {
  const mostUsed = useMemo(() => scan.components.reduce<ScannedComponent | null>((best, c) => (!best || c.usageCount > best.usageCount ? c : best), null), [scan])
  const [id, setId] = useState<string | null>(mostUsed?.id ?? null)
  const component = id ? index.byId.get(id) : undefined
  const groups = useMemo(() => (component ? groupUsages(component.usages) : []), [component])
  if (scan.components.length === 0) return <EmptyState title="No components in this scan" />
  return (
    <Card title="Where a component is used" description="Choose a component to list the modules that use it, with every location.">
      <ComponentPicker components={scan.components} value={id} onChange={setId} label="Component" className="max-w-[420px]" />
      {component && (
        <div className="mt-5" aria-live="polite">
          <h3 className="text-[13.5px] font-semibold text-ink">
            {component.name} is used in {plural(groups.length, 'module')}
            <span className="tabular ml-2 text-[12.5px] font-normal text-ink-2">{plural(component.usageCount, 'usage')} in total</span>
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink-2">
            <span>Defined in {moduleName(index, component.module)}</span>
            <ComponentLink component={component} onGo={onGo} className="font-medium" />
          </p>
          {groups.length === 0 ? <p className="mt-3 text-[12.5px] text-ink-2">No usage of this component was found in the scanned code.</p> : (
            <ul className="mt-3 grid gap-3 md:grid-cols-2">
              {groups.map((g) => (
                <li key={g.module} className="min-w-0 rounded-[12px] border border-line p-3">
                  <h4 className="flex items-baseline justify-between gap-3 text-[13px] font-semibold text-ink">
                    <GoLink href={cbHref.modules({ m: g.module })} onGo={onGo}>{moduleName(index, g.module)}</GoLink>
                    <span className="tabular text-[12px] font-normal text-ink-2">{plural(g.sites.length, 'usage')}</span>
                  </h4>
                  <ul className="mt-1.5 flex flex-col gap-0.5">
                    {g.sites.slice(0, 8).map((u, i) => <li key={`${u.file}:${u.line}:${i}`}><SourceRef source={scan.source} file={u.file} line={u.line} max={46} /></li>)}
                  </ul>
                  {g.sites.length > 8 && <p className="mt-1 text-[12px] text-ink-2">and {(g.sites.length - 8).toLocaleString()} more. <GoLink href={cbHref.inventory({ c: component.id })} onGo={onGo}>See every location</GoLink></p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  )
}

function ModulesBody(ctx: Ctx) {
  const [initialModule] = useState(() => readQueryParamOnce('m'))
  const [view, setView] = useState<View>('modules')
  return (
    <>
      <PageHeader {...HEADER} />
      <ScanBar scan={ctx.scan} summaries={ctx.summaries} />
      <Tabs<View>
        ariaLabel="Module map views"
        value={view}
        onChange={setView}
        className="mb-4"
        items={[{ id: 'modules', label: 'Modules', count: ctx.scan.modules.length }, { id: 'matrix', label: 'Matrix' }, { id: 'lookup', label: 'Find by component' }]}
      />
      {view === 'modules' && <ModulesView {...ctx} initial={initialModule} />}
      {view === 'matrix' && <MatrixView {...ctx} />}
      {view === 'lookup' && <LookupView {...ctx} />}
    </>
  )
}

export default function ModulesPage({ onNavigate, onGo }: PageProps) {
  return <ScanGate header={HEADER} onNavigate={onNavigate}>{(ctx) => <ModulesBody key={ctx.scan.id} {...ctx} onGo={onGo} />}</ScanGate>
}
