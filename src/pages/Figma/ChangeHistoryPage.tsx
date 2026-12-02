import { useMemo, useState } from 'react'
import { Camera, Download, RotateCcw, Trash2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, ColorSwatch, ConfirmDialog, EmptyState, PageHeader, SegmentedControl, Select } from '../../components/common'
import { applySync, changeReportJson, changeReportMarkdown, diffSnapshots, snapshotFromSystem, summarizeChanges } from '../../figma'
import type { ChangeRecord, TokenSnapshot } from '../../figma/types/figma.types'
import { changeLog, markNextChange } from '../../store/changeTracking'
import { downloadText } from '../../utils/download'
import { formatRelative } from '../../utils/format'
import { SOURCE_LABEL } from './figmaShared'

const isHex = (v: string | null) => !!v && /^#[0-9a-f]{3,8}$/i.test(v)

export default function ChangeHistoryPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { active, replaceSystem, saveVersion } = useDesignSystem()
  const { toast } = useToast()
  const [tick, bump] = useState(0)
  const [source, setSource] = useState<ChangeRecord['source'] | 'all'>('all')
  const [compareA, setCompareA] = useState('')
  const [compareB, setCompareB] = useState('')
  const [restoring, setRestoring] = useState<TokenSnapshot | null>(null)
  const [deleting, setDeleting] = useState<TokenSnapshot | null>(null)
  const records = useMemo(() => { void tick; return changeLog.load(active.id) }, [active, tick])
  const snapshots = useMemo(() => { void tick; return changeLog.snapshots(active.id) }, [active.id, tick])
  const shown = useMemo(() => [...records].reverse().filter((r) => source === 'all' || r.source === source), [records, source])
  const summary = useMemo(() => summarizeChanges(records), [records])
  const a = snapshots.find((s) => s.id === compareA), b = snapshots.find((s) => s.id === compareB)
  const compare = useMemo(() => (a && b ? diffSnapshots(a, b) : null), [a, b])

  const restore = () => {
    if (!restoring) return
    saveVersion(active.id, `Before restoring snapshot “${restoring.name}”`)
    const diff = diffSnapshots(snapshotFromSystem(active, 'Local', 'local'), restoring)
    const resolutions = Object.fromEntries(diff.entries.filter((e) => e.kind !== 'unchanged' && e.kind !== 'deleted').map((e) => [e.path, { choice: 'accept-remote' as const }]))
    const { ds, applied } = applySync(active, diff, resolutions)
    markNextChange('restore', `Restored snapshot ${restoring.name}`)
    replaceSystem(ds)
    toast({ title: `Restored ${applied} token value${applied === 1 ? '' : 's'}`, description: 'Tokens missing from the snapshot were left as they are.' })
    setRestoring(null)
  }

  return (
    <>
      <PageHeader title="Change history" description="Every token change with its previous and new value, when it happened and what caused it, plus token snapshots you can compare and restore. Stored locally." actions={<><Button icon={<Download size={14} />} onClick={() => downloadText('token-changes.md', changeReportMarkdown(records, active.name), 'text/markdown')} disabled={!records.length}>Report (Markdown)</Button><Button icon={<Download size={14} />} onClick={() => downloadText('token-changes.json', changeReportJson(records), 'application/json')} disabled={!records.length}>Report (JSON)</Button><Button variant="primary" icon={<Camera size={14} />} onClick={() => { changeLog.saveSnapshot(snapshotFromSystem(active, `Snapshot ${new Date().toLocaleString()}`, 'local')); bump((n) => n + 1); toast({ title: 'Snapshot saved' }) }}>Save snapshot</Button></>} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl ariaLabel="Source" size="sm" value={source} onChange={setSource} options={[{ value: 'all', label: `All ${records.length}` }, ...(Object.keys(SOURCE_LABEL) as ChangeRecord['source'][]).filter((s) => records.some((r) => r.source === s)).map((s) => ({ value: s, label: `${SOURCE_LABEL[s]} ${records.filter((r) => r.source === s).length}` }))]} />
            {records.length > 0 && <Button size="xs" variant="ghost" icon={<Trash2 size={12} />} onClick={() => { changeLog.clear(active.id); bump((n) => n + 1) }}>Clear log</Button>}
            <span className="ml-auto text-[12.5px] text-ink-3">{summary}</span>
          </div>
          {shown.length === 0 ? <EmptyState title="No changes recorded" description="Edit a token anywhere in the app and the change lands here with its source." /> : (
            <Card padded={false}>
              <div className="scrollbar-thin max-h-[640px] overflow-auto">
                <table className="w-full border-collapse text-[12.5px]">
                  <thead className="sticky top-0 bg-slate-50"><tr className="text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3"><th className="h-9 px-4 font-semibold">When</th><th className="h-9 px-3 font-semibold">Token</th><th className="h-9 px-3 font-semibold">Previous</th><th className="h-9 px-3 font-semibold">New</th><th className="h-9 px-3 font-semibold">Source</th><th className="h-9 px-4 font-semibold">Action</th></tr></thead>
                  <tbody>
                    {shown.slice(0, 300).map((r) => (
                      <tr key={r.id} className="border-b border-line last:border-b-0">
                        <td className="whitespace-nowrap px-4 py-1.5 text-ink-3"><time dateTime={r.at} title={new Date(r.at).toLocaleString()}>{formatRelative(r.at)}</time></td>
                        <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[12px] text-ink">{r.path}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11.5px] text-ink-3"><span className="inline-flex items-center gap-1.5">{isHex(r.previous) && <ColorSwatch color={r.previous!} size={12} rounded={999} />}{r.previous ?? '—'}</span></td>
                        <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11.5px] text-ink"><span className="inline-flex items-center gap-1.5">{isHex(r.next) && <ColorSwatch color={r.next!} size={12} rounded={999} />}{r.next ?? '—'}</span></td>
                        <td className="px-3 py-1.5"><Badge>{SOURCE_LABEL[r.source]}</Badge></td>
                        <td className="px-4 py-1.5 text-ink-2">{r.action}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
        <aside className="flex flex-col gap-4">
          <Card title="Snapshots" description={`${snapshots.length} stored (20 kept per system)`} padded={false}>
            {snapshots.length === 0 ? <p className="px-4 py-4 text-[12.5px] text-ink-3">Imports create snapshots automatically; save one of the local state before big changes.</p> : (
              <ul>{snapshots.map((s) => <li key={s.id} className="flex items-center gap-2 border-b border-line px-4 py-2 last:border-b-0"><div className="min-w-0 flex-1"><p className="truncate text-[12.5px] font-medium text-ink">{s.name}</p><p className="text-[11px] text-ink-3">{s.source} · {Object.keys(s.tokens).length} tokens · {formatRelative(s.createdAt)}</p></div><Button size="xs" variant="secondary" icon={<RotateCcw size={11} />} onClick={() => setRestoring(s)}>Restore</Button><Button size="xs" variant="ghost" icon={<Trash2 size={11} />} onClick={() => setDeleting(s)} aria-label={`Delete ${s.name}`} /></li>)}</ul>
            )}
          </Card>
          {snapshots.length >= 2 && (
            <Card title="Compare snapshots">
              <div className="flex flex-col gap-2">
                <Select aria-label="Snapshot A" selectSize="sm" value={compareA} onChange={(e) => setCompareA(e.target.value)} options={[{ value: '', label: 'Snapshot A…' }, ...snapshots.map((s) => ({ value: s.id, label: s.name }))]} />
                <Select aria-label="Snapshot B" selectSize="sm" value={compareB} onChange={(e) => setCompareB(e.target.value)} options={[{ value: '', label: 'Snapshot B…' }, ...snapshots.map((s) => ({ value: s.id, label: s.name }))]} />
              </div>
              {compare && <p className="mt-3 text-[12.5px] text-ink-2">{compare.counts.added} added · {compare.counts.modified} modified · {compare.counts.deleted} deleted · {compare.counts.renamed} renamed · {compare.counts.unchanged} unchanged</p>}
              {compare && <ul className="mt-2 max-h-[240px] overflow-auto text-[11.5px]">{compare.entries.filter((e) => e.kind !== 'unchanged').slice(0, 60).map((e) => <li key={e.path} className="flex justify-between gap-2 border-b border-line py-1 last:border-b-0"><span className="truncate font-mono">{e.path}</span><span className="shrink-0 font-mono text-ink-3">{e.local ?? '—'} → {e.remote ?? '—'}</span></li>)}</ul>}
            </Card>
          )}
        </aside>
      </div>
      <ConfirmDialog open={!!restoring} onClose={() => setRestoring(null)} title={`Restore “${restoring?.name}”?`} description="Every token present in the snapshot is written back into the active system; tokens the snapshot lacks are untouched. A version of the current state is saved first." confirmLabel="Restore snapshot" onConfirm={restore} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} tone="danger" title={`Delete snapshot “${deleting?.name}”?`} description="Only the snapshot is removed." confirmLabel="Delete snapshot" onConfirm={() => { if (deleting) changeLog.deleteSnapshot(deleting.id); setDeleting(null); bump((n) => n + 1) }} />
    </>
  )
}
