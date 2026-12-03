import { useId, useMemo, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import type { PageProps } from '../../App'
import { sourceKey } from '../../codebase/store'
import { compareVersions, comparisonMarkdown, versionMarkdown, type GovernanceVersion } from '../../governance/versions'
import { deprecationsStore, historyStore, mappingsStore, rulesStore, useHistory, useVersions, versionStore, type HistoryKind } from '../../governance/store'
import { Badge, Button, ConfirmDialog, EmptyState, Field, Input, PageHeader, Select, Tabs } from '../../components/common'
import { useToast } from '../../hooks/useToast'
import { useDesignSystem } from '../../store/designSystemStore'
import { downloadText } from '../../utils/download'
import { Pager } from '../Codebase/codebaseUi'
import { fileStem, formatDateTime, pageSlice, plural, toCsv } from '../Codebase/helpers'
import { saveVersion } from './actions'
import { Note, ValueText } from './governanceUi'
import { share } from './shared'
import { useGovernance, type GovernanceContext } from './useGovernance'

const HEADER = {
  title: 'Versions and history',
  description: 'Save the design system together with its governance rules, duplicate mappings, deprecations and the scan in view as a version. Compare any two, restore one, and see every governance change made in this workspace.',
}
const HISTORY_LABEL: Record<HistoryKind, string> = { rules: 'Rules', mapping: 'Mapping', deprecation: 'Deprecation', version: 'Version', restore: 'Restore', approval: 'Approval', report: 'Report' }

function CreateVersion({ ctx }: { ctx: GovernanceContext }) {
  const { toast } = useToast()
  const ids = { label: useId(), note: useId() }
  const [label, setLabel] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const create = async () => {
    setBusy(true)
    try {
      const v = await saveVersion(ctx, label.trim() || `${ctx.ds.name} · ${formatDateTime(new Date().toISOString())}`, { note: note.trim() || undefined })
      historyStore.append({ kind: 'version', title: `Saved version "${v.label}"`, detail: v.scan ? `With the scan of ${v.scan.source.label}` : 'Without a scan', systemId: ctx.ds.id, source: ctx.source })
      toast({ title: 'Version saved', description: v.label, variant: 'success' })
      setLabel(''); setNote('')
    } catch (e) {
      toast({ title: 'Version not saved', description: e instanceof Error ? e.message : 'Browser storage refused the write.', variant: 'error' })
    } finally { setBusy(false) }
  }
  return (
    <section aria-labelledby="gv-new-version" className="mb-5 rounded-card border border-line bg-surface p-4 shadow-card">
      <h2 id="gv-new-version" className="text-[13.5px] font-semibold text-ink">Save a version</h2>
      <p className="mt-0.5 text-[12px] text-ink-2">Captures {ctx.ds.name}, the current rules{ctx.scan ? `, and the scan of ${ctx.scan.source.label} with its mappings and deprecations` : '. No scan is in view, so component data is not included'}.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] md:items-end">
        <Field label="Name" htmlFor={ids.label}><Input id={ids.label} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Before the Q1 cleanup" /></Field>
        <Field label="Note" htmlFor={ids.note}><Input id={ids.note} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></Field>
        <Button variant="primary" loading={busy} onClick={() => void create()}>Save version</Button>
      </div>
    </section>
  )
}

function Comparison({ from, to }: { from: GovernanceVersion; to: GovernanceVersion }) {
  const c = useMemo(() => compareVersions(from, to), [from, to])
  const tokens = c.tokens.filter((t) => t.kind !== 'unchanged')
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-ink-2">From <span className="font-semibold text-ink">{from.label}</span> ({formatDateTime(from.createdAt)}) to <span className="font-semibold text-ink">{to.label}</span> ({formatDateTime(to.createdAt)})</p>
        <Button size="sm" icon={<Download size={13} aria-hidden />} onClick={() => downloadText(`governance-${fileStem(from.label)}-to-${fileStem(to.label)}.md`, comparisonMarkdown(c), 'text/markdown')}>Export comparison</Button>
      </div>
      <section className="rounded-card border border-line bg-surface shadow-card">
        <h3 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Metrics</h3>
        {c.metrics.length ? (
          <table className="w-full text-left text-[12.5px]"><tbody className="divide-y divide-line">{c.metrics.map((m) => {
            const f = (n: number | null) => (m.key === 'consistency' || m.key === 'tokenAdoption' ? share(n) : n === null ? '–' : n.toLocaleString())
            return <tr key={m.key}><th scope="row" className="px-4 py-2 font-medium text-ink">{m.label}</th><td className="tabular px-4 py-2 text-right text-ink-2">{f(m.before)}</td><td className="px-1 text-ink-3" aria-hidden>→</td><td className="tabular px-4 py-2 font-semibold text-ink">{f(m.after)}</td></tr>
          })}</tbody></table>
        ) : <p className="px-4 py-4 text-[12.5px] text-ink-2">No metric changed{!from.metrics || !to.metrics ? ' (a version without a scan has no metrics)' : ''}.</p>}
      </section>
      <section className="rounded-card border border-line bg-surface shadow-card">
        <h3 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Token changes <span className="tabular font-normal text-ink-3">{tokens.length}</span></h3>
        {tokens.length ? (
          <div className="scrollbar-thin max-h-[420px] overflow-auto"><table className="w-full min-w-[560px] text-left text-[12.5px]">
            <thead className="sticky top-0 bg-surface text-[11.5px] text-ink-3"><tr><th scope="col" className="px-4 py-2 font-medium">Token</th><th scope="col" className="px-4 py-2 font-medium">Change</th><th scope="col" className="px-4 py-2 font-medium">Before</th><th scope="col" className="px-4 py-2 font-medium">After</th></tr></thead>
            <tbody className="divide-y divide-line">{tokens.map((t) => <tr key={`${t.kind}${t.path}`}><td className="px-4 py-2 font-mono text-[11.5px]">{t.path}{t.renamedFrom && <span className="block text-ink-3">from {t.renamedFrom}</span>}</td><td className="px-4 py-2"><Badge tone={t.kind === 'deleted' ? 'danger' : t.kind === 'added' ? 'success' : 'info'}>{t.kind}</Badge></td><td className="px-4 py-2">{t.local ? <ValueText value={t.local} /> : '–'}</td><td className="px-4 py-2">{t.remote ? <ValueText value={t.remote} /> : '–'}</td></tr>)}</tbody>
          </table></div>
        ) : <p className="px-4 py-4 text-[12.5px] text-ink-2">No design token changed.</p>}
      </section>
      <section className="rounded-card border border-line bg-surface shadow-card">
        <h3 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Component changes</h3>
        {c.components ? (
          <div className="px-4 py-3 text-[12.5px]">
            <p className="text-ink-2">{plural(c.components.added.length, 'component')} added, {c.components.removed.length} removed, {c.components.changed.length} modified. Files: {c.components.filesAdded} added, {c.components.filesRemoved} removed, {c.components.filesChanged} changed.</p>
            <ul className="mt-2 space-y-1">
              {c.components.added.slice(0, 40).map((x) => <li key={`a${x.id}`}><Badge tone="success">Added</Badge> <span className="font-medium text-ink">{x.name}</span> <span className="font-mono text-[11px] text-ink-3">{x.file}</span></li>)}
              {c.components.removed.slice(0, 40).map((x) => <li key={`r${x.id}`}><Badge tone="danger">Removed</Badge> <span className="font-medium text-ink">{x.name}</span> <span className="font-mono text-[11px] text-ink-3">{x.file}</span></li>)}
              {c.components.changed.slice(0, 40).map((x) => <li key={`c${x.id}`}><Badge tone="info">Modified</Badge> <span className="font-medium text-ink">{x.name}</span> <span className="text-ink-2">{x.changes.join('; ')}</span></li>)}
              {c.tokenReferenceChanges.slice(0, 40).map((x) => <li key={`t${x.id}`}><Badge>Tokens</Badge> <span className="font-medium text-ink">{x.name}</span> <span className="font-mono text-[11px] text-ink-2">{[...x.added.map((t) => `+${t}`), ...x.removed.map((t) => `−${t}`)].join(', ')}</span></li>)}
            </ul>
          </div>
        ) : <p className="px-4 py-4 text-[12.5px] text-ink-2">One of the versions was saved without a scan, so components cannot be compared.</p>}
      </section>
      <section className="rounded-card border border-line bg-surface shadow-card">
        <h3 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Rules, mappings and deprecations</h3>
        <ul className="space-y-1 px-4 py-3 text-[12.5px] text-ink-2">
          {c.rules.map((r) => <li key={r.rule}><span className="font-medium text-ink">{r.label}:</span> {r.changes.join('; ')}</li>)}
          {c.mappings.map((m) => <li key={m.componentId}><span className="font-medium text-ink">Mapping of {m.componentId.slice(m.componentId.indexOf('#') + 1)}:</span> {m.before ?? 'none'} → {m.after ?? 'none'}</li>)}
          {c.deprecations.map((d) => <li key={d.componentId}><span className="font-medium text-ink">{d.componentId.slice(d.componentId.indexOf('#') + 1)}</span> {d.kind === 'added' ? 'marked deprecated' : 'no longer marked deprecated'}</li>)}
          {!c.rules.length && !c.mappings.length && !c.deprecations.length && <li>No rule, mapping or deprecation changed.</li>}
        </ul>
      </section>
    </div>
  )
}

function Versions({ ctx }: { ctx: GovernanceContext }) {
  const { replaceSystem } = useDesignSystem()
  const { toast } = useToast()
  const { versions: all, loaded, error } = useVersions()
  const versions = useMemo(() => all.filter((v) => v.systemId === ctx.ds.id), [all, ctx.ds.id])
  const [pair, setPair] = useState<{ from: string; to: string } | null>(null)
  const [restore, setRestore] = useState<GovernanceVersion | null>(null)
  const [remove, setRemove] = useState<GovernanceVersion | null>(null)
  const fromId = pair?.from && versions.some((v) => v.id === pair.from) ? pair.from : versions[1]?.id
  const toId = pair?.to && versions.some((v) => v.id === pair.to) ? pair.to : versions[0]?.id
  const from = versions.find((v) => v.id === fromId)
  const to = versions.find((v) => v.id === toId)
  const options = versions.map((v) => ({ value: v.id, label: `${v.label} · ${formatDateTime(v.createdAt)}${v.auto ? ' (automatic)' : ''}` }))

  const doRestore = async (v: GovernanceVersion) => {
    try {
      await saveVersion(ctx, `Before restoring "${v.label}"`, { auto: true })
    } catch (e) {
      toast({ title: 'Not restored', description: `The current state could not be saved first: ${e instanceof Error ? e.message : 'storage error'}. Nothing changed.`, variant: 'error' })
      return
    }
    replaceSystem(v.system)
    rulesStore.put(v.systemId, v.rules)
    if (v.scan) {
      const key = sourceKey({ source: v.scan.source })
      mappingsStore.put(key, Object.keys(v.mappings).length ? v.mappings : null)
      deprecationsStore.put(key, Object.keys(v.deprecations).length ? v.deprecations : null)
    }
    historyStore.append({ kind: 'restore', title: `Restored version "${v.label}"`, detail: `Design system, rules${v.scan ? ', mappings and deprecations' : ''} from ${formatDateTime(v.createdAt)}. The previous state was saved as an automatic version.`, systemId: v.systemId, source: ctx.source })
    toast({ title: `Restored "${v.label}"`, description: 'The previous state was saved first as an automatic version. Product code is not changed.', variant: 'success' })
  }

  if (!loaded) return <div role="status" className="flex items-center justify-center gap-2.5 rounded-card border border-line bg-surface px-6 py-10 text-[13px] text-ink-2"><Loader2 size={16} aria-hidden className="motion-safe:animate-spin" />Loading versions</div>
  if (error) return <div role="alert" className="rounded-card border border-red-200 bg-red-50 px-5 py-4 text-[12.5px] text-red-800">Versions could not be read: {error} <Button size="sm" className="ml-2" onClick={() => void versionStore.refresh()}>Try again</Button></div>
  return (
    <>
      <CreateVersion ctx={ctx} />
      {versions.length ? (
        <section aria-labelledby="gv-versions" className="mb-5 rounded-card border border-line bg-surface shadow-card">
          <h2 id="gv-versions" className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Versions of {ctx.ds.name} <span className="tabular font-normal text-ink-3">{versions.length}</span></h2>
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-[12.5px]">
            <thead className="border-b border-line text-[11.5px] text-ink-3"><tr><th scope="col" className="px-4 py-2 font-medium">Version</th><th scope="col" className="px-4 py-2 font-medium">Saved</th><th scope="col" className="px-4 py-2 font-medium">Scan</th><th scope="col" className="px-4 py-2 text-right font-medium">Consistency</th><th scope="col" className="px-4 py-2 text-right font-medium">Confirmed drift</th><th scope="col" className="px-4 py-2"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody className="divide-y divide-line">{versions.map((v) => (
              <tr key={v.id}>
                <th scope="row" className="px-4 py-2 font-medium text-ink">{v.label}{v.auto && <span className="ml-2"><Badge>Automatic</Badge></span>}{v.note && <span className="block font-normal text-ink-2">{v.note}</span>}</th>
                <td className="tabular px-4 py-2 text-ink-2">{formatDateTime(v.createdAt)}</td>
                <td className="px-4 py-2 text-ink-2">{v.scan ? `${v.scan.source.label} · ${plural(v.scan.components.length, 'component')}` : 'None'}</td>
                <td className="tabular px-4 py-2 text-right">{share(v.metrics?.consistency)}</td>
                <td className="tabular px-4 py-2 text-right">{v.metrics ? v.metrics.confirmed.toLocaleString() : '–'}</td>
                <td className="whitespace-nowrap px-4 py-2 text-right">
                  <Button size="xs" variant="ghost" onClick={() => downloadText(`${fileStem(v.label)}.governance.json`, JSON.stringify(v, null, 2), 'application/json')}>JSON</Button>
                  <Button size="xs" variant="ghost" onClick={() => downloadText(`${fileStem(v.label)}.governance.md`, versionMarkdown(v), 'text/markdown')}>Markdown</Button>
                  <Button size="xs" onClick={() => setRestore(v)}>Restore</Button>
                  <Button size="xs" variant="ghost" onClick={() => setRemove(v)} aria-label={`Delete version ${v.label}`}>Delete</Button>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
          <p className="border-t border-line px-4 py-2 text-[11.5px] text-ink-3">Kept in this browser's database, up to 30 per design system (automatic ones are removed first). Workspace backups do not include versions; export a version to keep it elsewhere.</p>
        </section>
      ) : <div className="mb-5"><EmptyState title="No versions yet" description="Save a version before a cleanup or a rule change so you can compare against it and restore it later." /></div>}

      {versions.length >= 2 && from && to && (
        <section aria-labelledby="gv-compare" className="mb-5">
          <h2 id="gv-compare" className="mb-2 text-[14px] font-semibold text-ink">Compare versions</h2>
          <div className="mb-3 grid gap-3 rounded-card border border-line bg-surface p-4 md:grid-cols-2">
            <Field label="From"><Select aria-label="From version" value={from.id} onChange={(e) => setPair({ from: e.target.value, to: to.id })} options={options} /></Field>
            <Field label="To"><Select aria-label="To version" value={to.id} onChange={(e) => setPair({ from: from.id, to: e.target.value })} options={options} /></Field>
          </div>
          {from.id === to.id ? <Note>Choose two different versions.</Note> : <Comparison from={from} to={to} />}
        </section>
      )}

      <ConfirmDialog open={!!restore} onClose={() => setRestore(null)} title={`Restore "${restore?.label ?? ''}"?`}
        description={<>The design system{restore?.scan ? ', governance rules, duplicate mappings and deprecation marks' : ' and governance rules'} go back to how they were on {restore ? formatDateTime(restore.createdAt) : ''}. The current state is saved first as an automatic version, so this can be undone. Product code is not changed.</>}
        confirmLabel="Save current state and restore" onConfirm={() => { const v = restore; setRestore(null); if (v) void doRestore(v) }} />
      <ConfirmDialog open={!!remove} onClose={() => setRemove(null)} tone="danger" title={`Delete "${remove?.label ?? ''}"?`} description="The version is removed from this browser and cannot be recovered unless you exported it." confirmLabel="Delete version"
        onConfirm={() => { const v = remove; setRemove(null); if (v) void versionStore.remove(v.id).then(() => historyStore.append({ kind: 'version', title: `Deleted version "${v.label}"`, systemId: v.systemId })) }} />
    </>
  )
}

function History({ ctx }: { ctx: GovernanceContext }) {
  const all = useHistory()
  const [scope, setScope] = useState<'system' | 'all'>('system')
  const [kind, setKind] = useState<HistoryKind | 'all'>('all')
  const [page, setPage] = useState(1)
  const rows = useMemo(() => all.filter((e) => (scope === 'all' || !e.systemId || e.systemId === ctx.ds.id) && (kind === 'all' || e.kind === kind)), [all, scope, kind, ctx.ds.id])
  const slice = pageSlice(rows, page, 50)
  return (
    <section aria-labelledby="gv-history" className="rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <h2 id="gv-history" className="mr-auto text-[13px] font-semibold text-ink">Change history <span className="tabular font-normal text-ink-3">{rows.length}</span></h2>
        <Select aria-label="Scope" selectSize="sm" className="w-[190px]" value={scope} onChange={(e) => { setScope(e.target.value as 'system' | 'all'); setPage(1) }} options={[{ value: 'system', label: `${ctx.ds.name} only` }, { value: 'all', label: 'Every design system' }]} />
        <Select aria-label="Kind" selectSize="sm" className="w-[150px]" value={kind} onChange={(e) => { setKind(e.target.value as HistoryKind | 'all'); setPage(1) }} options={[{ value: 'all', label: 'All changes' }, ...(Object.keys(HISTORY_LABEL) as HistoryKind[]).map((k) => ({ value: k, label: HISTORY_LABEL[k] }))]} />
        <Button size="sm" icon={<Download size={13} aria-hidden />} disabled={!rows.length} onClick={() => downloadText('governance-history.csv', toCsv([['at', 'kind', 'title', 'detail', 'system', 'source'], ...rows.map((e) => [e.at, e.kind, e.title, e.detail ?? '', e.systemId ?? '', e.source ?? ''])]), 'text/csv')}>CSV</Button>
      </div>
      {rows.length ? (
        <ol className="divide-y divide-line">{slice.items.map((e) => (
          <li key={e.id} className="grid gap-x-4 gap-y-0.5 px-4 py-2 text-[12.5px] sm:grid-cols-[150px_100px_minmax(0,1fr)]">
            <span className="tabular text-ink-3">{formatDateTime(e.at)}</span>
            <span><Badge>{HISTORY_LABEL[e.kind]}</Badge></span>
            <span className="min-w-0"><span className="text-ink">{e.title}</span>{e.detail && <span className="block text-ink-2">{e.detail}</span>}</span>
          </li>
        ))}</ol>
      ) : <p className="px-4 py-6 text-[12.5px] text-ink-2">Nothing recorded yet. Saving rules, mapping duplicates, approving changes, saving and restoring versions are recorded here.</p>}
      <Pager {...slice} total={rows.length} noun="Changes" onPage={setPage} />
      <p className="border-t border-line px-4 py-2 text-[11.5px] text-ink-3">The last 500 governance changes, kept in this browser and included in workspace backups. Edits to the design system itself are in Activity.</p>
    </section>
  )
}

export default function VersionsPage(_props: PageProps) {
  const { ctx } = useGovernance()
  const [tab, setTab] = useState<'versions' | 'history'>('versions')
  return (
    <>
      <PageHeader title={HEADER.title} description={HEADER.description} />
      <Tabs className="mb-4" ariaLabel="Versions or history" value={tab} onChange={setTab} items={[{ id: 'versions', label: 'Versions' }, { id: 'history', label: 'Change history' }]} />
      {tab === 'versions' ? <Versions ctx={ctx} /> : <History ctx={ctx} />}
    </>
  )
}
