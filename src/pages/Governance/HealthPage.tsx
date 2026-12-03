import { useMemo, useState } from 'react'
import type { PageProps } from '../../App'
import type { ScannedComponent } from '../../codebase/types'
import { historyStore, setDeprecation } from '../../governance/store'
import { Badge, Button, EmptyState, Input } from '../../components/common'
import { useToast } from '../../hooks/useToast'
import { cx } from '../../utils/format'
import { ComponentLink, ComponentPicker, FilePath, GoLink, Pager } from '../Codebase/codebaseUi'
import { pageSlice, plural } from '../Codebase/helpers'
import { Bar, GovernanceGate, GovernanceHeader, Note, type ReadyContext } from './governanceUi'
import { gvHref, share } from './shared'

const HEADER = {
  title: 'Component health',
  description: 'How the product\'s components are built and used, counted from the scan in view. Every number opens the list of components it counts.',
}

type MetricId = 'total' | 'shared' | 'duplicates' | 'unused' | 'inconsistent' | 'noTokens' | 'deprecated' | 'noStyle'
interface Metric { id: MetricId; label: string; ids: string[]; note: string; tone?: 'warning' | 'danger' }
const PER_PAGE = 50

function ComponentList({ ctx, ids, onGo, empty }: { ctx: ReadyContext; ids: string[]; onGo: PageProps['onGo']; empty: string }) {
  const [page, setPage] = useState(1)
  const byId = useMemo(() => new Map(ctx.scan.components.map((c) => [c.id, c])), [ctx.scan])
  const rows = useMemo(() => ids.map((id) => byId.get(id)).filter((c): c is ScannedComponent => !!c).sort((a, b) => b.usageCount - a.usageCount || a.name.localeCompare(b.name)), [ids, byId])
  const slice = pageSlice(rows, page, PER_PAGE)
  if (!rows.length) return <p className="px-4 py-6 text-[12.5px] text-ink-2">{empty}</p>
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[12.5px]">
          <thead className="border-b border-line text-[11.5px] text-ink-3">
            <tr><th scope="col" className="px-4 py-2 font-medium">Component</th><th scope="col" className="px-4 py-2 font-medium">File</th><th scope="col" className="px-4 py-2 text-right font-medium">Usages</th><th scope="col" className="px-4 py-2 text-right font-medium">Modules</th><th scope="col" className="px-4 py-2 font-medium">Drift</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {slice.items.map((c) => {
              const drift = ctx.g.drift!.findings.filter((f) => f.componentId === c.id)
              const confirmed = drift.filter((f) => f.certainty === 'confirmed').length
              return (
                <tr key={c.id}>
                  <td className="px-4 py-2"><ComponentLink component={c} onGo={onGo} />{c.deprecated && <span className="ml-2"><Badge tone="warning">Deprecated</Badge></span>}</td>
                  <td className="max-w-[320px] px-4 py-2"><FilePath path={c.file} line={c.line} /></td>
                  <td className="tabular px-4 py-2 text-right">{c.usageCount.toLocaleString()}</td>
                  <td className="tabular px-4 py-2 text-right">{c.modules.length}</td>
                  <td className="px-4 py-2">{drift.length ? <GoLink href={gvHref.drift({ c: c.id })} onGo={onGo}>{confirmed ? `${confirmed} confirmed` : ''}{confirmed && drift.length - confirmed ? ', ' : ''}{drift.length - confirmed ? `${drift.length - confirmed} possible` : ''}</GoLink> : <span className="text-ink-3">None</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Pager {...slice} total={rows.length} noun="Components" onPage={setPage} />
    </>
  )
}

/** Mark components deprecated here when the code has no @deprecated tag; the mark is a governance record, not a code change */
function DeprecationPanel({ ctx, onGo }: { ctx: ReadyContext; onGo: PageProps['onGo'] }) {
  const { toast } = useToast()
  const [id, setId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const byId = new Map(ctx.scan.components.map((c) => [c.id, c]))
  const marks = Object.entries(ctx.deprecations)
  const candidates = ctx.scan.components.filter((c) => !c.deprecated && !Object.hasOwn(ctx.deprecations, c.id))
  const mark = () => {
    const c = id ? byId.get(id) : undefined
    if (!c) return
    const r = setDeprecation(ctx.source, c.id, { note: note.trim(), at: new Date().toISOString() })
    if (!r.ok) { toast({ title: 'Not marked', description: r.message, variant: 'error' }); return }
    historyStore.append({ kind: 'deprecation', title: `Marked ${c.name} deprecated`, detail: note.trim() || undefined, systemId: ctx.ds.id, source: ctx.source })
    setId(null); setNote('')
  }
  const unmark = (cid: string) => {
    const r = setDeprecation(ctx.source, cid, null)
    if (r.ok) historyStore.append({ kind: 'deprecation', title: `Removed the deprecation mark from ${byId.get(cid)?.name ?? cid}`, systemId: ctx.ds.id, source: ctx.source })
  }
  return (
    <div className="border-b border-line px-4 py-3">
      <p className="text-[12px] text-ink-2">Components with <code className="font-mono text-[11px]">@deprecated</code> in a JSDoc comment are found by the scan. Mark others here; the mark is kept for this project and appears in reports and versions. Code is not changed.</p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <ComponentPicker className="min-w-0 flex-1 basis-[240px]" components={candidates} value={id} onChange={setId} label="Component to mark" />
        <Input inputSize="sm" className="min-w-0 flex-1 basis-[200px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Use instead (optional)" aria-label="Deprecation note" />
        <Button size="sm" disabled={!id} onClick={mark}>Mark deprecated</Button>
      </div>
      {marks.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2 text-[12px]">
          {marks.map(([cid, m]) => { const c = byId.get(cid); return (
            <li key={cid} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 py-0.5 pl-2.5 pr-1">
              {c ? <ComponentLink component={c} onGo={onGo} /> : <span className="text-ink-3">{cid}</span>}{m.note && <span className="text-ink-3">· {m.note}</span>}
              <Button size="xs" variant="ghost" onClick={() => unmark(cid)} aria-label={`Remove the deprecation mark from ${c?.name ?? cid}`}>Remove</Button>
            </li>
          ) })}
        </ul>
      )}
    </div>
  )
}

function Body({ ctx, onGo }: { ctx: ReadyContext; onGo: PageProps['onGo'] }) {
  const h = ctx.g.health!
  const [metric, setMetric] = useState<MetricId>('duplicates')
  const metrics: Metric[] = [
    { id: 'total', label: 'Components', ids: ctx.scan.components.map((c) => c.id), note: 'Found in the scanned code' },
    { id: 'shared', label: 'Shared', ids: h.shared, note: 'Used in two or more modules' },
    { id: 'duplicates', label: 'Possible duplicates', ids: h.duplicates, note: 'In a duplicate group found by the scan', tone: h.duplicates.length ? 'warning' : undefined },
    { id: 'unused', label: 'Unused', ids: [...h.unused.certain, ...h.unused.likely], note: `${h.unused.certain.length} with no usage found, ${h.unused.likely.length} exported and maybe used elsewhere` },
    { id: 'inconsistent', label: 'Inconsistent variants', ids: h.inconsistentVariants, note: 'Name or spell a variant differently from others of their kind', tone: h.inconsistentVariants.length ? 'warning' : undefined },
    { id: 'noTokens', label: 'No token references', ids: h.withoutTokens, note: 'Styled only with literal values', tone: h.withoutTokens.length ? 'warning' : undefined },
    { id: 'deprecated', label: 'Deprecated', ids: h.deprecated, note: h.deprecated.length ? `${h.deprecatedInUse.length} still used` : '@deprecated in code or marked here', tone: h.deprecatedInUse.length ? 'danger' : undefined },
    { id: 'noStyle', label: 'No style information', ids: h.noStyleInfo, note: 'The scan could not read how these are styled' },
  ]
  const current = metrics.find((m) => m.id === metric)!
  const byId = new Map(ctx.scan.components.map((c) => [c.id, c]))
  const maxModule = Math.max(1, ...h.modules.map((m) => m.confirmed + m.possible))
  const summary = ctx.g.drift!.summary

  return (
    <>
      <section aria-labelledby="gv-shares" className="mb-6 grid gap-3 md:grid-cols-2">
        <h2 id="gv-shares" className="sr-only">Consistency and token adoption</h2>
        <div className="rounded-card border border-line bg-surface px-5 py-4">
          <p className="text-[12px] font-medium text-ink-3">Consistency with the design system</p>
          <p className="tabular mt-0.5 text-[28px] font-semibold leading-9 tracking-[-0.02em] text-ink">{share(h.consistency)}</p>
          <Bar value={h.consistency ?? 0} label={`Consistency ${share(h.consistency)}`} />
          <p className="mt-2 text-[12px] leading-[1.5] text-ink-2">
            Of {plural(summary.approved + summary.tokenised + summary.confirmed + summary.possible, 'style value')} the scan could judge, {plural(summary.approved + summary.tokenised, 'is', 'are')} approved or written through a token. {summary.confirmed.toLocaleString()} confirmed and {summary.possible.toLocaleString()} possible drift.
            {summary.skipped > 0 && ` ${plural(summary.skipped, 'value')} could not be judged (relative units, unresolved variables).`}
          </p>
        </div>
        <div className="rounded-card border border-line bg-surface px-5 py-4">
          <p className="text-[12px] font-medium text-ink-3">Token adoption</p>
          <p className="tabular mt-0.5 text-[28px] font-semibold leading-9 tracking-[-0.02em] text-ink">{share(h.tokenAdoption)}</p>
          <Bar value={h.tokenAdoption ?? 0} label={`Token adoption ${share(h.tokenAdoption)}`} />
          <p className="mt-2 text-[12px] leading-[1.5] text-ink-2">
            Style values written through a variable or theme utility, out of every style value found. {ctx.g.tokens!.summary.mappable.toLocaleString()} hard-coded values already have a token with the same value. <GoLink href={gvHref.tokens({ tab: 'hardcoded' })} onGo={onGo}>See them</GoLink>
          </p>
        </div>
      </section>

      <section aria-labelledby="gv-metrics" className="mb-6">
        <h2 id="gv-metrics" className="mb-2 text-[14px] font-semibold text-ink">Components</h2>
        <div role="group" aria-label="Choose a count to list its components" className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(180px, 100%), 1fr))' }}>
          {metrics.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={metric === m.id}
              onClick={() => setMetric(m.id)}
              className={cx('rounded-card border bg-surface px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600', metric === m.id ? 'border-accent-500 ring-1 ring-accent-500' : 'border-line hover:border-line-strong')}
            >
              <span className="block text-[11.5px] font-medium text-ink-3">{m.label}</span>
              <span className={cx('tabular block text-[20px] font-semibold leading-7', m.tone === 'danger' ? 'text-red-700' : m.tone === 'warning' ? 'text-amber-800' : 'text-ink')}>{m.ids.length.toLocaleString()}</span>
              <span className="block text-[11.5px] leading-[1.4] text-ink-3">{m.note}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 rounded-card border border-line bg-surface shadow-card">
          <h3 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink" aria-live="polite">{current.label} <span className="tabular font-normal text-ink-3">{current.ids.length.toLocaleString()}</span></h3>
          {metric === 'deprecated' && <DeprecationPanel ctx={ctx} onGo={onGo} />}
          <ComponentList key={metric} ctx={ctx} ids={current.ids} onGo={onGo} empty={`No components in this list for the scan in view.`} />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="gv-attention" className="rounded-card border border-line bg-surface shadow-card">
          <h2 id="gv-attention" className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Needs attention first</h2>
          {h.attention.length ? (
            <ol className="divide-y divide-line">
              {h.attention.map((a) => {
                const c = byId.get(a.id)
                if (!c) return null
                return (
                  <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2 text-[12.5px]">
                    <span className="min-w-0"><ComponentLink component={c} onGo={onGo} /> <span className="tabular text-ink-3">· {plural(c.usageCount, 'usage')}</span></span>
                    <span className="text-ink-2">{a.reasons.join(' · ')}</span>
                  </li>
                )
              })}
            </ol>
          ) : <p className="px-4 py-6 text-[12.5px] text-ink-2">Nothing stands out: no confirmed drift, duplicates, untokenised or deprecated-in-use components.</p>}
          <p className="border-t border-line px-4 py-2 text-[11.5px] text-ink-3">Ordered by how many problems a component has, weighted by how often it is used.</p>
        </section>
        <section aria-labelledby="gv-modules" className="rounded-card border border-line bg-surface shadow-card">
          <h2 id="gv-modules" className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Drift by module</h2>
          {h.modules.length ? (
            <table className="w-full text-left text-[12.5px]">
              <thead className="text-[11.5px] text-ink-3"><tr><th scope="col" className="px-4 py-2 font-medium">Module</th><th scope="col" className="px-4 py-2 text-right font-medium">Components</th><th scope="col" className="px-4 py-2 text-right font-medium">Confirmed</th><th scope="col" className="px-4 py-2 text-right font-medium">Possible</th><th scope="col" className="w-[30%] px-4 py-2"><span className="sr-only">Share</span></th></tr></thead>
              <tbody className="divide-y divide-line">
                {h.modules.slice(0, 20).map((m) => (
                  <tr key={m.id}>
                    <th scope="row" className="px-4 py-2 font-medium text-ink">{m.name}</th>
                    <td className="tabular px-4 py-2 text-right">{m.components}</td>
                    <td className="tabular px-4 py-2 text-right">{m.confirmed}</td>
                    <td className="tabular px-4 py-2 text-right">{m.possible}</td>
                    <td className="px-4 py-2"><Bar value={(m.confirmed + m.possible) / maxModule} tone={m.confirmed ? 'danger' : 'warning'} label={`${m.confirmed + m.possible} findings`} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="px-4 py-6 text-[12.5px] text-ink-2">No component drift in any module.</p>}
          {h.modules.length > 20 && <p className="border-t border-line px-4 py-2 text-[11.5px] text-ink-3">Showing the 20 modules with the most drift of {h.modules.length}.</p>}
        </section>
      </div>
    </>
  )
}

export default function HealthPage({ onNavigate, onGo }: PageProps) {
  return (
    <GovernanceGate header={HEADER} onNavigate={onNavigate}>
      {(ctx) => (
        <>
          <GovernanceHeader header={HEADER} ctx={ctx} onGo={onGo} summaries={ctx.summaries} />
          {ctx.scan.components.length ? <Body ctx={ctx} onGo={onGo} /> : <EmptyState title="This scan found no components" description="There is nothing to measure. Check the scan's warnings, or scan another project." />}
          <div className="mt-6"><Note>Counts come from static analysis of the scanned files. Components used only from code outside the scan, or rendered dynamically, can show as unused; styles from libraries, CSS-in-JS themes and tailwind.config are not read.</Note></div>
        </>
      )}
    </GovernanceGate>
  )
}
