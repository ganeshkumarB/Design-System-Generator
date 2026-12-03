import { useEffect, useMemo, useRef, useState } from 'react'
import type { PageProps } from '../../App'
import type { ScannedComponent } from '../../codebase/types'
import { Badge, Card, EmptyState, PageHeader, SegmentedControl } from '../../components/common'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { ComponentPicker, GoLink, ScanBar, ScanGate, type HeaderText } from './codebaseUi'
import { GRAPH, cbHref, dependencyFacts, layoutGraph, middleTruncate, plural, treeFrom, type GraphNode, type ScanIndex, type TreeNode } from './helpers'
import type { CodebaseContext } from './useCodebase'

const HEADER: HeaderText = {
  title: 'Dependencies',
  description: 'What a component renders and what renders it, read from the import and JSX structure of the scanned code.',
}
const CAP_STEP = 8
type Depth = '1' | '2' | '3'
type Ctx = CodebaseContext & { onGo: PageProps['onGo'] }

/* ───────────── Graph ───────────── */

const NODE_STYLE: Record<GraphNode['kind'], { rect: string; label: string; dash?: string }> = {
  focus: { rect: 'fill-accent-100 stroke-accent-600', label: 'fill-accent-800' },
  component: { rect: 'fill-surface stroke-line-strong', label: 'fill-ink' },
  external: { rect: 'fill-surface-2 stroke-ink-3', label: 'fill-ink-2', dash: '4 3' },
  more: { rect: 'fill-surface-2 stroke-line-strong', label: 'fill-ink-2', dash: '2 3' },
}

function Graph({ focus, index, depth, cap, onFocusNode, onMore }: { focus: ScannedComponent; index: ScanIndex; depth: number; cap: number; onFocusNode: (id: string) => void; onMore: () => void }) {
  const layout = useMemo(() => layoutGraph(focus.id, index, { depth, cap }), [focus, index, depth, cap])
  const [ringed, setRinged] = useState<string | null>(null)
  const focusRef = useRef<SVGGElement>(null)
  const moveFocus = useRef(false)
  // After choosing a node the old node is gone; put keyboard focus on the new centre instead of losing it
  useEffect(() => { if (moveFocus.current) { moveFocus.current = false; focusRef.current?.focus() } }, [focus.id])

  const at = useMemo(() => new Map(layout.nodes.map((n) => [n.key, n])), [layout])
  const { nodeWidth: w, nodeHeight: h } = GRAPH
  const activate = (n: GraphNode) => {
    if (n.kind === 'component' && n.id) { moveFocus.current = true; onFocusNode(n.id) }
    else if (n.kind === 'more') onMore()
  }
  const hasLeft = layout.nodes.some((n) => n.col < 0)
  const hasRight = layout.nodes.some((n) => n.col > 0)

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-line px-5 py-2.5 text-[12px] text-ink-2">
        <span>Components that render it{hasLeft ? '' : ' (none)'}</span>
        <span aria-hidden>→</span>
        <span className="font-semibold text-accent-800">{focus.name}</span>
        <span aria-hidden>→</span>
        <span>Components it renders{hasRight ? '' : ' (none)'}</span>
        <span className="ml-auto flex items-center gap-1.5"><svg width="22" height="12" aria-hidden><rect x="1" y="1" width="20" height="10" rx="3" className="fill-surface-2 stroke-ink-3" strokeDasharray="4 3" /></svg>From a package</span>
      </div>
      <div className="scrollbar-thin overflow-x-auto p-3" tabIndex={-1}>
        <svg
          role="group"
          aria-label={`Dependency graph centred on ${focus.name}. Arrows point from a component to what it renders.`}
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="mx-auto block"
        >
          <defs>
            <marker id="cb-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 0 8 4 0 8z" className="fill-ink-3" />
            </marker>
          </defs>
          <g aria-hidden fill="none">
            {layout.edges.map((e) => {
              const a = at.get(e.from), b = at.get(e.to)
              if (!a || !b) return null
              const x1 = a.x + w, y1 = a.y + h / 2, x2 = b.x - 2, y2 = b.y + h / 2
              const mid = (x1 + x2) / 2
              const touchesFocus = a.kind === 'focus' || b.kind === 'focus'
              return <path key={`${e.from}>${e.to}`} d={`M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`} className={touchesFocus ? 'stroke-ink-3' : 'stroke-line-strong'} strokeWidth={touchesFocus ? 1.25 : 1} markerEnd="url(#cb-arrow)" />
            })}
          </g>
          {layout.nodes.map((n) => {
            const style = NODE_STYLE[n.kind]
            const interactive = n.kind === 'component' || n.kind === 'more'
            const sub = n.kind === 'more' ? 'Show more in this column' : n.sub ? middleTruncate(n.kind === 'external' ? n.sub : n.sub.split('/').slice(-2).join('/'), 26) : ''
            const name = n.kind === 'focus' ? `${n.label}, centre of the graph` : n.kind === 'external' ? `${n.label}, from package ${n.sub}` : n.kind === 'more' ? `${n.hidden} more not shown. Show more in this column` : `${n.label}, ${n.sub}. Centre the graph on it`
            return (
              <g
                key={n.key}
                ref={n.kind === 'focus' ? focusRef : undefined}
                transform={`translate(${n.x} ${n.y})`}
                role={interactive ? 'button' : 'img'}
                aria-label={name}
                aria-current={n.kind === 'focus' ? 'true' : undefined}
                tabIndex={interactive ? 0 : n.kind === 'focus' ? -1 : undefined}
                onClick={interactive ? () => activate(n) : undefined}
                onKeyDown={interactive ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(n) } } : undefined}
                onFocus={() => setRinged(n.key)}
                onBlur={() => setRinged((k) => (k === n.key ? null : k))}
                style={{ outline: 'none', cursor: interactive ? 'pointer' : 'default' }}
                className="group"
              >
                <title>{n.kind === 'more' ? `${n.hidden} more not shown` : `${n.label}${n.sub ? `\n${n.sub}` : ''}`}</title>
                {ringed === n.key && <rect x={-3} y={-3} width={w + 6} height={h + 6} rx={11} fill="none" className="stroke-accent-600" strokeWidth={2} />}
                <rect width={w} height={h} rx={8} className={`${style.rect} ${interactive ? 'group-hover:stroke-accent-500' : ''}`} strokeWidth={n.kind === 'focus' ? 1.5 : 1} strokeDasharray={style.dash} />
                <text x={10} y={sub ? 16 : 24} className={`${style.label} text-[12px] font-semibold`}>{middleTruncate(n.label, 22)}</text>
                {sub && <text x={10} y={30} className="fill-ink-3 font-mono text-[10px]">{sub}</text>}
              </g>
            )
          })}
        </svg>
      </div>
      {layout.truncated && <p className="border-t border-line px-5 py-2 text-[12px] text-ink-2">Columns show up to {cap} nodes, most used first. Select a "+n more" node to show more, or use the full list below.</p>}
    </div>
  )
}

/* ───────────── List alternative ───────────── */

function Tree({ nodes, index, onPick, level = 1 }: { nodes: TreeNode[]; index: ScanIndex; onPick: (id: string) => void; level?: number }) {
  return (
    <ul className={level === 1 ? 'space-y-1' : 'ml-3 mt-1 space-y-1 border-l border-line pl-3'}>
      {nodes.map((n) => {
        const c = index.byId.get(n.id)
        if (!c) return null
        return (
          <li key={n.id} className="text-[12.5px]">
            <button type="button" onClick={() => onPick(n.id)} title={`Centre the graph on ${c.name}`} className="rounded-[4px] text-left font-medium text-accent-700 underline decoration-accent-300 underline-offset-2 hover:text-accent-800">{c.name}</button>
            <span className="ml-2 font-mono text-[11px] text-ink-3 [overflow-wrap:anywhere]">{c.file}</span>
            {n.children.length > 0 && <Tree nodes={n.children} index={index} onPick={onPick} level={level + 1} />}
          </li>
        )
      })}
    </ul>
  )
}

function countTree(nodes: TreeNode[]): number { return nodes.reduce((n, x) => n + 1 + countTree(x.children), 0) }

/* ───────────── Page ───────────── */

function DependenciesBody({ scan, index, summaries, onGo }: Ctx) {
  const facts = useMemo(() => dependencyFacts(scan, index), [scan, index])
  const [focusId, setFocusId] = useState<string | null>(() => {
    const linked = readQueryParamOnce('c')
    if (linked && index.byId.has(linked)) return linked
    return scan.components.reduce<ScannedComponent | null>((best, c) => (!best || c.usageCount > best.usageCount ? c : best), null)?.id ?? null
  })
  const [depth, setDepth] = useState<Depth>('2')
  const [cap, setCap] = useState(CAP_STEP)
  const focus = focusId ? index.byId.get(focusId) ?? null : null
  const pick = (id: string) => { setFocusId(id); setCap(CAP_STEP) }

  const trees = useMemo(() => {
    if (!focus) return null
    const known = (ids: string[]) => ids.filter((id) => index.byId.has(id))
    return {
      renders: treeFrom(focus.id, (id) => known(index.byId.get(id)?.dependencies ?? []), Number(depth)),
      renderedBy: treeFrom(focus.id, (id) => known(index.dependents.get(id) ?? []), Number(depth)),
    }
  }, [focus, index, depth])
  const name = (id: string) => index.byId.get(id)?.name ?? id

  if (scan.components.length === 0) return (<><PageHeader {...HEADER} /><ScanBar scan={scan} summaries={summaries} /><EmptyState title="No components in this scan" description="There is nothing to draw a dependency graph for." /></>)

  return (
    <>
      <PageHeader {...HEADER} />
      <ScanBar scan={scan} summaries={summaries} />

      <section aria-labelledby="cb-dep-facts" className="mb-5">
        <h2 id="cb-dep-facts" className="sr-only">Dependency facts for the whole scan</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Most depended on" description="Rendered by the most other components.">
            {facts.mostDependedOn.length === 0 ? <p className="text-[12.5px] text-ink-2">No component renders another component in this scan.</p> : (
              <ol className="space-y-1.5">
                {facts.mostDependedOn.map((m) => (
                  <li key={m.id} className="flex items-baseline justify-between gap-3 text-[12.5px]">
                    <button type="button" onClick={() => pick(m.id)} className="min-w-0 truncate rounded-[4px] text-left font-medium text-accent-700 underline decoration-accent-300 underline-offset-2 hover:text-accent-800">{name(m.id)}</button>
                    <span className="tabular shrink-0 text-ink-2">{plural(m.count, 'component')}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Card title="Deepest chains" description="Longest run of components rendering components.">
            {facts.deepest.length === 0 ? <p className="text-[12.5px] text-ink-2">No chains: no component renders another one.</p> : (
              <ol className="space-y-2">
                {facts.deepest.slice(0, 3).map((d) => (
                  <li key={d.id} className="text-[12.5px]">
                    <span className="flex items-baseline justify-between gap-3">
                      <button type="button" onClick={() => pick(d.id)} className="min-w-0 truncate rounded-[4px] text-left font-medium text-accent-700 underline decoration-accent-300 underline-offset-2 hover:text-accent-800">{name(d.id)}</button>
                      <span className="tabular shrink-0 text-ink-2">{plural(d.depth, 'level')} deep</span>
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-[1.5] text-ink-3 [overflow-wrap:anywhere]">{d.chain.map(name).join(' → ')}</span>
                  </li>
                ))}
              </ol>
            )}
            {facts.hasCycle && <p className="mt-3 border-t border-line pt-2 text-[12px] text-ink-2"><Badge tone="warning" className="mr-1.5">Cycle found</Badge>Some components render each other in a loop. Chains are cut where a component would repeat.</p>}
          </Card>
          <Card title="Ends of the graph" description="Counted across every component in the scan.">
            <dl className="space-y-2 text-[12.5px]">
              <div className="flex items-baseline justify-between gap-3"><dt className="text-ink-2">Leaf components, rendering no other project component</dt><dd className="tabular shrink-0 font-semibold text-ink">{facts.leafCount.toLocaleString()}</dd></div>
              <div className="flex items-baseline justify-between gap-3"><dt className="text-ink-2">Components no other component renders</dt><dd className="tabular shrink-0 font-semibold text-ink">{facts.rootCount.toLocaleString()}</dd></div>
              <div className="flex items-baseline justify-between gap-3"><dt className="text-ink-2">Components in the scan</dt><dd className="tabular shrink-0 font-semibold text-ink">{scan.components.length.toLocaleString()}</dd></div>
            </dl>
          </Card>
        </div>
      </section>

      <div className="mb-4 flex flex-wrap items-end gap-x-5 gap-y-3">
        <ComponentPicker components={scan.components} value={focusId} onChange={pick} label="Component" className="w-full sm:w-[340px]" />
        <div className="pb-0.5">
          <p aria-hidden className="mb-1.5 text-[12.5px] font-medium text-ink-2">Levels shown</p>
          <SegmentedControl<Depth> ariaLabel="Levels shown on each side" value={depth} onChange={(d) => { setDepth(d); setCap(CAP_STEP) }} options={[{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]} />
        </div>
        {focus && <GoLink href={cbHref.inventory({ c: focus.id })} onGo={onGo} className="pb-2 text-[12.5px] font-medium">Open {focus.name} in the inventory</GoLink>}
      </div>

      {!focus || !trees ? <EmptyState title="Choose a component" description="Its dependencies and dependents are drawn here." /> : (
        <>
          <Card padded={false} className="mb-4 overflow-hidden" title={`Graph for ${focus.name}`} description="Select a node to centre the graph on it. Each component appears once, at its nearest level.">
            <Graph focus={focus} index={index} depth={Number(depth)} cap={cap} onFocusNode={pick} onMore={() => setCap((c) => c + CAP_STEP)} />
          </Card>

          <Card title="Same information as a list" description={`Everything within ${plural(Number(depth), 'level')} of ${focus.name}, without the per-column limit of the graph.`}>
            <div className="grid gap-6 md:grid-cols-3">
              <section aria-labelledby="cb-dep-by" className="min-w-0">
                <h3 id="cb-dep-by" className="mb-2 text-[12.5px] font-semibold text-ink">Rendered by <span className="tabular font-normal text-ink-3">{countTree(trees.renderedBy)}</span></h3>
                {trees.renderedBy.length === 0 ? <p className="text-[12.5px] text-ink-2">No component in this scan renders {focus.name}.</p> : <Tree nodes={trees.renderedBy} index={index} onPick={pick} />}
              </section>
              <section aria-labelledby="cb-dep-on" className="min-w-0">
                <h3 id="cb-dep-on" className="mb-2 text-[12.5px] font-semibold text-ink">Renders <span className="tabular font-normal text-ink-3">{countTree(trees.renders)}</span></h3>
                {trees.renders.length === 0 ? <p className="text-[12.5px] text-ink-2">{focus.name} renders no other project component.</p> : <Tree nodes={trees.renders} index={index} onPick={pick} />}
              </section>
              <section aria-labelledby="cb-dep-ext" className="min-w-0">
                <h3 id="cb-dep-ext" className="mb-2 text-[12.5px] font-semibold text-ink">From packages <span className="tabular font-normal text-ink-3">{focus.externalDependencies.length}</span></h3>
                {focus.externalDependencies.length === 0 ? <p className="text-[12.5px] text-ink-2">{focus.name} renders no package components directly.</p> : (
                  <ul className="space-y-1 text-[12.5px]">
                    {focus.externalDependencies.map((e) => <li key={`${e.from}:${e.name}`}><span className="font-medium text-ink">{e.name}</span><span className="ml-2 font-mono text-[11px] text-ink-3 [overflow-wrap:anywhere]">{e.from}</span></li>)}
                  </ul>
                )}
              </section>
            </div>
          </Card>
        </>
      )}
    </>
  )
}

export default function DependenciesPage({ onNavigate, onGo }: PageProps) {
  return <ScanGate header={HEADER} onNavigate={onNavigate}>{(ctx) => <DependenciesBody key={ctx.scan.id} {...ctx} onGo={onGo} />}</ScanGate>
}
