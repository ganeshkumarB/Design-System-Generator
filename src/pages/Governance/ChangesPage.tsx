import { useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, Download, FolderSearch, Loader2 } from 'lucide-react'
import type { PageProps } from '../../App'
import { codebaseStore, useScans } from '../../codebase/store'
import type { ScanResult } from '../../codebase/types'
import { analyzeGovernance } from '../../governance/analyze'
import { driftDelta, repositoryChanges, type RepositoryChanges } from '../../governance/changes'
import type { DriftFinding } from '../../governance/drift'
import { DRIFT_LABEL } from '../../governance/drift'
import { Badge, Button, EmptyState, Field, PageHeader, Select } from '../../components/common'
import { downloadText } from '../../utils/download'
import { Fact, FilePath } from '../Codebase/codebaseUi'
import { CB_ROUTE } from '../Codebase/routes'
import { defaultComparePair, fileStem, formatDateTime, plural, scanOptionLabel } from '../Codebase/helpers'
import { CertaintyBadge, Note, StandardLine, ValueText } from './governanceUi'
import { useGovernance, type GovernanceContext } from './useGovernance'

const HEADER = {
  title: 'Repository changes',
  description: 'What changed in the product between two scans: components added, removed and modified, dependencies, token definitions and references, and drift introduced or resolved.',
}
type Loaded = { key: string; before: ScanResult; after: ScanResult } | { key: string; error: string }

function changesMarkdown(r: RepositoryChanges, before: ScanResult, after: ScanResult, delta: { introduced: DriftFinding[]; resolved: DriftFinding[] }): string {
  const L = [`# Repository changes`, '', `From ${before.source.label} scanned ${before.createdAt} to ${after.source.label} scanned ${after.createdAt}.`, '']
  const d = r.diff
  L.push('## Components', '', `${d.added.length} added, ${d.removed.length} removed, ${d.changed.length} modified. Files: ${d.filesAdded} added, ${d.filesRemoved} removed, ${d.filesChanged} changed.`, '')
  for (const c of d.added) L.push(`- Added ${c.name} (${c.file}:${c.line})`)
  for (const c of d.removed) L.push(`- Removed ${c.name} (${c.file}:${c.line})`)
  for (const c of d.changed) L.push(`- Modified ${c.name} (${c.file}): ${c.changes.join('; ')}`)
  L.push('', '## Dependencies', '')
  if (!r.dependenciesAvailable) L.push('One of the scans predates dependency recording.')
  else if (!r.dependencies.length) L.push('No dependency changed.')
  for (const p of r.dependencies) L.push(`- ${p.kind} ${p.name}${p.dev ? ' (dev)' : ''}${p.before ? ` ${p.before}` : ''}${p.after ? ` → ${p.after}` : ''}`)
  L.push('', '## Token definitions', '')
  if (!r.tokenDefinitionsAvailable) L.push('One of the scans predates token recording.')
  for (const t of r.tokenDefinitions) L.push(`- ${t.kind} ${t.name}${t.before ? ` ${t.before}` : ''}${t.after ? ` → ${t.after}` : ''} (${t.file}${t.line ? `:${t.line}` : ''})`)
  L.push('', '## Token references', '')
  for (const t of r.tokenReferences) L.push(`- ${t.name} (${t.file}): ${[...t.added.map((x) => `+${x}`), ...t.removed.map((x) => `−${x}`)].join(', ')}`)
  L.push('', '## Drift', '', `${delta.introduced.length} introduced, ${delta.resolved.length} resolved.`, '')
  for (const f of delta.introduced) L.push(`- Introduced (${f.certainty}) ${f.name}: ${f.detail}`)
  for (const f of delta.resolved) L.push(`- Resolved ${f.name}: ${f.original}`)
  L.push('', '_Found by comparing two saved scans. No webhook or schedule watches the repository._', '')
  return L.join('\n')
}

function Result({ ctx, before, after }: { ctx: GovernanceContext; before: ScanResult; after: ScanResult }) {
  const r = useMemo(() => repositoryChanges(before, after), [before, after])
  const delta = useMemo(() => {
    const a = analyzeGovernance({ scan: before, ds: ctx.ds, theme: ctx.theme, rules: ctx.rules })
    const b = analyzeGovernance({ scan: after, ds: ctx.ds, theme: ctx.theme, rules: ctx.rules })
    return driftDelta(a.drift!, b.drift!)
  }, [before, after, ctx.ds, ctx.theme, ctx.rules])
  const d = r.diff
  const nothing = !d.added.length && !d.removed.length && !d.changed.length && !r.dependencies.length && !r.tokenDefinitions.length && !r.tokenReferences.length && !delta.introduced.length && !delta.resolved.length
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-ink-2">{after.stats.cachedFiles > 0 ? `The later scan reused ${plural(after.stats.cachedFiles, 'unchanged file')} from the previous scan's cache and parsed ${(after.stats.parsedFiles - after.stats.cachedFiles).toLocaleString()} again.` : 'The later scan parsed every file; no cache from an earlier scan of this source was available.'}</p>
        <Button size="sm" icon={<Download size={13} aria-hidden />} onClick={() => downloadText(`${fileStem(after.source.label)}-changes.md`, changesMarkdown(r, before, after, delta), 'text/markdown')}>Export Markdown</Button>
      </div>
      <dl className="mb-4 grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(150px, 100%), 1fr))' }}>
        <Fact label="New components" value={d.added.length.toLocaleString()} />
        <Fact label="Removed" value={d.removed.length.toLocaleString()} />
        <Fact label="Modified" value={d.changed.length.toLocaleString()} />
        <Fact label="Files changed" value={(d.filesAdded + d.filesRemoved + d.filesChanged).toLocaleString()} note={`${d.filesAdded} added, ${d.filesRemoved} removed`} />
        <Fact label="Dependencies" value={r.dependenciesAvailable ? r.dependencies.length.toLocaleString() : '–'} note={r.dependenciesAvailable ? 'Added, removed or changed' : 'Needs two new scans'} />
        <Fact label="Drift introduced" value={delta.introduced.length.toLocaleString()} note={`${delta.resolved.length} resolved`} />
      </dl>
      {nothing ? <EmptyState title="Nothing changed" description="The two scans have the same components, dependencies, tokens and drift." /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-card border border-line bg-surface shadow-card lg:col-span-2">
            <h2 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Components</h2>
            {d.added.length + d.removed.length + d.changed.length ? (
              <ul className="scrollbar-thin max-h-[420px] divide-y divide-line overflow-y-auto text-[12.5px]">
                {d.added.map((c) => <li key={`a${c.id}`} className="px-4 py-2"><Badge tone="success">New</Badge> <span className="font-medium text-ink">{c.name}</span> <FilePath path={c.file} line={c.line} max={56} /></li>)}
                {d.removed.map((c) => <li key={`r${c.id}`} className="px-4 py-2"><Badge tone="danger">Removed</Badge> <span className="font-medium text-ink">{c.name}</span> <FilePath path={c.file} line={c.line} max={56} /></li>)}
                {d.changed.map((c) => <li key={`c${c.id}`} className="px-4 py-2"><Badge tone="info">Modified</Badge> <span className="font-medium text-ink">{c.name}</span> <span className="text-ink-2">{c.changes.join('; ')}</span></li>)}
              </ul>
            ) : <p className="px-4 py-4 text-[12.5px] text-ink-2">No component was added, removed or modified.</p>}
          </section>
          <section className="rounded-card border border-line bg-surface shadow-card">
            <h2 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Dependencies</h2>
            {!r.dependenciesAvailable ? <p className="px-4 py-4 text-[12.5px] text-ink-2">One of the scans was made before dependencies were recorded. Scan again to compare them.</p>
              : r.dependencies.length ? <ul className="divide-y divide-line text-[12.5px]">{r.dependencies.map((p) => <li key={`${p.name}${p.dev}`} className="px-4 py-2"><Badge tone={p.kind === 'added' ? 'success' : p.kind === 'removed' ? 'danger' : 'info'}>{p.kind}</Badge> <span className="font-mono text-[11.5px] text-ink">{p.name}</span>{p.dev && <span className="text-ink-3"> dev</span>} <span className="font-mono text-[11px] text-ink-2">{p.before}{p.before && p.after ? ' → ' : ''}{p.after}</span></li>)}</ul>
              : <p className="px-4 py-4 text-[12.5px] text-ink-2">No dependency in package.json changed.</p>}
          </section>
          <section className="rounded-card border border-line bg-surface shadow-card">
            <h2 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Tokens</h2>
            {!r.tokenDefinitionsAvailable && <p className="px-4 pt-3 text-[12.5px] text-ink-2">One of the scans predates token recording, so definitions are not compared.</p>}
            {r.tokenDefinitions.length + r.tokenReferences.length ? (
              <ul className="scrollbar-thin max-h-[360px] divide-y divide-line overflow-y-auto text-[12.5px]">
                {r.tokenDefinitions.map((t) => <li key={`d${t.name}${t.file}`} className="px-4 py-2"><Badge tone={t.kind === 'added' ? 'success' : t.kind === 'removed' ? 'danger' : 'info'}>{t.kind}</Badge> <span className="font-mono text-[11.5px] text-ink">{t.name}</span> {t.before && <ValueText value={t.before} />}{t.before && t.after && ' → '}{t.after && <ValueText value={t.after} />}</li>)}
                {r.tokenReferences.map((t) => <li key={`r${t.componentId}`} className="px-4 py-2"><Badge>References</Badge> <span className="font-medium text-ink">{t.name}</span> <span className="font-mono text-[11px] text-ink-2">{[...t.added.map((x) => `+${x}`), ...t.removed.map((x) => `−${x}`)].join(', ')}</span></li>)}
              </ul>
            ) : <p className="px-4 py-4 text-[12.5px] text-ink-2">No token definition or reference changed.</p>}
          </section>
          <section className="rounded-card border border-line bg-surface shadow-card lg:col-span-2">
            <h2 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Drift introduced and resolved</h2>
            {delta.introduced.length + delta.resolved.length ? (
              <ul className="scrollbar-thin max-h-[420px] divide-y divide-line overflow-y-auto text-[12.5px]">
                {delta.introduced.map((f) => <li key={`i${f.id}`} className="flex flex-wrap items-baseline gap-2 px-4 py-2"><Badge tone="danger">Introduced</Badge><CertaintyBadge certainty={f.certainty} severity={f.severity} /><span className="font-medium text-ink">{f.name}</span><span className="text-ink-2">{DRIFT_LABEL[f.category]}: {f.detail}</span></li>)}
                {delta.resolved.map((f) => <li key={`r${f.id}`} className="flex flex-wrap items-baseline gap-2 px-4 py-2"><Badge tone="success">Resolved</Badge><span className="font-medium text-ink">{f.name}</span><span className="text-ink-2">{DRIFT_LABEL[f.category]}: {f.original}</span></li>)}
              </ul>
            ) : <p className="px-4 py-4 text-[12.5px] text-ink-2">The same drift in both scans, judged with the current rules.</p>}
          </section>
        </div>
      )}
    </>
  )
}

export default function ChangesPage({ onNavigate, onGo }: PageProps) {
  const { ctx } = useGovernance()
  const { summaries, activeId, loaded } = useScans()
  const [choice, setChoice] = useState<{ before: string; after: string } | null>(null)
  const fallback = useMemo(() => defaultComparePair(summaries, activeId), [summaries, activeId])
  const valid = choice && summaries.some((s) => s.id === choice.before) && summaries.some((s) => s.id === choice.after) ? choice : null
  const pair = valid ?? fallback
  const key = pair ? `${pair.before}>${pair.after}` : ''
  const [result, setResult] = useState<Loaded | null>(null)
  useEffect(() => {
    if (!pair || pair.before === pair.after) return
    let cancelled = false
    Promise.all([codebaseStore.get(pair.before), codebaseStore.get(pair.after)])
      .then(([before, after]) => { if (!cancelled) setResult(before && after ? { key, before, after } : { key, error: 'One of the two scans is no longer saved in this browser.' }) })
      .catch((e: unknown) => { if (!cancelled) setResult({ key, error: e instanceof Error ? e.message : 'The scans could not be read.' }) })
    return () => { cancelled = true }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const current = result && result.key === key ? result : null
  const options = summaries.map((s) => ({ value: s.id, label: scanOptionLabel(s) }))
  const byId = new Map(summaries.map((s) => [s.id, s]))
  const differentSource = !!pair && (() => { const a = byId.get(pair.before); const b = byId.get(pair.after); return !!a && !!b && (a.source.kind !== b.source.kind || a.source.label !== b.source.label) })()

  return (
    <>
      <PageHeader title={HEADER.title} description={HEADER.description} actions={<Button onClick={() => onNavigate(CB_ROUTE.sources)}>Scan again</Button>} />
      <Note>No webhook or schedule watches the repository: changes are found by comparing two saved scans. To check for new changes, scan the project again from Sources (or with the local scanner). Files whose content has not changed are reused from the cache, so a re-scan only parses what changed.</Note>
      <div className="mt-4"><StandardLine ctx={ctx} onGo={onGo} /></div>
      {!loaded ? (
        <div role="status" className="flex items-center justify-center gap-2.5 rounded-card border border-line bg-surface px-6 py-14 text-[13px] text-ink-2"><Loader2 size={16} aria-hidden className="motion-safe:animate-spin" />Loading saved scans</div>
      ) : summaries.length === 0 ? (
        <EmptyState icon={<FolderSearch size={18} aria-hidden />} title="No codebase scanned yet" description="Changes need two scans of the same project." action={<Button variant="primary" onClick={() => onNavigate(CB_ROUTE.sources)}>Connect a codebase</Button>} />
      ) : summaries.length === 1 || !pair ? (
        <EmptyState icon={<ArrowLeftRight size={18} aria-hidden />} title="Two scans are needed" description={`There is one scan so far: ${summaries[0].source.label}, ${formatDateTime(summaries[0].createdAt)}. Scan it again after the code changes.`} action={<Button variant="primary" onClick={() => onNavigate(CB_ROUTE.sources)}>Scan again</Button>} />
      ) : (
        <>
          <section aria-label="Scans to compare" className="mb-4 grid gap-3 rounded-card border border-line bg-surface p-4 md:grid-cols-2">
            <Field label="Before"><Select aria-label="Before scan" value={pair.before} onChange={(e) => setChoice({ before: e.target.value, after: pair.after })} options={options} /></Field>
            <Field label="After"><Select aria-label="After scan" value={pair.after} onChange={(e) => setChoice({ before: pair.before, after: e.target.value })} options={options} /></Field>
            {differentSource && <p className="text-[12.5px] text-amber-800 md:col-span-2">These scans are of different projects, so most of the difference is the projects, not changes.</p>}
          </section>
          {pair.before === pair.after ? <Note>Choose two different scans.</Note>
            : !current ? <div role="status" className="flex items-center justify-center gap-2.5 rounded-card border border-line bg-surface px-6 py-10 text-[13px] text-ink-2"><Loader2 size={16} aria-hidden className="motion-safe:animate-spin" />Comparing</div>
            : 'error' in current ? <div role="alert" className="rounded-card border border-red-200 bg-red-50 px-5 py-4 text-[12.5px] text-red-800">{current.error}</div>
            : <Result ctx={ctx} before={current.before} after={current.after} />}
        </>
      )}
    </>
  )
}
