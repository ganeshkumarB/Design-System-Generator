/**
 * Re-import & compare: pick a newer scan of the same source, see what changed, and take the
 * changes one by one. Hand-edited and replaced values start unticked and say so, so nothing is
 * overwritten silently. A version is saved before anything is applied, so it can be restored
 * from Systems history.
 */
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { ScanResult } from '../../codebase/types'
import { codebaseStore, useScans } from '../../codebase/store'
import { applyImport, diffImport, pickIds, type ComponentChange, type SlotChange } from '../../codebase/reimport'
import { SLOT_LABEL } from '../../engine/componentDetect'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Button, Dialog, Select } from '../../components/common'
import { formatRelative } from '../../utils/format'
import { StatusBadge } from '../Components/imported/importedUi'

const HEX = /^#[0-9a-f]{3,8}$/i

function Value({ v }: { v?: string }) {
  if (v === undefined) return <span className="text-ink-3">none</span>
  return (
    <span className="inline-flex items-center gap-1 font-mono text-ink">
      {HEX.test(v) && <span aria-hidden className="inline-block size-3 rounded-[3px] border border-line" style={{ background: v }} />}
      {v}
    </span>
  )
}

function Check({ id, checked, onToggle, children }: { id: string; checked: boolean; onToggle: (id: string) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-control px-2 py-1.5 hover:bg-slate-50">
      <input type="checkbox" checked={checked} onChange={() => onToggle(id)} className="mt-0.5 size-4 shrink-0 accent-[var(--color-accent-600)]" />
      <span className="min-w-0 flex-1 text-[13px] leading-[1.5] text-ink-2">{children}</span>
    </label>
  )
}

function SlotRow({ s, replaced, checked, onToggle }: { s: SlotChange; replaced: boolean; checked: boolean; onToggle: (id: string) => void }) {
  return (
    <Check id={s.id} checked={checked} onToggle={onToggle}>
      <span className="font-medium text-ink">{SLOT_LABEL[s.key]}</span>: <Value v={s.was} /> → <Value v={s.now} />
      {s.edited && (
        <span className="mt-0.5 flex items-start gap-1 text-[12px] text-amber-800">
          <AlertTriangle size={12} aria-hidden className="mt-[3px] shrink-0" />
          {replaced
            ? <span>This component was replaced. Ticking this overwrites the replacement's value (<Value v={s.current} />).</span>
            : <span>Edited by hand to <Value v={s.current} />. Ticking this replaces your value.</span>}
        </span>
      )}
    </Check>
  )
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  if (!count) return null
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-ink-3">{title} <span className="tabular">{count}</span></legend>
      {children}
    </fieldset>
  )
}

export function ReimportDialog({ open, onClose, onNavigate }: { open: boolean; onClose: () => void; onNavigate: (id: RouteId) => void }) {
  const { active, updateActive, saveVersion } = useDesignSystem()
  const { toast } = useToast()
  const { summaries } = useScans()
  const origin = active.origin
  const scans = useMemo(() => summaries.filter((s) => s.source.label === origin?.source), [summaries, origin?.source])
  // Only scans made after the one the system is based on now; comparing with an older scan would read as changes undone
  const since = scans.find((s) => s.id === origin?.scanId)?.createdAt ?? origin?.importedAt ?? ''
  const newer = scans.filter((s) => s.id !== origin?.scanId && s.createdAt > since)
  const [scanId, setScanId] = useState<string>('')
  const chosen = scanId || newer[0]?.id || ''
  const [scan, setScan] = useState<{ id: string; result: ScanResult | null }>({ id: '', result: null })
  const [picks, setPicks] = useState<{ key: string; set: Set<string> }>({ key: '', set: new Set() })

  useEffect(() => {
    if (!open || !chosen) return
    let cancelled = false
    codebaseStore.get(chosen).then((r) => { if (!cancelled) setScan({ id: chosen, result: r ?? null }) }).catch(() => { if (!cancelled) setScan({ id: chosen, result: null }) })
    return () => { cancelled = true }
  }, [open, chosen])

  const result = scan.id === chosen ? scan.result : null
  const diff = useMemo(() => (result && origin ? diffImport(active, result) : null), [result, active, origin])
  // Picks start from the safe defaults whenever a different comparison is shown
  const diffKey = diff ? `${diff.scanId}:${diff.defaults.join(',')}` : ''
  const picked = picks.key === diffKey ? picks.set : new Set(diff?.defaults ?? [])
  const toggle = (id: string) => { const n = new Set(picked); if (n.has(id)) n.delete(id); else n.add(id); setPicks({ key: diffKey, set: n }) }
  const count = diff ? pickIds(diff).filter((id) => picked.has(id)).length : 0
  const by = <K extends ComponentChange['kind']>(k: K) => (diff?.changes.filter((c) => c.kind === k) ?? []) as Extract<ComponentChange, { kind: K }>[]
  const added = by('added'), changed = by('changed'), removed = by('removed')

  const apply = () => {
    if (!diff || !result) return
    saveVersion(active.id, 'Before re-import')
    updateActive((ds) => applyImport(ds, diffImport(ds, result), result, picked))
    toast({ title: count ? `Applied ${count} ${count === 1 ? 'change' : 'changes'} from the new scan` : 'Updated to the new scan', description: 'The system before this re-import is saved in Systems history.' })
    onClose()
  }

  const loading = !!chosen && scan.id !== chosen
  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="lg"
      title="Re-import & compare"
      description={origin ? `Compare ${origin.source} as it was imported with a newer scan, and choose which changes to take. Colours, type and spacing are not changed by a re-import.` : undefined}
      footer={newer.length ? (
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!diff} onClick={apply}>{count ? `Apply ${count} ${count === 1 ? 'change' : 'changes'}` : 'Update to this scan'}</Button>
        </>
      ) : <Button onClick={onClose}>Close</Button>}
    >
      {!newer.length ? (
        <div className="flex flex-col items-start gap-3 py-2 text-[13px] text-ink-2">
          <p>There is no newer scan of <span className="font-medium text-ink">{origin?.source}</span> in this browser. Scan it again on Sources, then come back here to compare.</p>
          <Button size="sm" onClick={() => { onClose(); onNavigate('cb-sources') }}>Open Sources</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 pb-2">
          <label className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
            Compare with
            <Select
              selectSize="sm"
              value={chosen}
              onChange={(e) => setScanId(e.target.value)}
              options={newer.map((s) => ({ value: s.id, label: `Scan from ${formatRelative(s.createdAt)} · ${s.stats.files} files` }))}
            />
          </label>
          {loading ? <p className="text-[13px] text-ink-3" role="status">Comparing…</p> : !diff ? (
            <p className="text-[13px] text-red-700" role="alert">That scan is no longer stored in this browser.</p>
          ) : (
            <>
              <p className="text-[12.5px] text-ink-3" role="status">
                Files: {diff.files.changed.length} changed, {diff.files.added.length} added, {diff.files.removed.length} removed, {diff.files.unchanged} unchanged.
                {' '}{diff.unchanged} {diff.unchanged === 1 ? 'component has' : 'components have'} no value changes.
              </p>
              {!diff.changes.length && <p className="rounded-control border border-dashed border-line px-4 py-6 text-center text-[13px] text-ink-3">Nothing the system uses has changed. Updating moves the comparison point to this scan.</p>}
              <Section title="New components" count={added.length}>
                {added.map((c) => (
                  <Check key={c.id} id={c.id} checked={picked.has(c.id)} onToggle={toggle}>
                    Add <span className="font-medium text-ink">{c.component.name}</span> <span className="font-mono text-[12px] text-ink-3">{c.component.sourceFile}</span> <StatusBadge status={c.component.status} />
                  </Check>
                ))}
              </Section>
              <Section title="Changed values" count={changed.reduce((n, c) => n + c.slots.length, 0)}>
                {changed.map((c) => (
                  <div key={c.id} className="flex flex-col">
                    <p className="px-2 pt-1 text-[13px] font-semibold text-ink">{c.component.name} <span className="font-mono text-[12px] font-normal text-ink-3">{c.component.sourceFile}</span></p>
                    {c.slots.map((s) => <SlotRow key={s.id} s={s} replaced={c.component.status === 'replaced'} checked={picked.has(s.id)} onToggle={toggle} />)}
                  </div>
                ))}
              </Section>
              <Section title="No longer in the code" count={removed.length}>
                {removed.map((c) => (
                  <Check key={c.id} id={c.id} checked={picked.has(c.id)} onToggle={toggle}>
                    Remove <span className="font-medium text-ink">{c.component.name}</span> and its tokens from the system <span className="font-mono text-[12px] text-ink-3">{c.component.sourceFile}</span>
                  </Check>
                ))}
              </Section>
            </>
          )}
        </div>
      )}
    </Dialog>
  )
}
