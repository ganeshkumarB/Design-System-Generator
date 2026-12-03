import { useDeferredValue, useId, useMemo, useState } from 'react'
import type { PageProps } from '../../App'
import { analyzeGovernance } from '../../governance/analyze'
import { RULE_HELP, RULE_LABEL, listText, parseNumberList, parseTextList, validateRules, type GovernanceRules, type RuleId, type Severity } from '../../governance/rules'
import { historyStore, rulesStore } from '../../governance/store'
import { Badge, Button, ConfirmDialog, Field, Input, PageHeader, Select, Switch, Textarea } from '../../components/common'
import { useToast } from '../../hooks/useToast'
import { downloadText } from '../../utils/download'
import { fileStem, formatDateTime } from '../Codebase/helpers'
import { Note } from './governanceUi'
import { defaultRules, useGovernance, type GovernanceContext } from './useGovernance'

const HEADER = {
  title: 'Governance rules',
  description: 'The standards product code is checked against. They start from the active design system; edit any list, make a rule a warning, or turn it off. Rules are kept per design system in this browser.',
}

/** Rule lists as editable text */
interface Draft {
  remBase: string
  enabled: Record<RuleId, boolean>
  severity: Record<RuleId, Severity>
  colors: string; spacing: string; radius: string
  fontSizes: string; fontWeights: string; fontFamilies: string
  shadows: string; variants: string; sizes: string
  namingStyle: 'pascal' | 'custom'; pattern: string; bannedWords: string
}
const IDS: RuleId[] = ['colors', 'spacing', 'radius', 'typography', 'shadows', 'buttonVariants', 'naming']

function toDraft(r: GovernanceRules): Draft {
  return {
    remBase: String(r.remBase),
    enabled: Object.fromEntries(IDS.map((id) => [id, r[id].enabled])) as Record<RuleId, boolean>,
    severity: Object.fromEntries(IDS.map((id) => [id, r[id].severity])) as Record<RuleId, Severity>,
    colors: listText(r.colors.values), spacing: listText(r.spacing.values), radius: listText(r.radius.values),
    fontSizes: listText(r.typography.fontSizes), fontWeights: listText(r.typography.fontWeights), fontFamilies: listText(r.typography.fontFamilies),
    shadows: r.shadows.values.join('\n'), variants: listText(r.buttonVariants.variants), sizes: listText(r.buttonVariants.sizes),
    namingStyle: r.naming.style, pattern: r.naming.pattern, bannedWords: listText(r.naming.bannedWords),
  }
}
function fromDraft(d: Draft, base: GovernanceRules): GovernanceRules {
  const rb = (id: RuleId) => ({ enabled: d.enabled[id], severity: d.severity[id] })
  return {
    ...base,
    updatedAt: new Date().toISOString(),
    remBase: Number(d.remBase),
    colors: { ...rb('colors'), values: parseTextList(d.colors).map((c) => c.toLowerCase()) },
    spacing: { ...rb('spacing'), values: parseNumberList(d.spacing) },
    radius: { ...rb('radius'), values: parseNumberList(d.radius) },
    typography: { ...rb('typography'), fontSizes: parseNumberList(d.fontSizes), fontWeights: parseNumberList(d.fontWeights), fontFamilies: parseTextList(d.fontFamilies) },
    shadows: { ...rb('shadows'), values: parseTextList(d.shadows, /\n+/) },
    buttonVariants: { ...rb('buttonVariants'), variants: parseTextList(d.variants), sizes: parseTextList(d.sizes) },
    naming: { ...rb('naming'), style: d.namingStyle, pattern: d.pattern, bannedWords: parseTextList(d.bannedWords) },
  }
}

function ListField({ label, value, onChange, hint, rows = 2, mono = true }: { label: string; value: string; onChange: (v: string) => void; hint?: string; rows?: number; mono?: boolean }) {
  const id = useId()
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Textarea id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className={mono ? 'font-mono text-[12px]' : undefined} spellCheck={false} />
    </Field>
  )
}

function Editor({ ctx }: { ctx: GovernanceContext }) {
  const { toast } = useToast()
  const [draft, setDraft] = useState<Draft>(() => toDraft(ctx.rules))
  const [confirmReset, setConfirmReset] = useState(false)
  const remId = useId()
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const next = useMemo(() => fromDraft(draft, ctx.rules), [draft, ctx.rules])
  const errors = validateRules(next)
  const dirty = JSON.stringify(toDraft(next)) !== JSON.stringify(toDraft(ctx.rules))
  const deferred = useDeferredValue(next)
  const preview = useMemo(() => {
    if (!ctx.scan || validateRules(deferred).length) return null
    const g = analyzeGovernance({ scan: ctx.scan, ds: ctx.ds, theme: ctx.theme, rules: deferred, deprecations: ctx.deprecations })
    return g.drift!.summary
  }, [deferred, ctx.scan, ctx.ds, ctx.theme, ctx.deprecations])
  const current = ctx.g.drift?.summary
  const count = (s: NonNullable<typeof preview>) => Object.values(s.byCategory).reduce((n, c) => ({ confirmed: n.confirmed + c.confirmed, possible: n.possible + c.possible }), { confirmed: 0, possible: 0 })

  const save = () => {
    if (errors.length) return
    const result = rulesStore.put(ctx.ds.id, next)
    if (!result.ok) { toast({ title: 'Rules not saved', description: result.message, variant: 'error' }); return }
    const changed = IDS.filter((id) => JSON.stringify(next[id]) !== JSON.stringify(ctx.rules[id])).map((id) => RULE_LABEL[id])
    historyStore.append({ kind: 'rules', title: `Updated governance rules for ${ctx.ds.name}`, detail: changed.length ? `Changed: ${changed.join(', ')}` : next.remBase !== ctx.rules.remBase ? `Pixels per rem: ${next.remBase}` : undefined, systemId: ctx.ds.id })
    toast({ title: 'Rules saved', description: 'Drift, health and reports now use them.', variant: 'success' })
  }
  const reset = () => {
    rulesStore.put(ctx.ds.id, null)
    setDraft(toDraft(defaultRules(ctx.ds, ctx.theme)))
    historyStore.append({ kind: 'rules', title: `Reset governance rules for ${ctx.ds.name} to the system's values`, systemId: ctx.ds.id })
    toast({ title: 'Rules reset', description: `They follow ${ctx.ds.name} again.`, variant: 'success' })
  }

  const rule = (id: RuleId, body: React.ReactNode) => (
    <section key={id} aria-labelledby={`rule-${id}`} className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-[240px]">
          <h2 id={`rule-${id}`} className="text-[13.5px] font-semibold text-ink">{RULE_LABEL[id]}</h2>
          <p className="mt-0.5 text-[12px] leading-[1.5] text-ink-2">{RULE_HELP[id]}</p>
        </div>
        <div className="flex items-center gap-3">
          <Select aria-label={`${RULE_LABEL[id]} severity`} selectSize="sm" className="w-[120px]" disabled={!draft.enabled[id]} value={draft.severity[id]} onChange={(e) => set('severity', { ...draft.severity, [id]: e.target.value as Severity })} options={[{ value: 'error', label: 'Error' }, { value: 'warning', label: 'Warning' }]} />
          <Switch checked={draft.enabled[id]} onChange={(v) => set('enabled', { ...draft.enabled, [id]: v })} label={draft.enabled[id] ? 'On' : 'Off'} />
        </div>
      </div>
      {draft.enabled[id] && <div className="mt-3 grid gap-3 md:grid-cols-2">{body}</div>}
    </section>
  )

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3">
        <p className="text-[12.5px] text-ink-2">
          {ctx.customRules ? <>Edited rules for <span className="font-semibold text-ink">{ctx.ds.name}</span>, saved {formatDateTime(ctx.rules.updatedAt)}.</> : <>Read from <span className="font-semibold text-ink">{ctx.ds.name}</span>: they follow the system until you save an edit.</>}
          {dirty && <span className="ml-2"><Badge tone="warning">Unsaved changes</Badge></span>}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => downloadText(`${fileStem(ctx.ds.name)}-governance-rules.json`, JSON.stringify(ctx.rules, null, 2), 'application/json')}>Export JSON</Button>
          <Button size="sm" disabled={!ctx.customRules && !dirty} onClick={() => setConfirmReset(true)}>Reset to the system</Button>
          <Button size="sm" variant="ghost" disabled={!dirty} onClick={() => setDraft(toDraft(ctx.rules))}>Discard</Button>
          <Button size="sm" variant="primary" disabled={!dirty || errors.length > 0} onClick={save}>Save rules</Button>
        </div>
      </div>
      {errors.length > 0 && <div role="alert" className="mb-4 rounded-card border border-red-200 bg-red-50 px-4 py-3 text-[12.5px] text-red-800"><p className="font-semibold">Fix these before saving</p><ul className="mt-1 list-disc pl-5">{errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
      {preview && current && dirty && (() => { const a = count(current); const b = count(preview); return <p role="status" className="mb-4 rounded-card border border-accent-200 bg-accent-50 px-4 py-2.5 text-[12.5px] text-accent-800">With these rules the scan in view would have <span className="tabular font-semibold">{b.confirmed}</span> confirmed and <span className="tabular font-semibold">{b.possible}</span> possible findings (now {a.confirmed} and {a.possible}).</p> })()}

      <div className="space-y-3">
        <section className="rounded-card border border-line bg-surface p-4 shadow-card">
          <Field label="Pixels per rem" htmlFor={remId} hint="Used to read rem values in product code. Browsers default to 16.">
            <Input id={remId} type="number" min={1} max={64} className="w-[120px]" value={draft.remBase} onChange={(e) => set('remBase', e.target.value)} />
          </Field>
        </section>
        {rule('colors', <div className="md:col-span-2"><ListField label="Colours" rows={4} value={draft.colors} onChange={(v) => set('colors', v)} hint="Hex, rgb() or hsl(), separated by commas or new lines. Semantic colours of every theme are included by default." /></div>)}
        {rule('spacing', <ListField label="Spacing in px" value={draft.spacing} onChange={(v) => set('spacing', v)} />)}
        {rule('radius', <ListField label="Radius in px" value={draft.radius} onChange={(v) => set('radius', v)} hint="Include 9999 to allow pills." />)}
        {rule('typography', <>
          <ListField label="Font sizes in px" value={draft.fontSizes} onChange={(v) => set('fontSizes', v)} />
          <ListField label="Font weights" value={draft.fontWeights} onChange={(v) => set('fontWeights', v)} />
          <div className="md:col-span-2"><ListField label="Font families" value={draft.fontFamilies} onChange={(v) => set('fontFamilies', v)} hint="The first family of each stack is compared. Generic families such as sans-serif are always allowed." mono={false} /></div>
        </>)}
        {rule('shadows', <div className="md:col-span-2"><ListField label="Shadows, one per line" rows={4} value={draft.shadows} onChange={(v) => set('shadows', v)} /></div>)}
        {rule('buttonVariants', <>
          <ListField label="Variants" value={draft.variants} onChange={(v) => set('variants', v)} hint="Values of variant, kind, appearance and similar props on button components." />
          <ListField label="Sizes" value={draft.sizes} onChange={(v) => set('sizes', v)} />
        </>)}
        {rule('naming', <>
          <Field label="Names must be">
            <Select aria-label="Naming style" value={draft.namingStyle} onChange={(e) => set('namingStyle', e.target.value as Draft['namingStyle'])} options={[{ value: 'pascal', label: 'PascalCase' }, { value: 'custom', label: 'A custom pattern' }]} />
          </Field>
          {draft.namingStyle === 'custom' ? <ListField label="Pattern (regular expression)" rows={1} value={draft.pattern} onChange={(v) => set('pattern', v)} /> : <span />}
          <div className="md:col-span-2"><ListField label="Words not allowed in a name" value={draft.bannedWords} onChange={(v) => set('bannedWords', v)} hint="Whole words, any case: New matches NewCard but not Newsletter." mono={false} /></div>
        </>)}
      </div>

      <ConfirmDialog open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset the rules?" description={`Every list goes back to the values read from ${ctx.ds.name}, and the rules follow the system again. Your edits are not kept, but the change history records the reset.`} confirmLabel="Reset rules" tone="danger" onConfirm={() => { setConfirmReset(false); reset() }} />
    </>
  )
}

export default function RulesPage(_props: PageProps) {
  const { ctx } = useGovernance()
  return (
    <>
      <PageHeader title={HEADER.title} description={HEADER.description} />
      <Editor key={`${ctx.ds.id}:${ctx.rules.updatedAt}:${ctx.customRules}`} ctx={ctx} />
      <div className="mt-6"><Note>Rules are checked by static reading of the scanned source. They never block a build or change code: there is no CI or editor integration. Values that rely on configuration the scan cannot read are reported as possible, not confirmed.</Note></div>
    </>
  )
}
