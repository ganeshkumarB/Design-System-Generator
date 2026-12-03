/**
 * Pure helpers for the Codebase pages: indexing, filtering, sorting, the
 * component × module matrix, dependency graph layout and export text. Nothing
 * here touches React or the DOM, so all of it is unit tested.
 */
import { CATEGORIES, type CategoryId, type Classification } from '../../codebase/classify'
import type { AnalysisStatus, ComponentKind, DuplicateGroup, ModuleInfo, ScanDiff, ScanResult, ScanSource, ScanSummary, ScannedComponent, TokenRefKind, UnusedComponent, UsageSite } from '../../codebase/types'

/* ───────────── Labels and formatting ───────────── */

export const KIND_LABEL: Record<ComponentKind, string> = { function: 'Function', arrow: 'Arrow function', class: 'Class', forwardRef: 'forwardRef', memo: 'memo', styled: 'Styled', hoc: 'HOC', sfc: 'Vue SFC' }
export const STATUS_LABEL: Record<AnalysisStatus, string> = { analyzed: 'Analyzed', partial: 'Partial', unresolved: 'Unresolved' }
export const STATUS_HELP: Record<AnalysisStatus, string> = {
  analyzed: 'Everything about this component was read from source.',
  partial: 'Some details could not be read from source.',
  unresolved: 'The definition could not be resolved, so most details are missing.',
}
export const SOURCE_KIND_LABEL: Record<ScanSource['kind'], string> = { zip: 'ZIP archive', github: 'GitHub', agent: 'Local scanner', sample: 'Sample' }
export const REASON_LABEL: Record<DuplicateGroup['reason'], string> = { 'same-name': 'Same name', 'same-structure': 'Same structure', similar: 'Similar' }
export const CONFIDENCE_LABEL: Record<UnusedComponent['confidence'], string> = { high: 'High', medium: 'Medium', low: 'Low' }
export const TOKEN_KIND_LABEL: Record<TokenRefKind, string> = { 'css-var': 'CSS variables', 'tailwind-class': 'Tailwind classes', 'theme-path': 'Theme paths', 'hex-literal': 'Hard-coded colours' }

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

/** Why a finished scan found no components: names the unsupported framework when that is the cause */
export function emptyScanDescription(scan: Pick<ScanResult, 'unsupported' | 'stats'>): string {
  const frameworks = new Map<string, number>()
  for (const u of scan.unsupported) {
    const m = /^(\w+) components are not analysed yet$/.exec(u.reason)
    if (m) frameworks.set(m[1], (frameworks.get(m[1]) ?? 0) + 1)
  }
  if (frameworks.size) {
    const list = [...frameworks].sort((a, b) => b[1] - a[1]).map(([f, n]) => plural(n, `${f} file`))
    return `This project uses a framework the scanner does not read yet: it found ${list.join(' and ')}. The scanner reads React and Vue components.`
  }
  if (scan.stats.files > 0 && scan.stats.parsedFiles === 0) return 'None of the files could be parsed. Check the scan notes above for the errors.'
  return 'The scan finished, but no React or Vue components were recognised in the files it analysed. Check the scan notes above for files that could not be read.'
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return 'Unknown'
  if (ms < 1000) return `${Math.round(ms)} ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`
  return `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Unknown date'
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export const scanOptionLabel = (s: ScanSummary) => `${s.source.label} · ${formatDateTime(s.createdAt)}`

/** Keeps the start of the path and the file name, which are the parts people scan for */
export function middleTruncate(text: string, max = 44): string {
  if (text.length <= max) return text
  const keep = max - 1
  const tail = Math.ceil(keep * 0.6)
  return `${text.slice(0, keep - tail)}…${text.slice(text.length - tail)}`
}

/** Safe file-name stem from a scan label, e.g. `acme/web-app` → `acme-web-app` */
export function fileStem(label: string): string {
  const stem = label.replace(/\.zip$/i, '').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '')
  return stem || 'scan'
}

const csvCell = (v: string | number) => { const s = String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
export const toCsv = (rows: Array<Array<string | number>>) => rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n'

/* ───────────── GitHub links ───────────── */

/** Link to a line of a file at the scanned commit (falls back to the branch when the scan has no commit hash) */
export function githubBlobUrl(repo: NonNullable<ScanSource['repo']>, file: string, line?: number): string {
  const path = file.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/')
  const ref = (repo.sha || repo.ref).split('/').map(encodeURIComponent).join('/')
  const anchor = line && line > 0 ? `#L${Math.floor(line)}` : ''
  return `https://github.com/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/blob/${ref}/${path}${anchor}`
}

export function sourceLink(source: ScanSource, file: string, line?: number): string | null {
  return source.kind === 'github' && source.repo ? githubBlobUrl(source.repo, file, line) : null
}

/* ───────────── Index ───────────── */

export interface ScanIndex {
  byId: Map<string, ScannedComponent>
  moduleById: Map<string, ModuleInfo>
  /** Ids of the project components that render each component */
  dependents: Map<string, string[]>
  /** Usages of each component per module id */
  usageByModule: Map<string, Map<string, number>>
  unusedIds: Set<string>
  /** Lower-cased name, path and prop names per component id, for search */
  haystack: Map<string, string>
}

export function buildIndex(scan: ScanResult): ScanIndex {
  const byId = new Map<string, ScannedComponent>()
  const dependents = new Map<string, string[]>()
  const usageByModule = new Map<string, Map<string, number>>()
  const haystack = new Map<string, string>()
  for (const c of scan.components) byId.set(c.id, c)
  for (const c of scan.components) {
    for (const d of new Set(c.dependencies)) {
      const list = dependents.get(d)
      if (list) list.push(c.id); else dependents.set(d, [c.id])
    }
    const per = new Map<string, number>()
    for (const u of c.usages) per.set(u.module, (per.get(u.module) ?? 0) + 1)
    usageByModule.set(c.id, per)
    haystack.set(c.id, `${c.name} ${c.file} ${c.props.map((p) => p.name).join(' ')}`.toLowerCase())
  }
  return { byId, moduleById: new Map(scan.modules.map((m) => [m.id, m])), dependents, usageByModule, unusedIds: new Set(scan.unused.map((u) => u.id)), haystack }
}

export const moduleName = (index: Pick<ScanIndex, 'moduleById'>, id: string) => index.moduleById.get(id)?.name ?? id

/* ───────────── Inventory filtering and sorting ───────────── */

export interface InventoryFilters {
  query: string
  module: string
  kind: ComponentKind | 'all'
  status: AnalysisStatus | 'all'
  exportedOnly: boolean
  hasVariants: boolean
  unusedOnly: boolean
  /** Category from classification; `none` is the unclassified group */
  category: CategoryId | 'none' | 'all'
}
export const NO_FILTERS: InventoryFilters = { query: '', module: 'all', kind: 'all', status: 'all', exportedOnly: false, hasVariants: false, unusedOnly: false, category: 'all' }

export function activeFilterCount(f: InventoryFilters): number {
  return (f.query.trim() ? 1 : 0) + (f.module !== 'all' ? 1 : 0) + (f.kind !== 'all' ? 1 : 0) + (f.status !== 'all' ? 1 : 0) + (f.exportedOnly ? 1 : 0) + (f.hasVariants ? 1 : 0) + (f.unusedOnly ? 1 : 0) + (f.category !== 'all' ? 1 : 0)
}

/** The module filter matches components defined in the module or used in it */
export function filterComponents(components: ScannedComponent[], f: InventoryFilters, index: Pick<ScanIndex, 'haystack' | 'unusedIds'>, classes?: Map<string, Classification>): ScannedComponent[] {
  const terms = f.query.toLowerCase().split(/\s+/).filter(Boolean)
  return components.filter((c) => {
    if (f.module !== 'all' && c.module !== f.module && !c.modules.includes(f.module)) return false
    if (f.kind !== 'all' && c.kind !== f.kind) return false
    if (f.status !== 'all' && c.status !== f.status) return false
    if (f.exportedOnly && !c.exported) return false
    if (f.hasVariants && c.variants.length === 0) return false
    if (f.unusedOnly && !(c.usageCount === 0 || index.unusedIds.has(c.id))) return false
    if (f.category !== 'all' && classes && (classes.get(c.id)?.category ?? 'none') !== f.category) return false
    if (terms.length) {
      const hay = index.haystack.get(c.id) ?? `${c.name} ${c.file}`.toLowerCase()
      if (!terms.every((t) => hay.includes(t))) return false
    }
    return true
  })
}

export type SortKey = 'name' | 'category' | 'file' | 'kind' | 'export' | 'usages' | 'modules' | 'dependencies' | 'variants' | 'props' | 'tokens' | 'status'
export type SortDir = 'asc' | 'desc'
export interface SortState { key: SortKey; dir: SortDir }

const STATUS_ORDER: Record<AnalysisStatus, number> = { analyzed: 0, partial: 1, unresolved: 2 }
export const exportLabel = (c: ScannedComponent) => (!c.exported ? 'Not exported' : c.exportName === 'default' ? 'Default' : 'Named')

const CATEGORY_ORDER = new Map(CATEGORIES.map((c, i) => [c.id, i]))
const sortValue: Record<SortKey, (c: ScannedComponent, classes?: Map<string, Classification>) => string | number> = {
  name: (c) => c.name.toLowerCase(),
  category: (c, classes) => { const k = classes?.get(c.id); return k?.category ? CATEGORY_ORDER.get(k.category)! * 100 + (1 - k.confidence.score) : 9999 },
  file: (c) => c.file.toLowerCase(),
  kind: (c) => c.kind,
  export: (c) => exportLabel(c),
  usages: (c) => c.usageCount,
  modules: (c) => c.modules.length,
  dependencies: (c) => c.dependencies.length + c.externalDependencies.length,
  variants: (c) => c.variants.length,
  props: (c) => c.props.length,
  tokens: (c) => c.tokenRefs.length,
  status: (c) => STATUS_ORDER[c.status],
}
/** Numbers read best largest first; text reads best A to Z */
export const defaultDir = (key: SortKey): SortDir => (['name', 'category', 'file', 'kind', 'export', 'status'].includes(key) ? 'asc' : 'desc')

/** Stable: ties fall back to name, then file, so the order never jumps between renders */
export function sortComponents(components: ScannedComponent[], sort: SortState, classes?: Map<string, Classification>): ScannedComponent[] {
  const get = (c: ScannedComponent) => sortValue[sort.key](c, classes)
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...components].sort((a, b) => {
    const x = get(a), y = get(b)
    const primary = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
    if (primary !== 0) return primary * sign
    return a.name.localeCompare(b.name) || a.file.localeCompare(b.file)
  })
}

export function pageSlice<T>(items: T[], page: number, size: number): { items: T[]; page: number; pages: number; from: number; to: number } {
  const pages = Math.max(1, Math.ceil(items.length / size))
  const p = Math.min(Math.max(1, page), pages)
  const start = (p - 1) * size
  const slice = items.slice(start, start + size)
  return { items: slice, page: p, pages, from: items.length ? start + 1 : 0, to: start + slice.length }
}

export const variantSummary = (c: ScannedComponent) => c.variants.map((v) => `${v.prop}: ${v.values.join(', ')}`).join('; ')
export const elementList = (c: ScannedComponent) => Object.entries(c.elements).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))

/* ───────────── Usage grouping ───────────── */

export function groupUsages(usages: UsageSite[]): Array<{ module: string; sites: UsageSite[] }> {
  const map = new Map<string, UsageSite[]>()
  for (const u of usages) { const l = map.get(u.module); if (l) l.push(u); else map.set(u.module, [u]) }
  return [...map.entries()]
    .map(([module, sites]) => ({ module, sites: [...sites].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line) }))
    .sort((a, b) => b.sites.length - a.sites.length || a.module.localeCompare(b.module))
}

/* ───────────── Component × module matrix ───────────── */

export interface Matrix {
  columns: Array<{ id: string; name: string; total: number }>
  rows: Array<{ component: ScannedComponent; total: number; cells: number[] }>
  /** Rows that matched before the limit was applied */
  matched: number
  /** Largest single cell in the whole scan, so the scale does not shift while filtering */
  max: number
}

export function buildMatrix(scan: ScanResult, index: ScanIndex, opts: { limit: number; query?: string }): Matrix {
  const totals = new Map<string, number>()
  let max = 0
  for (const per of index.usageByModule.values()) for (const [m, n] of per) { totals.set(m, (totals.get(m) ?? 0) + n); if (n > max) max = n }
  const columns = [...totals.entries()]
    .map(([id, total]) => ({ id, name: moduleName(index, id), total }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
  const terms = (opts.query ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  const used = scan.components
    .filter((c) => c.usages.length > 0 && terms.every((t) => (index.haystack.get(c.id) ?? '').includes(t)))
    .sort((a, b) => b.usages.length - a.usages.length || a.name.localeCompare(b.name) || a.file.localeCompare(b.file))
  const rows = used.slice(0, opts.limit).map((component) => {
    const per = index.usageByModule.get(component.id)
    return { component, total: component.usages.length, cells: columns.map((col) => per?.get(col.id) ?? 0) }
  })
  return { columns, rows, matched: used.length, max }
}

/** 0 for empty, then 1 to 4 by share of the largest cell */
export function intensityStep(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0 || max <= 0) return 0
  const r = value / max
  return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1
}

/* ───────────── Dependency graph ───────────── */

export type GraphNodeKind = 'focus' | 'component' | 'external' | 'more'
export interface GraphNode {
  key: string
  kind: GraphNodeKind
  /** Component id for project components */
  id?: string
  label: string
  sub?: string
  /** Negative columns are dependents, positive are dependencies, 0 is the focus */
  col: number
  row: number
  x: number
  y: number
  /** Hidden nodes behind a "+n more" node */
  hidden?: number
}
export interface GraphEdge { from: string; to: string }
export interface GraphLayout { nodes: GraphNode[]; edges: GraphEdge[]; width: number; height: number; nodeWidth: number; nodeHeight: number; truncated: boolean }

export const GRAPH = { nodeWidth: 172, nodeHeight: 40, colGap: 64, rowGap: 12, pad: 16 }

/** Breadth-first levels away from `start`; each component appears once, at its nearest level, so cycles end */
export function levelsFrom(start: string, next: (id: string) => string[], depth: number): string[][] {
  const seen = new Set([start])
  const levels: string[][] = []
  let frontier = [start]
  for (let d = 0; d < depth; d++) {
    const level: string[] = []
    for (const id of frontier) for (const n of next(id)) if (!seen.has(n)) { seen.add(n); level.push(n) }
    if (!level.length) break
    levels.push(level)
    frontier = level
  }
  return levels
}

export function layoutGraph(focusId: string, index: ScanIndex, opts: { depth: number; cap: number }): GraphLayout {
  const { nodeWidth, nodeHeight, colGap, rowGap, pad } = GRAPH
  const focus = index.byId.get(focusId)
  if (!focus) return { nodes: [], edges: [], width: 0, height: 0, nodeWidth, nodeHeight, truncated: false }
  const known = (ids: string[]) => ids.filter((id) => index.byId.has(id))
  const deps = (id: string) => known(index.byId.get(id)?.dependencies ?? [])
  const users = (id: string) => known(index.dependents.get(id) ?? [])
  const byUsage = (a: string, b: string) => (index.byId.get(b)!.usageCount - index.byId.get(a)!.usageCount) || index.byId.get(a)!.name.localeCompare(index.byId.get(b)!.name)

  const columns = new Map<number, Array<Omit<GraphNode, 'x' | 'y' | 'row' | 'col'>>>()
  columns.set(0, [{ key: focusId, kind: 'focus', id: focusId, label: focus.name, sub: focus.file }])
  let truncated = false
  const fill = (levels: string[][], sign: 1 | -1) => {
    levels.forEach((level, i) => {
      const col = sign * (i + 1)
      const sorted = [...level].sort(byUsage)
      const externals = col === 1 ? focus.externalDependencies : []
      const total = sorted.length + externals.length
      const room = total > opts.cap ? Math.max(1, opts.cap - 1) : opts.cap
      const shownComponents = sorted.slice(0, room)
      const shownExternals = externals.slice(0, Math.max(0, room - shownComponents.length))
      const list: Array<Omit<GraphNode, 'x' | 'y' | 'row' | 'col'>> = [
        ...shownComponents.map((id) => { const c = index.byId.get(id)!; return { key: id, kind: 'component' as const, id, label: c.name, sub: c.file } }),
        ...shownExternals.map((e) => ({ key: `ext:${e.from}:${e.name}`, kind: 'external' as const, label: e.name, sub: e.from })),
      ]
      const hidden = total - list.length
      if (hidden > 0) { truncated = true; list.push({ key: `more:${col}`, kind: 'more', label: `+${hidden} more`, hidden }) }
      columns.set(col, list)
    })
  }
  fill(levelsFrom(focusId, deps, opts.depth), 1)
  fill(levelsFrom(focusId, users, opts.depth), -1)
  // A focus with only package dependencies still gets its column
  if (!columns.has(1) && focus.externalDependencies.length) {
    const total = focus.externalDependencies.length
    const room = total > opts.cap ? Math.max(1, opts.cap - 1) : opts.cap
    const list: Array<Omit<GraphNode, 'x' | 'y' | 'row' | 'col'>> = focus.externalDependencies.slice(0, room).map((e) => ({ key: `ext:${e.from}:${e.name}`, kind: 'external' as const, label: e.name, sub: e.from }))
    if (total > list.length) { truncated = true; list.push({ key: 'more:1', kind: 'more', label: `+${total - list.length} more`, hidden: total - list.length }) }
    columns.set(1, list)
  }

  const cols = [...columns.keys()].sort((a, b) => a - b)
  const minCol = cols[0]
  const tallest = Math.max(...[...columns.values()].map((l) => l.length))
  const height = pad * 2 + tallest * nodeHeight + (tallest - 1) * rowGap
  const width = pad * 2 + cols.length * nodeWidth + (cols.length - 1) * colGap
  const nodes: GraphNode[] = []
  for (const col of cols) {
    const list = columns.get(col)!
    const colHeight = list.length * nodeHeight + (list.length - 1) * rowGap
    const top = (height - colHeight) / 2
    list.forEach((n, row) => nodes.push({ ...n, col, row, x: pad + (col - minCol) * (nodeWidth + colGap), y: top + row * (nodeHeight + rowGap) }))
  }

  // Edges always run left to right: the component on the left renders the one on the right
  const at = new Map(nodes.map((n) => [n.key, n]))
  const edges: GraphEdge[] = []
  const seen = new Set<string>()
  const add = (from: string, to: string) => { const k = `${from}>${to}`; if (!seen.has(k)) { seen.add(k); edges.push({ from, to }) } }
  for (const n of nodes) {
    if (n.kind === 'external') { add(focusId, n.key); continue }
    if (n.kind === 'more' || !n.id) continue
    for (const d of deps(n.id)) {
      const target = at.get(d)
      if (target && target.col === n.col + 1) add(n.key, d)
    }
  }
  return { nodes, edges, width, height, nodeWidth, nodeHeight, truncated }
}

export interface DependencyFacts {
  mostDependedOn: Array<{ id: string; count: number }>
  deepest: Array<{ id: string; depth: number; chain: string[] }>
  leafCount: number
  rootCount: number
  hasCycle: boolean
}

/** Longest chain of project components each component renders. Cycles are cut where a component would repeat. */
export function dependencyFacts(scan: ScanResult, index: ScanIndex, top = 5): DependencyFacts {
  const mostDependedOn = [...index.dependents.entries()]
    .filter(([id]) => index.byId.has(id))
    .map(([id, list]) => ({ id, count: list.length }))
    .sort((a, b) => b.count - a.count || index.byId.get(a.id)!.name.localeCompare(index.byId.get(b.id)!.name))
    .slice(0, top)

  const best = new Map<string, { depth: number; next: string | null }>()
  const onStack = new Set<string>()
  let hasCycle = false
  // Iterative depth-first walk: a long chain must not overflow the call stack
  for (const root of scan.components) {
    if (best.has(root.id)) continue
    const stack: Array<{ id: string; deps: string[]; i: number; depth: number; next: string | null }> = []
    const push = (id: string) => { onStack.add(id); stack.push({ id, deps: (index.byId.get(id)?.dependencies ?? []).filter((d) => index.byId.has(d)), i: 0, depth: 0, next: null }) }
    push(root.id)
    while (stack.length) {
      const frame = stack[stack.length - 1]
      if (frame.i < frame.deps.length) {
        const d = frame.deps[frame.i++]
        if (onStack.has(d)) { hasCycle = true; continue }
        const done = best.get(d)
        if (done) { if (done.depth + 1 > frame.depth) { frame.depth = done.depth + 1; frame.next = d } }
        else push(d)
      } else {
        stack.pop()
        onStack.delete(frame.id)
        best.set(frame.id, { depth: frame.depth, next: frame.next })
        const parent = stack[stack.length - 1]
        if (parent && frame.depth + 1 > parent.depth) { parent.depth = frame.depth + 1; parent.next = frame.id }
      }
    }
  }
  const chainOf = (id: string) => { const chain = [id]; const seen = new Set(chain); let cur = best.get(id)?.next; while (cur && !seen.has(cur)) { chain.push(cur); seen.add(cur); cur = best.get(cur)?.next } return chain }
  const deepest = [...best.entries()]
    .filter(([, v]) => v.depth > 0)
    .sort((a, b) => b[1].depth - a[1].depth || index.byId.get(a[0])!.name.localeCompare(index.byId.get(b[0])!.name))
    .slice(0, top)
    .map(([id, v]) => ({ id, depth: v.depth, chain: chainOf(id) }))
  let leafCount = 0, rootCount = 0
  for (const c of scan.components) {
    if (!c.dependencies.some((d) => index.byId.has(d))) leafCount++
    if (!(index.dependents.get(c.id)?.length)) rootCount++
  }
  return { mostDependedOn, deepest, leafCount, rootCount, hasCycle }
}

/* ───────────── Reports ───────────── */

export interface DuplicateRow { group: DuplicateGroup; members: ScannedComponent[]; missing: number; totalUsages: number }
export function duplicateRows(scan: ScanResult, index: ScanIndex, reason: DuplicateGroup['reason'] | 'all'): DuplicateRow[] {
  return scan.duplicates
    .filter((g) => reason === 'all' || g.reason === reason)
    .map((group) => {
      const members = group.components.map((id) => index.byId.get(id)).filter((c): c is ScannedComponent => !!c)
      return { group, members, missing: group.components.length - members.length, totalUsages: members.reduce((n, c) => n + c.usageCount, 0) }
    })
    .sort((a, b) => b.totalUsages - a.totalUsages || b.group.similarity - a.group.similarity || a.group.id.localeCompare(b.group.id))
}

export const percent = (ratio: number) => `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`

export function unusedCsv(scan: ScanResult, index: ScanIndex, rows: UnusedComponent[] = scan.unused): string {
  const out: Array<Array<string | number>> = [['Component', 'File', 'Line', 'Module', 'Type', 'Exported', 'Confidence', 'Reason']]
  for (const u of rows) {
    const c = index.byId.get(u.id)
    out.push([c?.name ?? u.id, c?.file ?? '', c?.line ?? '', c ? moduleName(index, c.module) : '', c ? KIND_LABEL[c.kind] : '', c ? (c.exported ? 'yes' : 'no') : '', CONFIDENCE_LABEL[u.confidence], u.reason])
  }
  return toCsv(out)
}

/* ───────────── Comparison ───────────── */

/** Latest scan and the one before it from the same source; falls back to the two most recent scans */
export function defaultComparePair(summaries: ScanSummary[], activeId?: string | null): { before: string; after: string } | null {
  if (summaries.length < 2) return null
  const key = (s: ScanSummary) => `${s.source.kind}:${s.source.label}`
  const sorted = [...summaries].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const candidates = activeId ? [sorted.find((s) => s.id === activeId), ...sorted] : sorted
  for (const after of candidates) {
    if (!after) continue
    const before = sorted.find((s) => s.id !== after.id && key(s) === key(after) && s.createdAt.localeCompare(after.createdAt) < 0)
    if (before) return { before: before.id, after: after.id }
  }
  return { before: sorted[1].id, after: sorted[0].id }
}

export function diffMarkdown(diff: ScanDiff, before: ScanSummary, after: ScanSummary): string {
  const head = (s: ScanSummary) => `${s.source.label} (${SOURCE_KIND_LABEL[s.source.kind]}), ${formatDateTime(s.createdAt)}, ${plural(s.stats.components, 'component')}, ${plural(s.stats.files, 'file')}`
  const lines: string[] = [
    '# Codebase scan comparison', '',
    `- Before: ${head(before)}`,
    `- After: ${head(after)}`, '',
    '## Summary', '',
    `- Components added: ${diff.added.length}`,
    `- Components removed: ${diff.removed.length}`,
    `- Components changed: ${diff.changed.length}`,
    `- Usage counts changed: ${diff.usageChanges.length}`,
    `- Files added: ${diff.filesAdded}`,
    `- Files removed: ${diff.filesRemoved}`,
    `- Files changed: ${diff.filesChanged}`, '',
  ]
  const section = (title: string, rows: string[]) => { lines.push(`## ${title}`, '', ...(rows.length ? rows : ['None.']), '') }
  section('Added components', diff.added.map((c) => `- \`${c.name}\` in \`${c.file}\``))
  section('Removed components', diff.removed.map((c) => `- \`${c.name}\` in \`${c.file}\``))
  section('Changed components', diff.changed.flatMap((c) => [`- \`${c.name}\` in \`${c.file}\``, ...c.changes.map((x) => `  - ${x}`)]))
  section('Usage count changes', diff.usageChanges.length ? ['| Component | Before | After | Change |', '| --- | ---: | ---: | ---: |', ...diff.usageChanges.map((u) => `| \`${u.name}\` | ${u.before} | ${u.after} | ${signed(u.after - u.before)} |`)] : [])
  return lines.join('\n')
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0')

/** Dependency or dependent tree to a depth. Each component appears once, under the first parent that reaches it. */
export interface TreeNode { id: string; children: TreeNode[] }
export function treeFrom(start: string, next: (id: string) => string[], depth: number): TreeNode[] {
  const seen = new Set([start])
  const roots: TreeNode[] = []
  let frontier: Array<{ id: string; into: TreeNode[] }> = [{ id: start, into: roots }]
  for (let d = 0; d < depth && frontier.length; d++) {
    const upcoming: Array<{ id: string; into: TreeNode[] }> = []
    for (const f of frontier) {
      for (const n of next(f.id)) {
        if (seen.has(n)) continue
        seen.add(n)
        const node: TreeNode = { id: n, children: [] }
        f.into.push(node)
        upcoming.push({ id: n, into: node.children })
      }
    }
    frontier = upcoming
  }
  return roots
}

/* ───────────── Links between the Codebase pages ───────────── */

function withQuery(base: string, params: Record<string, string | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v)
  const qs = q.toString()
  return qs ? `${base}?${qs}` : base
}
export const cbHref = {
  sources: () => '#/cb-sources',
  inventory: (p: { c?: string; m?: string; q?: string } = {}) => withQuery('#/cb-inventory', p),
  modules: (p: { m?: string } = {}) => withQuery('#/cb-modules', p),
  dependencies: (p: { c?: string } = {}) => withQuery('#/cb-dependencies', p),
  reports: (p: { tab?: 'duplicates' | 'unused' } = {}) => withQuery('#/cb-reports', p),
  compare: () => '#/cb-compare',
}

/* ───────────── Scan notes: what lowers the counts, and what does not ───────────── */

export interface ScanNote {
  id: string
  text: string
  /** What the user can do about it */
  fix?: string
  /** Files it is about, when there are several */
  files?: Array<{ path: string; reason: string }>
}

export interface ScanNotes {
  /** Things that make counts lower than in the real project */
  gaps: ScanNote[]
  /** Facts worth knowing that leave the counts as they are */
  notes: ScanNote[]
}

/** Files with nothing in them to analyse: skipping them loses nothing */
const NOTHING_TO_ANALYSE = /^(The file is empty|No <template> or <script> block was found)/

/**
 * Sorts a scan's warnings, parse errors and skipped files into gaps (counts may be low) and notes
 * (worth knowing, counts unaffected), so the scan bar only warns when the numbers are at stake.
 */
export function scanNotes(scan: Pick<ScanResult, 'files' | 'unsupported' | 'warnings'>): ScanNotes {
  const gaps: ScanNote[] = []
  const notes: ScanNote[] = []
  for (const [i, w] of scan.warnings.entries()) {
    const unresolved = /^(\d+) import sources? could not be matched/.exec(w)
    if (unresolved) {
      gaps.push({
        id: `w${i}`, text: w,
        fix: 'If these are your own packages, include their folders in the ZIP, or map the alias in jsconfig.json or tsconfig.json "paths". Aliases set only in vue.config.js, Vite or webpack configuration are not read. Imports of npm packages that are not in package.json also appear here.',
      })
    } else if (/resolved by convention/.test(w)) {
      notes.push({ id: `w${i}`, text: w, fix: 'A jsconfig.json or tsconfig.json "paths" entry makes this exact instead of assumed.' })
    } else if (/only partially analysed/.test(w)) {
      notes.push({ id: `w${i}`, text: w.replace(/; see each component's notes\.$/, '. Usage counts are not affected; each component lists what is missing.') })
    } else {
      gaps.push({ id: `w${i}`, text: w })
    }
  }
  const parseErrors = scan.files.filter((f) => f.error)
  if (parseErrors.length) gaps.push({ id: 'parse', text: `${plural(parseErrors.length, 'file')} could not be parsed, so their components and usages are missing.`, files: parseErrors.map((f) => ({ path: f.path, reason: f.error! })) })
  const empty = scan.unsupported.filter((u) => NOTHING_TO_ANALYSE.test(u.reason))
  const skipped = scan.unsupported.filter((u) => !NOTHING_TO_ANALYSE.test(u.reason))
  if (skipped.length) gaps.push({ id: 'skipped', text: `${plural(skipped.length, 'file or construct', 'files or constructs')} not analysed.`, files: skipped })
  if (empty.length) notes.push({ id: 'empty', text: `${plural(empty.length, 'file')} with nothing to analyse (empty, or no template or script) ${empty.length === 1 ? 'was' : 'were'} skipped.`, files: empty })
  return { gaps, notes }
}
