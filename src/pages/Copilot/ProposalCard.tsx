/**
 * Proposals: every change the copilot prepares is shown here first and applied only when the user accepts
 * it. Token proposals are recomputed against the current system, so the preview is what accepting would do.
 */
import { useMemo, useState } from 'react'
import { Check, ExternalLink, RotateCcw, TriangleAlert, X } from 'lucide-react'
import type { PageProps } from '../../App'
import { Badge, Button, ColorInput, ColorSwatch, ConfirmDialog, DsPreview, Input, NumberInput, Select, SegmentedControl, Switch } from '../../components/common'
import { ComponentRenderer } from '../../component-generator/render/ComponentRenderer'
import { componentLibrary } from '../../component-generator/store/componentLibraryStore'
import type { ComponentDefinition, StateName } from '../../component-generator/types/component.types'
import { BASE_LABEL, buildComponent, componentChanges, componentTokenDependencies, describeComponent, validateComponent, type ComponentSpec, type Feature, type Look, type Shape } from '../../copilot/component'
import { copilotStore } from '../../copilot/store'
import { affectedComponents, applyTokenOperation, contrastShifts, describeOperation, diffSystems, OPERATION_LABEL, validateOperation, type ColourRole, type NeutralTint, type ProductTokenUse, type TokenOperation } from '../../copilot/tokens'
import type { Proposal } from '../../copilot/types'
import { SCALE_RATIOS } from '../../engine/typography'
import { useToast } from '../../hooks/useToast'
import { useDesignSystem } from '../../store/designSystemStore'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { cx } from '../../utils/format'
import { logActivity } from '../../workspace/activity'
import { FilePath, GoLink } from '../Codebase/codebaseUi'

export interface ProposalEnv {
  ds: DesignSystem
  theme: Theme
  library: ComponentDefinition[]
  libraryById: Record<string, ComponentDefinition>
  productUses: ProductTokenUse[]
  productById: Map<string, { name: string; file: string }>
  onGo: PageProps['onGo']
}

type ProposalOf<K extends Proposal['kind']> = Extract<Proposal, { kind: K }>

const STATUS = { pending: { tone: 'info', text: 'Waiting for review' }, accepted: { tone: 'success', text: 'Accepted' }, rejected: { tone: 'neutral', text: 'Rejected' } } as const
const now = () => new Date().toISOString()
const isColour = (v?: string) => !!v && /^(#|rgb|hsl)/i.test(v)

function Shell({ proposal, kind, children, actions }: { proposal: Proposal; kind: string; children: React.ReactNode; actions?: React.ReactNode }) {
  const headingId = `${proposal.id}-title`
  return (
    <article aria-labelledby={headingId} className={cx('overflow-hidden rounded-card border bg-surface', proposal.status === 'pending' ? 'border-accent-200' : 'border-line')}>
      <header className="flex flex-wrap items-center gap-2 border-b border-line bg-slate-50/70 px-3 py-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-ink-4">Proposal · {kind}</span>
        <h3 id={headingId} className="text-[13.5px] font-semibold text-ink">{proposal.title}</h3>
        <Badge tone={proposal.undoneAt ? 'neutral' : STATUS[proposal.status].tone} className="ml-auto">{proposal.undoneAt ? 'Undone' : STATUS[proposal.status].text}</Badge>
      </header>
      <div className="space-y-3 p-3">{children}</div>
      {actions && <footer className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2">{actions}</footer>}
    </article>
  )
}

function Section({ title, count, children, open = true }: { title: string; count?: number; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group">
      <summary className="cursor-pointer select-none text-[12px] font-semibold text-ink-2">{title}{count !== undefined && <span className="ml-1 font-normal text-ink-4">({count})</span>}</summary>
      <div className="mt-1.5">{children}</div>
    </details>
  )
}

function Outcome({ proposal }: { proposal: Proposal }) {
  if (proposal.status === 'pending') return null
  return <p className="text-[12.5px] text-ink-2">{proposal.status === 'accepted' ? 'Applied' : 'Not applied'}{proposal.decidedAt && ` on ${new Date(proposal.decidedAt).toLocaleString()}`}{proposal.outcome && `. ${proposal.outcome}`}</p>
}

// ── Token proposals ───────────────────────────────────────────────────────────

const TINTS: { value: NeutralTint; label: string }[] = [{ value: 'brand', label: 'Primary hue' }, { value: 'pure', label: 'Pure grey' }, { value: 'warm', label: 'Warm' }, { value: 'cool', label: 'Cool' }]
const ROLES: ColourRole[] = ['primary', 'secondary', 'neutral', 'success', 'warning', 'error', 'info']

/** A fix that recolours a fill (background, border, ring) rather than the text on it changes how the component looks */
const changesFill = (token: string) => !/(^|[.-])(text|on|label|foreground|fg|icon|placeholder)([.-]|$)/.test(token)

function OperationEditor({ op, original, onChange, disabled }: { op: TokenOperation; original: TokenOperation; onChange: (op: TokenOperation) => void; disabled: boolean }) {
  switch (op.kind) {
    case 'neutral-palette':
      return <label className="flex items-center gap-2 text-[12.5px] text-ink-2">Tint <Select selectSize="sm" disabled={disabled} value={op.tint} onChange={(e) => onChange({ ...op, tint: e.target.value as NeutralTint })} options={TINTS} className="w-40" /></label>
    case 'scale-spacing': case 'scale-radius':
      return <label className="flex items-center gap-2 text-[12.5px] text-ink-2">Change by <NumberInput inputSize="sm" disabled={disabled} value={Math.round((op.factor - 1) * 100)} onChange={(v) => onChange({ ...op, factor: Math.round((1 + v / 100) * 1000) / 1000 })} unit="%" step={5} min={-75} max={300} className="w-28" /></label>
    case 'dark-theme':
      return <p className="text-[12.5px] text-ink-3">{op.regenerate ? 'The existing dark theme is replaced; its customised semantic tokens are recalculated.' : 'A dark theme is added.'}</p>
    case 'set-colour':
      return (
        <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-ink-2">
          <label className="flex items-center gap-2">Role <Select selectSize="sm" disabled={disabled} value={op.role} onChange={(e) => onChange({ ...op, role: e.target.value as ColourRole })} options={ROLES.map((r) => ({ value: r, label: r }))} className="w-32" /></label>
          <ColorInput size="sm" label="New colour" value={op.hex} onChange={(hex) => onChange({ ...op, hex })} />
          <Switch checked={op.regenerateThemes} disabled={disabled} onChange={(v) => onChange({ ...op, regenerateThemes: v })} label="Re-pick theme shades for contrast" />
        </div>
      )
    case 'type-scale':
      return (
        <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-ink-2">
          <label className="flex items-center gap-2">Ratio <Select selectSize="sm" disabled={disabled} value={String(op.ratio)} onChange={(e) => onChange({ ...op, ratio: Number(e.target.value) })} options={SCALE_RATIOS.map((r) => ({ value: String(r.value), label: r.label }))} className="w-48" /></label>
          <label className="flex items-center gap-2">Base <NumberInput inputSize="sm" disabled={disabled} value={op.baseSize} onChange={(v) => onChange({ ...op, baseSize: v })} unit="px" min={10} max={24} className="w-24" /></label>
        </div>
      )
    case 'contrast-fixes': {
      const all = original.kind === 'contrast-fixes' ? original.fixes : op.fixes
      const on = new Set(op.fixes.map((f) => `${f.themeId}|${f.token}`))
      return (
        <fieldset className="space-y-1 text-[12px] text-ink-2">
          <legend className="mb-1 text-ink-3">Fixes to include. Each points a semantic token at the shade the audit found to pass.</legend>
          {all.map((f) => {
            const k = `${f.themeId}|${f.token}`
            return (
              <label key={k} className="flex items-start gap-2">
                <input type="checkbox" className="mt-0.5 accent-accent-600" disabled={disabled} checked={on.has(k)} onChange={() => onChange({ ...op, fixes: on.has(k) ? op.fixes.filter((x) => `${x.themeId}|${x.token}` !== k) : all.filter((x) => on.has(`${x.themeId}|${x.token}`) || `${x.themeId}|${x.token}` === k) })} />
                <span><span className="font-mono text-[11.5px]">{f.token}</span> · {f.label}{changesFill(f.token) && <span className="ml-1 text-amber-900">Recolours a fill, not text: check the look before accepting.</span>}</span>
              </label>
            )
          })}
        </fieldset>
      )
    }
  }
}

const ROW_LIMIT = 30

function TokenProposal({ proposal, conversationId, env }: { proposal: ProposalOf<'tokens'>; conversationId: string; env: ProposalEnv }) {
  const { updateActive, saveVersion, versionsOf, restoreVersion } = useDesignSystem()
  const { toast } = useToast()
  const [op, setOp] = useState(proposal.op)
  const [allRows, setAllRows] = useState(false)
  const [confirmRestore, setConfirmRestore] = useState(false)
  const pending = proposal.status === 'pending'
  const otherSystem = proposal.systemId !== env.ds.id
  const invalid = validateOperation(op)
  const preview = useMemo(() => {
    if (!pending || otherSystem || invalid) return null
    const after = applyTokenOperation(env.ds, op)
    const rows = diffSystems(env.ds, after)
    return { rows, affected: affectedComponents(rows, env.library, env.productUses, env.productById), contrast: contrastShifts(env.ds, after) }
  }, [pending, otherSystem, invalid, env.ds, env.library, env.productUses, env.productById, op])
  const stale = pending && !otherSystem && env.ds.updatedAt !== proposal.baseUpdatedAt
  const snapshot = proposal.status === 'accepted' && proposal.outcome ? versionsOf(proposal.systemId).find((v) => proposal.outcome!.includes(`“${v.label}”`)) : undefined

  const accept = () => {
    if (!preview) return
    const label = `Before Copilot: ${proposal.title} · ${new Date().toLocaleTimeString()}`
    saveVersion(env.ds.id, label)
    updateActive((d) => applyTokenOperation(d, op))
    logActivity({ kind: 'tokens', title: `Copilot change applied: ${describeOperation(op, env.ds)}`, detail: `${preview.rows.length} token values changed`, href: '#/copilot' })
    copilotStore.updateProposal(conversationId, { ...proposal, op, status: 'accepted', decidedAt: now(), outcome: `${preview.rows.length} token values changed. Version “${label}” was saved first.` })
    toast({ title: 'Token change applied', description: 'The version before it was saved and can be restored.', variant: 'success' })
  }
  const reject = () => copilotStore.updateProposal(conversationId, { ...proposal, status: 'rejected', decidedAt: now() })
  const rollback = () => {
    setConfirmRestore(false)
    if (!snapshot) return
    restoreVersion(snapshot.id)
    copilotStore.updateProposal(conversationId, { ...proposal, undoneAt: now(), outcome: `${proposal.outcome} Rolled back on ${new Date().toLocaleString()} by restoring that version.` })
    toast({ title: 'Version restored', variant: 'info' })
  }

  const rows = preview?.rows ?? []
  const shown = allRows ? rows : rows.slice(0, ROW_LIMIT)
  const direct = rows.filter((r) => r.how === 'direct').length
  const affected = preview?.affected
  return (
    <Shell proposal={proposal} kind={OPERATION_LABEL[op.kind]} actions={pending ? (
      <>
        <Button size="sm" variant="primary" icon={<Check size={14} />} disabled={!preview || rows.length === 0} onClick={accept}>Accept and apply</Button>
        <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={reject}>Reject</Button>
        <span className="text-[11.5px] text-ink-4">{otherSystem ? 'Prepared for another design system; switch back to it to apply.' : invalid ?? (rows.length === 0 ? 'This change would not alter any token.' : 'A version is saved before applying, so it can be restored.')}</span>
      </>
    ) : snapshot && !proposal.undoneAt ? <Button size="sm" variant="ghost" icon={<RotateCcw size={14} />} onClick={() => setConfirmRestore(true)}>Restore the version before this change</Button> : undefined}>
      <p className="text-[13px] text-ink">{describeOperation(op, env.ds)}</p>
      <Outcome proposal={proposal} />
      {pending && (
        <>
          <OperationEditor op={op} original={proposal.op} onChange={setOp} disabled={otherSystem} />
          {proposal.assumptions.length > 0 && <ul className="list-disc space-y-0.5 pl-4 text-[12px] text-ink-3">{proposal.assumptions.map((a) => <li key={a}>Assumed: {a}</li>)}</ul>}
          {stale && <p className="flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[12px] text-amber-900"><TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden />The design system changed after this was proposed. The preview below is recalculated against its current state.</p>}
        </>
      )}
      {preview && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[['Token values', rows.length], ['Changed directly', direct], ['Through references', rows.length - direct], ['Components affected', (affected?.system.length ?? 0) + (affected?.saved.length ?? 0) + (affected?.product.length ?? 0)]].map(([l, v]) => (
              <div key={l} className="rounded-control border border-line px-2.5 py-1.5"><p className="text-[11px] text-ink-4">{l}</p><p className="text-[15px] font-semibold tabular-nums text-ink">{v}</p></div>
            ))}
          </div>
          <Section title="Current → proposed" count={rows.length}>
            <div className="max-h-72 overflow-auto rounded-control border border-line">
              <table className="w-full text-left text-[12px]">
                <thead className="sticky top-0 bg-slate-50 text-[11px] text-ink-4"><tr><th className="px-2 py-1 font-medium">Token</th><th className="px-2 py-1 font-medium">Current</th><th className="px-2 py-1 font-medium">Proposed</th><th className="px-2 py-1 font-medium">How</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {shown.map((r) => (
                    <tr key={`${r.theme ?? ''}|${r.path}`}>
                      <td className="px-2 py-1 font-mono text-[11.5px] text-ink">{r.path}{r.theme && <span className="ml-1 font-sans text-ink-4">· {r.theme}</span>}</td>
                      <td className="px-2 py-1 font-mono text-[11.5px] text-ink-3"><span className="inline-flex items-center gap-1">{isColour(r.before) && <ColorSwatch color={r.before!} size={11} />}{r.before ?? '—'}</span></td>
                      <td className="px-2 py-1 font-mono text-[11.5px] text-ink"><span className="inline-flex items-center gap-1">{isColour(r.after) && <ColorSwatch color={r.after!} size={11} />}{r.after ?? 'removed'}</span></td>
                      <td className="px-2 py-1 text-ink-3">{r.how === 'direct' ? (r.kind === 'changed' ? 'value' : r.kind) : <>via <span className="font-mono text-[11px]">{r.via.join(', ')}</span></>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > ROW_LIMIT && <Button size="xs" variant="ghost" className="mt-1" onClick={() => setAllRows((v) => !v)}>{allRows ? 'Show fewer' : `Show all ${rows.length}`}</Button>}
          </Section>
          {affected && (
            <Section title="Affected components" count={affected.system.length + affected.saved.length + affected.product.length} open={false}>
              <div className="grid gap-3 text-[12px] sm:grid-cols-3">
                <div><p className="mb-1 font-medium text-ink-2">Design system ({affected.system.length})</p><ul className="space-y-0.5">{affected.system.slice(0, 12).map((c) => <li key={c.id}><GoLink href={`#/components?c=${c.id}`} onGo={env.onGo} className="text-ink hover:underline">{c.name}</GoLink> <span className="text-ink-4">· {c.tokens.slice(0, 2).join(', ')}</span></li>)}</ul></div>
                <div><p className="mb-1 font-medium text-ink-2">Saved components ({affected.saved.length})</p><ul className="space-y-0.5">{affected.saved.slice(0, 12).map((c) => <li key={c.id}><GoLink href={`#/cg-builder?id=${c.id}`} onGo={env.onGo} className="text-ink hover:underline">{c.name}</GoLink></li>)}</ul>{affected.saved.length === 0 && <p className="text-ink-4">None read these tokens.</p>}</div>
                <div><p className="mb-1 font-medium text-ink-2">Product code ({affected.product.length})</p><ul className="space-y-1">{affected.product.slice(0, 12).map((c) => <li key={c.id}><span className="text-ink">{c.name}</span>{c.file && <FilePath path={c.file} max={34} />}</li>)}</ul>{affected.product.length === 0 && <p className="text-ink-4">{env.productUses.length ? 'No scanned component references these tokens by CSS variable.' : 'No scan in context.'}</p>}</div>
              </div>
            </Section>
          )}
          {preview.contrast.worse.length + preview.contrast.better.length > 0 && (
            <Section title="Accessibility impact" count={preview.contrast.worse.length + preview.contrast.better.length}>
              {preview.contrast.worse.length > 0 && <ul className="space-y-0.5 text-[12px] text-amber-900">{preview.contrast.worse.map((s) => <li key={`${s.theme}|${s.label}`}>Worse: {s.theme} · {s.label}: {s.before} → {s.after}{s.ratioAfter !== null && ` (${s.ratioAfter}:1, needs ${s.required}:1)`}</li>)}</ul>}
              {preview.contrast.better.length > 0 && <p className="text-[12px] text-emerald-800">{preview.contrast.better.length} contrast check{preview.contrast.better.length === 1 ? '' : 's'} improve.</p>}
            </Section>
          )}
        </>
      )}
      <ConfirmDialog open={confirmRestore} onClose={() => setConfirmRestore(false)} title="Restore the earlier version?" description={`The design system goes back to “${snapshot?.label}”. Anything changed since then is undone too; the current state is kept as an automatic version.`} confirmLabel="Restore" onConfirm={rollback} />
    </Shell>
  )
}

// ── Component proposals ───────────────────────────────────────────────────────

function Preview({ def, env, label }: { def: ComponentDefinition; env: ProposalEnv; label?: string }) {
  const [variantId, setVariantId] = useState(def.defaultVariantId)
  const [sizeId, setSizeId] = useState(def.defaultSizeId)
  const [state, setState] = useState<StateName>('default')
  const v = def.variants.some((x) => x.id === variantId) ? variantId : def.defaultVariantId
  const s = def.sizes.some((x) => x.id === sizeId) ? sizeId : def.defaultSizeId
  const st = def.states.includes(state) ? state : 'default'
  return (
    <div className="min-w-0 flex-1">
      {label && <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-4">{label}</p>}
      <DsPreview ds={env.ds} theme={env.theme} className="flex min-h-[150px] items-start justify-center overflow-auto rounded-control border border-line p-5">
        <ComponentRenderer def={def} ds={env.ds} theme={env.theme} ctx={{ variantId: v, sizeId: s, state: st, viewportWidth: 600, library: env.libraryById }} />
      </DsPreview>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {def.variants.length > 1 && <Select selectSize="sm" aria-label="Preview variant" value={v} onChange={(e) => setVariantId(e.target.value)} options={def.variants.map((x) => ({ value: x.id, label: x.name }))} className="w-36" />}
        {def.sizes.length > 1 && <Select selectSize="sm" aria-label="Preview size" value={s} onChange={(e) => setSizeId(e.target.value)} options={def.sizes.map((x) => ({ value: x.id, label: x.name }))} className="w-28" />}
        {def.states.length > 1 && <Select selectSize="sm" aria-label="Preview state" value={st} onChange={(e) => setState(e.target.value as StateName)} options={def.states.map((x) => ({ value: x, label: x }))} className="w-28" />}
      </div>
    </div>
  )
}

function SpecTable({ def, env }: { def: ComponentDefinition; env: ProposalEnv }) {
  const d = describeComponent(def)
  const deps = componentTokenDependencies(def, env.ds)
  const unknown = deps.filter((t) => !t.known)
  const rows: Array<[string, React.ReactNode]> = [
    ['Category', def.category],
    ['Structure', d.nodes.join(' · ')],
    ['Props', d.props.join(', ') || '—'],
    ['Variants', d.variants.join(', ')],
    ['Sizes', d.sizes.join(', ')],
    ['States', d.states.join(', ')],
    ['Interactions', d.interactions.join('; ') || '—'],
    ['Token dependencies', <span key="t" className="font-mono text-[11px]">{deps.map((t) => t.path).join(', ') || '—'}{unknown.length > 0 && <span className="ml-1 font-sans text-red-700">· {unknown.length} not defined in {env.ds.name}</span>}</span>],
  ]
  return <dl className="grid grid-cols-[minmax(96px,auto)_1fr] gap-x-3 gap-y-1 text-[12px]">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-4">{k}</dt><dd className="min-w-0 break-words text-ink-2">{v}</dd></div>)}</dl>
}

const FEATURES: Feature[] = ['search', 'multi-select', 'clear', 'icon', 'label', 'helper-text', 'tooltip', 'floating-label', 'clickable', 'close']
const LOOKS: Look[] = ['filled', 'outline', 'ghost', 'soft', 'elevated', 'glass', 'gradient', 'minimal', 'underline', 'solid']
const SIZES = ['xs', 'sm', 'md', 'lg', 'xl']

function SpecEditor({ spec, onChange }: { spec: ComponentSpec; onChange: (s: ComponentSpec) => void }) {
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  return (
    <div className="space-y-2.5 rounded-control border border-line p-2.5 text-[12.5px] text-ink-2">
      <div className="flex flex-wrap gap-3">
        <label className="flex items-center gap-2">Name <Input inputSize="sm" value={spec.name} onChange={(e) => onChange({ ...spec, name: e.target.value })} className="w-48" /></label>
        <label className="flex items-center gap-2">Look <Select selectSize="sm" value={spec.look ?? ''} onChange={(e) => onChange({ ...spec, look: (e.target.value || null) as Look | null })} options={[{ value: '', label: 'Default' }, ...LOOKS.map((l) => ({ value: l, label: l }))]} className="w-32" /></label>
        <div className="flex items-center gap-2">Shape <SegmentedControl<'none' | Shape> size="sm" ariaLabel="Shape" value={spec.shape ?? 'none'} onChange={(v) => onChange({ ...spec, shape: v === 'none' ? null : v })} options={[{ value: 'none', label: 'Default' }, { value: 'rounded', label: 'Rounded' }, { value: 'pill', label: 'Pill' }, { value: 'square', label: 'Square' }]} /></div>
      </div>
      <fieldset><legend className="mb-1 text-ink-3">Features</legend><div className="flex flex-wrap gap-x-3 gap-y-1">{FEATURES.map((f) => <label key={f} className="flex items-center gap-1.5"><input type="checkbox" checked={spec.features.includes(f)} onChange={() => onChange({ ...spec, features: toggle(spec.features, f) })} className="accent-accent-600" />{f}</label>)}</div></fieldset>
      <fieldset><legend className="mb-1 text-ink-3">Sizes</legend><div className="flex flex-wrap gap-x-3">{SIZES.map((s) => <label key={s} className="flex items-center gap-1.5"><input type="checkbox" checked={spec.sizes.includes(s)} onChange={() => onChange({ ...spec, sizes: toggle(spec.sizes, s) })} className="accent-accent-600" />{s}</label>)}</div><p className="mt-0.5 text-[11.5px] text-ink-4">None ticked keeps the starting point's sizes.</p></fieldset>
      <label className="flex flex-wrap items-center gap-2">Variants <Input inputSize="sm" value={spec.variants.join(', ')} onChange={(e) => onChange({ ...spec, variants: e.target.value.split(',').map((v) => v.trim()).filter(Boolean) })} placeholder="primary, secondary, danger" className="w-64" /></label>
    </div>
  )
}

function Notes({ notes }: { notes: Array<{ kind: string; text: string }> }) {
  if (!notes.length) return null
  return <ul className="space-y-0.5 text-[12px]">{notes.map((n) => <li key={n.text} className={n.kind === 'limit' ? 'text-amber-900' : 'text-ink-3'}>{n.kind === 'limit' ? 'Not supported: ' : n.kind === 'assumption' ? 'Assumed: ' : ''}{n.text}</li>)}</ul>
}

function ComponentProposal({ proposal, conversationId, env }: { proposal: ProposalOf<'component'>; conversationId: string; env: ProposalEnv }) {
  const { toast } = useToast()
  const [edited, setEdited] = useState<ComponentSpec | null>(null)
  const [editing, setEditing] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const pending = proposal.status === 'pending'
  const slugs = useMemo(() => env.library.map((d) => d.slug), [env.library])
  const built = useMemo(() => (edited ? buildComponent(edited, env.ds, slugs) : { def: proposal.def, notes: proposal.notes, from: proposal.from }), [edited, env.ds, slugs, proposal.def, proposal.notes, proposal.from])
  const validation = useMemo(() => (pending ? validateComponent(built.def, env.ds, env.libraryById) : null), [pending, built.def, env.ds, env.libraryById])
  const saved = env.libraryById[proposal.def.id]

  const accept = () => {
    componentLibrary.upsert(built.def)
    copilotStore.updateProposal(conversationId, { ...proposal, spec: edited ?? proposal.spec, def: built.def, notes: built.notes, status: 'accepted', decidedAt: now(), outcome: `Saved to My components as ${built.def.name}.` })
    toast({ title: `${built.def.name} saved`, description: 'Open it in the builder to keep editing.', variant: 'success' })
  }
  const reject = () => copilotStore.updateProposal(conversationId, { ...proposal, status: 'rejected', decidedAt: now() })
  const remove = () => {
    setConfirmRemove(false)
    componentLibrary.remove(proposal.def.id)
    copilotStore.updateProposal(conversationId, { ...proposal, undoneAt: now(), outcome: `${proposal.outcome ?? ''} Removed again on ${new Date().toLocaleString()}.`.trim() })
  }

  return (
    <Shell proposal={proposal} kind={`New ${BASE_LABEL[proposal.spec.base].toLowerCase()}`} actions={pending ? (
      <>
        <Button size="sm" variant="primary" icon={<Check size={14} />} disabled={!validation?.valid} onClick={accept}>Accept and save</Button>
        <Button size="sm" variant="secondary" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>{editing ? 'Done editing' : 'Edit'}</Button>
        <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={reject}>Reject</Button>
        <span className="text-[11.5px] text-ink-4">{validation && !validation.valid ? `${validation.errors} validation error${validation.errors === 1 ? '' : 's'} to fix first.` : 'Saved to My components; nothing else changes.'}</span>
      </>
    ) : saved && !proposal.undoneAt ? (
      <>
        <GoLink href={`#/cg-builder?id=${saved.id}`} onGo={env.onGo} className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-line px-3 text-[12.5px] text-ink hover:bg-slate-50"><ExternalLink size={13} aria-hidden />Open in the builder</GoLink>
        <Button size="sm" variant="ghost" icon={<RotateCcw size={14} />} onClick={() => setConfirmRemove(true)}>Remove from My components</Button>
      </>
    ) : undefined}>
      <Outcome proposal={proposal} />
      {pending && (
        <>
          <p className="text-[12px] text-ink-3">Built from <span className="font-medium text-ink-2">{built.from}</span> with this project's tokens. Every value below is a starting point you can change in the builder.</p>
          <Preview key={built.def.id} def={built.def} env={env} />
          {editing && <SpecEditor spec={edited ?? proposal.spec} onChange={setEdited} />}
          <Section title="Specification"><SpecTable def={built.def} env={env} /></Section>
          <Notes notes={built.notes} />
          {validation && validation.issues.length > 0 && (
            <Section title="Validation" count={validation.issues.length} open={!validation.valid}>
              <ul className="space-y-0.5 text-[12px]">{validation.issues.map((i) => <li key={i.id} className={i.severity === 'error' ? 'text-red-700' : 'text-amber-900'}>{i.severity}: {i.message}</li>)}</ul>
            </Section>
          )}
        </>
      )}
      <ConfirmDialog open={confirmRemove} onClose={() => setConfirmRemove(false)} title={`Remove ${saved?.name ?? 'this component'}?`} description="It is deleted from My components, including any edits made in the builder since it was saved." confirmLabel="Remove" tone="danger" onConfirm={remove} />
    </Shell>
  )
}

function ModifyProposal({ proposal, conversationId, env }: { proposal: ProposalOf<'modify-component'>; conversationId: string; env: ProposalEnv }) {
  const { toast } = useToast()
  const [confirmUndo, setConfirmUndo] = useState(false)
  const pending = proposal.status === 'pending'
  const current = env.libraryById[proposal.componentId]
  const changes = useMemo(() => proposal.changes ?? componentChanges(proposal.before, proposal.after), [proposal.changes, proposal.before, proposal.after])
  const changedSince = !!current && current.updatedAt !== proposal.before.updatedAt
  const blocked = pending ? (!current ? 'The component was deleted after this was proposed.' : changedSince ? 'The component was edited after this was proposed. Ask again so the change is prepared against its current version.' : null) : null

  const accept = () => {
    const after = { ...proposal.after, updatedAt: now() }
    componentLibrary.upsert(after)
    copilotStore.updateProposal(conversationId, { ...proposal, after, changes, status: 'accepted', decidedAt: now(), outcome: `${changes.length} change${changes.length === 1 ? '' : 's'} saved to ${after.name}.` })
    toast({ title: `${after.name} updated`, variant: 'success' })
  }
  const reject = () => copilotStore.updateProposal(conversationId, { ...proposal, changes, status: 'rejected', decidedAt: now() })
  const undo = () => {
    setConfirmUndo(false)
    componentLibrary.upsert({ ...proposal.before, updatedAt: now() })
    copilotStore.updateProposal(conversationId, { ...proposal, undoneAt: now(), outcome: `${proposal.outcome ?? ''} Undone on ${new Date().toLocaleString()}.`.trim() })
  }

  return (
    <Shell proposal={proposal} kind="Component change" actions={pending ? (
      <>
        <Button size="sm" variant="primary" icon={<Check size={14} />} disabled={!!blocked || changes.length === 0} onClick={accept}>Accept and save</Button>
        <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={reject}>Reject</Button>
        {blocked && <span className="text-[11.5px] text-amber-900">{blocked}</span>}
      </>
    ) : proposal.status === 'accepted' && current && !proposal.undoneAt ? <Button size="sm" variant="ghost" icon={<RotateCcw size={14} />} onClick={() => setConfirmUndo(true)}>Undo this change</Button> : undefined}>
      <Outcome proposal={proposal} />
      <Section title="Changed properties" count={changes.length}>
        {changes.length ? (
          <table className="w-full text-left text-[12px]"><thead className="text-[11px] text-ink-4"><tr><th className="py-0.5 pr-2 font-medium">What</th><th className="py-0.5 pr-2 font-medium">Current</th><th className="py-0.5 font-medium">Proposed</th></tr></thead>
            <tbody className="divide-y divide-line">{changes.map((c) => <tr key={c.what}><td className="py-1 pr-2 text-ink-2">{c.what}</td><td className="py-1 pr-2 font-mono text-[11.5px] text-ink-3">{c.before}</td><td className="py-1 font-mono text-[11.5px] text-ink">{c.after}</td></tr>)}</tbody>
          </table>
        ) : <p className="text-[12px] text-ink-3">The request did not change anything.</p>}
      </Section>
      {pending && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Preview def={proposal.before} env={env} label="Current" />
          <Preview def={proposal.after} env={env} label="Proposed" />
        </div>
      )}
      <Notes notes={proposal.notes} />
      <ConfirmDialog open={confirmUndo} onClose={() => setConfirmUndo(false)} title="Undo this change?" description={`${current?.name} goes back to how it was before the copilot changed it. Edits made in the builder since then are lost.`} confirmLabel="Undo" onConfirm={undo} />
    </Shell>
  )
}

export function ProposalCard({ proposal, conversationId, env }: { proposal: Proposal | undefined; conversationId: string; env: ProposalEnv }) {
  if (!proposal) return <p className="text-[12px] text-ink-4">This proposal is no longer stored.</p>
  switch (proposal.kind) {
    case 'tokens': return <TokenProposal proposal={proposal} conversationId={conversationId} env={env} />
    case 'component': return <ComponentProposal proposal={proposal} conversationId={conversationId} env={env} />
    case 'modify-component': return <ModifyProposal proposal={proposal} conversationId={conversationId} env={env} />
  }
}
