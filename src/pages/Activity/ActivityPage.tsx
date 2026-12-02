import { useMemo, useState } from 'react'
import { History, RotateCcw, Trash2 } from 'lucide-react'
import type { PageProps } from '../../App'
import { useDesignSystem, type Snapshot } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Button, ConfirmDialog, EmptyState, PageHeader, SearchInput, SegmentedControl, Tabs } from '../../components/common'
import { activityLog, useActivity, type ActivityEvent, type ActivityKind } from '../../workspace/activity'
import { ActivityRow, KIND_META } from './activityUi'

const dayKey = (iso: string) => new Date(iso).toDateString()

function dayLabel(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date(today.getTime() - 86_400_000)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
}

export default function ActivityPage({ onGo }: PageProps) {
  const events = useActivity()
  const { active, versions, restoreVersion } = useDesignSystem()
  const { toast } = useToast()
  const [kind, setKind] = useState<ActivityKind | 'all'>('all')
  const [scope, setScope] = useState<'all' | 'active'>('all')
  const [query, setQuery] = useState('')
  const [restoring, setRestoring] = useState<Snapshot | null>(null)
  const [clearing, setClearing] = useState(false)

  const snapshots = useMemo(() => new Map(versions.map((v) => [v.id, v])), [versions])
  const scoped = useMemo(() => (scope === 'active' ? events.filter((e) => e.systemId === active.id) : events), [events, scope, active.id])
  const counts = useMemo(() => { const c: Partial<Record<ActivityKind, number>> = {}; for (const e of scoped) c[e.kind] = (c[e.kind] ?? 0) + 1; return c }, [scoped])
  const visible = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
    return scoped.filter((e) => (kind === 'all' || e.kind === kind) && terms.every((t) => `${e.title} ${e.detail ?? ''} ${e.systemName ?? ''}`.toLowerCase().includes(t)))
  }, [scoped, kind, query])
  const days = useMemo(() => {
    const out: { key: string; label: string; items: ActivityEvent[] }[] = []
    for (const e of visible) {
      const key = dayKey(e.at)
      const last = out[out.length - 1]
      if (last && last.key === key) last.items.push(e)
      else out.push({ key, label: dayLabel(e.at), items: [e] })
    }
    return out
  }, [visible])

  const kinds = (Object.keys(KIND_META) as ActivityKind[]).filter((k) => counts[k])

  return (
    <>
      <PageHeader
        title="Activity"
        description="A timeline of what happened in this workspace: projects created and changed, token and theme edits, components, imports, exports, audits and versions. Every entry was written by the action itself; nothing is reconstructed or sampled."
        actions={events.length > 0 && <Button icon={<Trash2 size={14} aria-hidden />} onClick={() => setClearing(true)}>Clear timeline</Button>}
      />

      {events.length === 0 ? (
        <EmptyState
          icon={<History size={18} aria-hidden />}
          title="Nothing recorded yet"
          description="Recording started when this version of the app first ran, so earlier work is not listed. Create, edit, export or audit a system and it will appear here."
        />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Tabs<ActivityKind | 'all'>
              variant="pills"
              ariaLabel="Activity type"
              value={kind}
              onChange={setKind}
              className="-ml-1 flex-wrap"
              items={[{ id: 'all', label: 'All', count: scoped.length }, ...kinds.map((k) => ({ id: k, label: KIND_META[k].label, count: counts[k] }))]}
            />
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl<'all' | 'active'> size="sm" ariaLabel="Projects" value={scope} onChange={setScope} options={[{ value: 'all', label: 'All projects' }, { value: 'active', label: active.name.length > 20 ? 'Active project' : active.name }]} />
              <SearchInput value={query} onChange={setQuery} placeholder="Search activity" ariaLabel="Search activity" className="w-full sm:w-[220px]" />
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState title="No activity matches" description="Try another type, project or search." action={<Button size="sm" onClick={() => { setKind('all'); setScope('all'); setQuery('') }}>Clear filters</Button>} />
          ) : (
            <div className="flex flex-col gap-5">
              {days.map((day) => (
                <section key={day.key} aria-labelledby={`day-${day.key.replace(/\s+/g, '-')}`} className="rounded-card border border-line bg-surface">
                  <h2 id={`day-${day.key.replace(/\s+/g, '-')}`} className="border-b border-line px-5 py-2.5 text-[12px] font-semibold text-ink-2">{day.label} <span className="tabular ml-1 font-normal text-ink-3">{day.items.length}</span></h2>
                  <ul className="divide-y divide-line px-5">
                    {day.items.map((e) => {
                      const snap = e.snapshotId ? snapshots.get(e.snapshotId) : undefined
                      return (
                        <ActivityRow
                          key={e.id}
                          event={e}
                          actions={
                            <>
                              {snap && <Button size="xs" icon={<RotateCcw size={12} aria-hidden />} onClick={() => setRestoring(snap)} aria-label={`Restore version ${snap.label}`}>Restore</Button>}
                              {e.snapshotId && !snap && <span className="text-[11.5px] text-ink-3">Version deleted</span>}
                              {e.href && <Button size="xs" variant="ghost" onClick={() => onGo(e.href!)}>Open</Button>}
                            </>
                          }
                        />
                      )
                    })}
                  </ul>
                </section>
              ))}
              {events.length >= 400 && <p className="text-[12px] text-ink-3">The timeline keeps the most recent 400 entries.</p>}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={!!restoring}
        onClose={() => setRestoring(null)}
        title={`Restore “${restoring?.label ?? ''}”?`}
        description={`${restoring?.system.name ?? 'The project'} goes back to how it was when this version was saved. Its current state is kept as an automatic version first, so the restore can be undone from Systems.`}
        confirmLabel="Restore version"
        onConfirm={() => { if (restoring) { restoreVersion(restoring.id); toast({ title: `Restored “${restoring.label}”`, description: 'The previous state was kept as an automatic version.' }) } setRestoring(null) }}
      />
      <ConfirmDialog
        open={clearing}
        onClose={() => setClearing(false)}
        tone="danger"
        title="Clear the activity timeline?"
        description="All recorded entries are removed. Projects, versions and token change history are not affected."
        confirmLabel="Clear timeline"
        onConfirm={() => { activityLog.clear(); setClearing(false); toast({ title: 'Timeline cleared' }) }}
      />
    </>
  )
}
