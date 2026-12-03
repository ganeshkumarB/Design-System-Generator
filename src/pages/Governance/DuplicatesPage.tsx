import { useId, useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import type { PageProps } from '../../App'
import type { ScannedComponent } from '../../codebase/types'
import type { DuplicateCandidate, DuplicateMapping, MappingTarget } from '../../governance/duplicates'
import { historyStore, setMapping } from '../../governance/store'
import { componentCatalog } from '../../engine/componentCatalog'
import { Badge, Button, EmptyState, Input, SegmentedControl, Select } from '../../components/common'
import { useToast } from '../../hooks/useToast'
import { ComponentLink, FilePath, Pager } from '../Codebase/codebaseUi'
import { pageSlice, percent, plural } from '../Codebase/helpers'
import { Bar, GovernanceGate, GovernanceHeader, Note, type ReadyContext } from './governanceUi'

const HEADER = {
  title: 'Duplicate management',
  description: 'Components that look like copies of each other or do the same job, with the evidence for each, and which approved component their uses should move to. Mapping records a decision; nothing is merged and no code changes.',
}
const PER_PAGE = 10

const targetLabel = (t: MappingTarget, byId: Map<string, ScannedComponent>) => (t.kind === 'system' ? `${t.name} (design system)` : byId.get(t.id)?.name ?? t.id)

function MappingControl({ member, candidate, ctx }: { member: ScannedComponent; candidate: DuplicateCandidate; ctx: ReadyContext }) {
  const id = useId()
  const { toast } = useToast()
  const byId = useMemo(() => new Map(ctx.scan.components.map((c) => [c.id, c])), [ctx.scan])
  const catalog = useMemo(() => componentCatalog(), [])
  const current: DuplicateMapping | undefined = ctx.mappings[member.id]
  const [value, setValue] = useState(() => current ? `${current.target.kind}:${current.target.id}` : `component:${candidate.suggested === member.id ? '' : candidate.suggested}`)
  const [note, setNote] = useState(current?.note ?? '')
  const options = [
    { value: 'component:', label: 'Choose a target' },
    ...candidate.components.filter((c) => c !== member.id).map((c) => ({ value: `component:${c}`, label: `${byId.get(c)?.name ?? c}${c === candidate.suggested ? ' (suggested)' : ''}` })),
    ...catalog.map((c) => ({ value: `system:${c.id}`, label: `${c.name} · ${ctx.ds.name}` })),
  ]
  const [kind, target] = [value.slice(0, value.indexOf(':')), value.slice(value.indexOf(':') + 1)]
  const save = () => {
    if (!target) return
    const t: MappingTarget = kind === 'system' ? { kind: 'system', id: target, name: catalog.find((c) => c.id === target)?.name ?? target } : { kind: 'component', id: target }
    const result = setMapping(ctx.source, member.id, { target: t, note: note.trim() || undefined, at: new Date().toISOString() })
    if (!result.ok) { toast({ title: 'The mapping was not saved', description: result.message, variant: 'error' }); return }
    historyStore.append({ kind: 'mapping', title: `Mapped ${member.name} to ${targetLabel(t, byId)}`, detail: note.trim() || undefined, systemId: ctx.ds.id, source: ctx.source })
    toast({ title: `${member.name} mapped to ${targetLabel(t, byId)}`, description: 'Recorded for this project. No code was changed.', variant: 'success' })
  }
  const remove = () => {
    const result = setMapping(ctx.source, member.id, null)
    if (!result.ok) { toast({ title: 'The mapping was not removed', description: result.message, variant: 'error' }); return }
    historyStore.append({ kind: 'mapping', title: `Removed the mapping of ${member.name}`, systemId: ctx.ds.id, source: ctx.source })
  }
  return (
    <div className="mt-2 border-t border-line pt-2">
      {current && <p className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-2"><Check size={13} aria-hidden className="text-emerald-700" /> Mapped to <span className="font-medium text-ink">{targetLabel(current.target, byId)}</span>{current.note && <span className="text-ink-3">· {current.note}</span>}</p>}
      <label htmlFor={id} className="text-[11.5px] font-medium text-ink-3">{current ? 'Change the target' : 'Move its uses to'}</label>
      <div className="mt-1 flex flex-wrap gap-1.5">
        <Select id={id} selectSize="sm" className="min-w-0 flex-1 basis-[180px]" value={value} onChange={(e) => setValue(e.target.value)} options={options} />
        <Input inputSize="sm" className="min-w-0 flex-1 basis-[140px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label={`Note for the mapping of ${member.name}`} />
        <Button size="sm" variant="primary" disabled={!target} onClick={save}>{current ? 'Update' : 'Map'}</Button>
        {current && <Button size="sm" variant="ghost" onClick={remove}>Remove</Button>}
      </div>
    </div>
  )
}

function Candidate({ d, ctx, onGo }: { d: DuplicateCandidate; ctx: ReadyContext; onGo: PageProps['onGo'] }) {
  const byId = new Map(ctx.scan.components.map((c) => [c.id, c]))
  const members = d.components.map((id) => byId.get(id)).filter((c): c is ScannedComponent => !!c)
  const mapped = members.filter((m) => ctx.mappings[m.id]).length
  const kind = ctx.g.classes.get(d.suggested)?.kind
  return (
    <li className="rounded-card border border-line bg-surface shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2 border-b border-line px-5 py-3">
        <div className="min-w-0 flex-1 basis-[280px]">
          <h3 className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold text-ink">
            {[...new Set(members.map((m) => m.name))].slice(0, 4).join(', ')}
            <Badge tone={d.origin === 'scan' ? 'accent' : 'info'}>{d.origin === 'scan' ? 'Found by the scan' : 'Same function'}</Badge>
            {kind && <Badge>{kind}</Badge>}
          </h3>
          <p className="mt-1 text-[12.5px] leading-[1.5] text-ink-2">{d.reason}</p>
        </div>
        <dl className="flex shrink-0 gap-5 text-right">
          <div><dt className="text-[11.5px] text-ink-3">Overall</dt><dd className="tabular text-[15px] font-semibold text-ink">{percent(d.overall)}</dd></div>
          <div><dt className="text-[11.5px] text-ink-3">Mapped</dt><dd className="tabular text-[15px] font-semibold text-ink">{mapped} of {members.length - 1}</dd></div>
        </dl>
      </header>
      <ul className="grid gap-3 p-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))' }}>
        {members.map((m) => {
          const pair = d.pairs.find((p) => p.componentId === m.id && p.versus === d.suggested) ?? d.pairs.find((p) => p.versus === m.id && p.componentId === d.suggested)
          const keep = m.id === d.suggested
          return (
            <li key={m.id} className="min-w-0 rounded-[12px] border border-line bg-surface-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-[13px] font-semibold"><ComponentLink component={m} onGo={onGo} /></h4>
                {keep && <Badge tone="success">Suggested to keep</Badge>}
                {m.deprecated && <Badge tone="warning">Deprecated</Badge>}
              </div>
              <p className="mt-0.5"><FilePath path={m.file} line={m.line} max={46} /></p>
              <p className="tabular mt-0.5 text-[11.5px] text-ink-3">{plural(m.usageCount, 'usage')} · {plural(m.modules.length, 'module')} · {m.exported ? 'exported' : 'not exported'}</p>
              {keep ? (
                <p className="mt-2 border-t border-line pt-2 text-[12px] leading-[1.5] text-ink-2">Suggested because it is {[ctx.scan.modules.find((x) => x.id === m.module)?.kind === 'shared' && 'in a shared module', m.exported && 'exported', `the most used (${m.usageCount})`].filter(Boolean).join(', ')}. Choose another as the target if the team prefers it.</p>
              ) : pair ? (
                <>
                  <dl className="mt-2 space-y-1.5 border-t border-line pt-2">
                    {pair.evidence.map((e) => (
                      <div key={e.key} className="grid grid-cols-[72px_44px_minmax(0,1fr)] items-center gap-2 text-[12px]">
                        <dt className="text-ink-3">{e.label}</dt>
                        <dd className="tabular text-right font-medium text-ink">{e.score === null ? '–' : percent(e.score)}</dd>
                        <dd className="min-w-0">{e.score !== null && <Bar value={e.score} label={`${e.label} ${percent(e.score)}`} />}</dd>
                        <dd className="col-span-3 text-[11.5px] leading-[1.4] text-ink-2">{e.detail}</dd>
                      </div>
                    ))}
                  </dl>
                  <MappingControl member={m} candidate={d} ctx={ctx} />
                </>
              ) : <MappingControl member={m} candidate={d} ctx={ctx} />}
            </li>
          )
        })}
      </ul>
    </li>
  )
}

function Body({ ctx, onGo }: { ctx: ReadyContext; onGo: PageProps['onGo'] }) {
  const [origin, setOrigin] = useState<'all' | 'scan' | 'function'>('all')
  const [state, setState] = useState<'all' | 'open' | 'mapped'>('all')
  const [page, setPage] = useState(1)
  const rows = useMemo(() => ctx.g.duplicates.filter((d) => {
    if (origin !== 'all' && d.origin !== origin) return false
    const pending = d.components.filter((c) => c !== d.suggested && !ctx.mappings[c]).length
    return state === 'all' || (state === 'open' ? pending > 0 : pending === 0)
  }), [ctx.g.duplicates, ctx.mappings, origin, state])
  const slice = pageSlice(rows, page, PER_PAGE)
  if (!ctx.g.duplicates.length) return <EmptyState title="No duplicate candidates" description="The scan found no components with the same name or structure, and no components of the same kind with matching props or styling." />
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SegmentedControl ariaLabel="Found by" size="sm" value={origin} onChange={(v) => { setOrigin(v); setPage(1) }} options={[{ value: 'all', label: 'All' }, { value: 'scan', label: 'Found by the scan' }, { value: 'function', label: 'Same function' }]} />
        <SegmentedControl ariaLabel="Mapping state" size="sm" value={state} onChange={(v) => { setState(v); setPage(1) }} options={[{ value: 'all', label: 'Any state' }, { value: 'open', label: 'Not mapped yet' }, { value: 'mapped', label: 'Fully mapped' }]} />
        <span className="tabular text-[12px] text-ink-3">{plural(rows.length, 'candidate group')}</span>
      </div>
      {rows.length ? <ul className="space-y-4">{slice.items.map((d) => <Candidate key={d.id} d={d} ctx={ctx} onGo={onGo} />)}</ul> : <p className="rounded-card border border-line bg-surface px-4 py-8 text-center text-[12.5px] text-ink-2">No groups match these filters.</p>}
      <div className="mt-3 rounded-card border border-line bg-surface"><Pager {...slice} total={rows.length} noun="Groups" onPage={setPage} /></div>
    </>
  )
}

export default function DuplicatesPage({ onNavigate, onGo }: PageProps) {
  return (
    <GovernanceGate header={HEADER} onNavigate={onNavigate}>
      {(ctx) => (
        <>
          <GovernanceHeader header={HEADER} ctx={ctx} onGo={onGo} summaries={ctx.summaries} />
          <Body ctx={ctx} onGo={onGo} />
          <div className="mt-6"><Note>Structure compares rendered elements and child components; styling compares resolved style values; props compare prop names; function compares the detected component kind, ARIA roles, handlers and hooks. Mappings are kept per project in this browser and included in workspace backups. They appear in reports and version history.</Note></div>
        </>
      )}
    </GovernanceGate>
  )
}
