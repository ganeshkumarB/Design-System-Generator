import { useEffect, useMemo, useState } from 'react'
import { Camera, Check, GitCompareArrows } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, ColorSwatch, EmptyState, Input, PageHeader, SegmentedControl, Select } from '../../components/common'
import { applySync, defaultResolutions, diffSnapshots, snapshotFromSystem } from '../../figma'
import type { DiffKind, Resolution, ResolutionSet, TokenSnapshot } from '../../figma/types/figma.types'
import { changeLog, markNextChange } from '../../store/changeTracking'
import { formatRelative } from '../../utils/format'

const KIND_TONE: Record<DiffKind, 'success' | 'warning' | 'danger' | 'accent' | 'neutral' | 'info'> = { added: 'success', modified: 'warning', deleted: 'danger', renamed: 'accent', conflict: 'danger', unchanged: 'neutral' }
const isHex = (v: string | null) => !!v && /^#[0-9a-f]{3,8}$/i.test(v)

export default function SyncManagerPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active, replaceSystem, saveVersion } = useDesignSystem()
  const { toast } = useToast()
  const [tick, bump] = useState(0)
  // The log returns fresh objects on every read, so memoize on the system and an explicit tick
  const snapshots = useMemo(() => { void tick; return changeLog.snapshots(active.id) }, [active.id, tick])
  const [remoteId, setRemoteId] = useState<string>(() => changeLog.snapshots(active.id)[0]?.id ?? '')
  const [filter, setFilter] = useState<DiffKind | 'all'>('all')
  const [resolutions, setResolutions] = useState<ResolutionSet>({})
  const local = useMemo(() => snapshotFromSystem(active, 'Local system', 'local'), [active])
  const remote: TokenSnapshot | undefined = useMemo(() => snapshots.find((s) => s.id === remoteId), [snapshots, remoteId])
  const diff = useMemo(() => (remote ? diffSnapshots(local, remote) : null), [local, remote])
  useEffect(() => { if (diff) setResolutions(defaultResolutions(diff)) }, [diff])
  const entries = diff ? diff.entries.filter((e) => e.kind !== 'unchanged' && (filter === 'all' || e.kind === filter)) : []

  const apply = () => {
    if (!diff) return
    saveVersion(active.id, `Before sync with “${remote?.name}”`)
    const { ds, applied, skipped } = applySync(active, diff, resolutions)
    markNextChange('sync', `Synced with ${remote?.name}`)
    replaceSystem(ds)
    toast({ title: `Applied ${applied} change${applied === 1 ? '' : 's'}`, description: `${skipped} ignored or kept local. A version was saved first.` })
  }
  const takeSnapshot = () => { changeLog.saveSnapshot(snapshotFromSystem(active, `Local ${new Date().toLocaleString()}`, 'local')); bump((n) => n + 1); toast({ title: 'Snapshot saved' }) }

  return (
    <>
      <PageHeader title="Sync manager" description="Compares the local system with an imported token snapshot and lets you accept either side per token. There is no live connection: snapshots come from imports or from saving the local state." actions={<Button icon={<Camera size={14} />} onClick={takeSnapshot}>Snapshot local now</Button>} />
      {snapshots.length === 0 ? (
        <EmptyState icon={<GitCompareArrows size={18} />} title="No snapshots to compare" description="Import token JSON (a snapshot is stored automatically) or save a snapshot of the local system to compare against later." action={<Button variant="primary" onClick={() => onNavigate('figma-import')}>Import tokens</Button>} />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <span className="text-[12.5px] text-ink-3">Compare local with</span>
            <Select aria-label="Snapshot" selectSize="sm" value={remoteId} onChange={(e) => setRemoteId(e.target.value)} options={snapshots.map((s) => ({ value: s.id, label: `${s.name} · ${s.source} · ${formatRelative(s.createdAt)}` }))} className="w-[360px]" />
            {diff && <SegmentedControl ariaLabel="Difference kind" size="sm" value={filter} onChange={setFilter} options={[{ value: 'all', label: `All ${diff.entries.length - diff.counts.unchanged}` }, ...(['added', 'modified', 'deleted', 'renamed', 'conflict'] as DiffKind[]).map((k) => ({ value: k, label: `${k} ${diff.counts[k]}` }))]} />}
            {diff && <span className="ml-auto text-[12.5px] text-ink-3">{diff.counts.unchanged} unchanged</span>}
          </div>
          {diff && entries.length === 0 && <Card><p className="inline-flex items-center gap-1 text-[13px] text-emerald-700"><Check size={13} aria-hidden />No differences in this view.</p></Card>}
          {entries.length > 0 && (
            <Card padded={false}>
              <div className="scrollbar-thin max-h-[560px] overflow-auto">
                <table className="w-full border-collapse text-[12.5px]">
                  <thead className="sticky top-0 bg-slate-50"><tr className="text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3"><th className="h-9 px-4 font-semibold">Token</th><th className="h-9 px-3 font-semibold">Kind</th><th className="h-9 px-3 font-semibold">Local</th><th className="h-9 px-3 font-semibold">Snapshot</th><th className="h-9 px-4 font-semibold">Resolution</th></tr></thead>
                  <tbody>
                    {entries.map((e) => {
                      const r = resolutions[e.path] ?? { choice: 'ignore' as Resolution }
                      return (
                        <tr key={e.path} className="border-b border-line last:border-b-0">
                          <td className="whitespace-nowrap px-4 py-1.5 font-mono text-[12px] text-ink">{e.path}{e.renamedFrom && <span className="text-ink-4"> (was {e.renamedFrom})</span>}</td>
                          <td className="px-3 py-1.5"><Badge tone={KIND_TONE[e.kind]}>{e.kind}</Badge></td>
                          <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11.5px]"><span className="inline-flex items-center gap-1.5">{isHex(e.local) && <ColorSwatch color={e.local!} size={12} rounded={999} />}{e.local ?? <span className="text-ink-4">—</span>}</span></td>
                          <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11.5px]"><span className="inline-flex items-center gap-1.5">{isHex(e.remote) && <ColorSwatch color={e.remote!} size={12} rounded={999} />}{e.remote ?? <span className="text-ink-4">—</span>}</span></td>
                          <td className="px-4 py-1.5">
                            <div className="flex items-center gap-2">
                              <SegmentedControl ariaLabel={`Resolve ${e.path}`} size="sm" value={r.choice} onChange={(v: Resolution) => setResolutions((s) => ({ ...s, [e.path]: { ...s[e.path], choice: v } }))} options={[{ value: 'accept-local', label: 'Local' }, { value: 'accept-remote', label: 'Snapshot' }, { value: 'manual', label: 'Manual' }, { value: 'ignore', label: 'Ignore' }]} />
                              {r.choice === 'manual' && <Input aria-label="Manual value" inputSize="sm" mono value={r.manualValue ?? e.local ?? ''} onChange={(ev) => setResolutions((s) => ({ ...s, [e.path]: { choice: 'manual', manualValue: ev.target.value } }))} className="w-[140px]" />}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
                <p className="text-[12.5px] text-ink-3">Accepting the snapshot writes those values into the local system; “Local” keeps yours; “Manual” lets you type a value. A version is saved before applying.</p>
                <Button variant="primary" onClick={apply}>Apply resolutions</Button>
              </div>
            </Card>
          )}
        </>
      )}
    </>
  )
}
