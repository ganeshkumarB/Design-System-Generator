import { useDeferredValue, useId, useMemo, useState } from 'react'
import { CircleAlert, Download, Info, TriangleAlert } from 'lucide-react'
import type { PageProps } from '../../App'
import { analyzeImpact, describeChange, impactMarkdown, type ImpactContext, type ImpactReport, type ImpactTarget, type ProposedChange } from '../../governance/impact'
import { historyStore } from '../../governance/store'
import { buildTokenIndex } from '../../engine/tokenModel'
import { isValidHex } from '../../engine/color'
import { setTokenValue } from '../../engine/tokenEdits'
import { Badge, Button, ConfirmDialog, Field, Input, PageHeader, SearchInput, SegmentedControl, Select } from '../../components/common'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { useToast } from '../../hooks/useToast'
import { useDesignSystem } from '../../store/designSystemStore'
import { downloadText } from '../../utils/download'
import { cx } from '../../utils/format'
import { ComponentPicker, FilePath, ScanBar } from '../Codebase/codebaseUi'
import { fileStem, plural } from '../Codebase/helpers'
import { saveVersion } from './actions'
import { Note, StandardLine, ValueText } from './governanceUi'
import { useGovernance, type GovernanceContext } from './useGovernance'

const HEADER = {
  title: 'Change impact',
  description: 'Before a token or component changes, see every component, file, module, variant, icon and dependent token it reaches, and what would break. Approving records the decision; only design system token values can be applied, and a version is saved first.',
}
type Kind = ImpactTarget['kind']
type ChangeKind = ProposedChange['kind'] | 'none'
const TOKEN_CHANGES: Array<{ value: ChangeKind; label: string }> = [{ value: 'none', label: 'Just show what depends on it' }, { value: 'value', label: 'Change its value' }, { value: 'rename', label: 'Rename it' }, { value: 'remove', label: 'Remove it' }]
const COMPONENT_CHANGES: Array<{ value: ChangeKind; label: string }> = [{ value: 'none', label: 'Just show what depends on it' }, { value: 'restyle', label: 'Change how it looks' }, { value: 'remove-prop', label: 'Remove a prop' }, { value: 'rename', label: 'Rename it' }, { value: 'remove', label: 'Remove it' }]
const LEVEL: Record<ImpactReport['breaking'][number]['level'], { label: string; tone: 'danger' | 'warning' | 'info'; icon: typeof TriangleAlert }> = {
  breaking: { label: 'Breaking', tone: 'danger', icon: TriangleAlert },
  risk: { label: 'Risk', tone: 'warning', icon: CircleAlert },
  info: { label: 'Note', tone: 'info', icon: Info },
}

function Section({ title, count, children, empty }: { title: string; count: number; children: React.ReactNode; empty: string }) {
  return (
    <section className="rounded-card border border-line bg-surface shadow-card">
      <h3 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">{title} <span className="tabular font-normal text-ink-3">{count.toLocaleString()}</span></h3>
      {count ? children : <p className="px-4 py-4 text-[12.5px] text-ink-2">{empty}</p>}
    </section>
  )
}

function Report({ r }: { r: ImpactReport }) {
  return (
    <div className="space-y-4">
      <section aria-label="Breaking changes and risks" className="rounded-card border border-line bg-surface shadow-card">
        <h3 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">What would break</h3>
        {r.breaking.length ? (
          <ul className="divide-y divide-line">
            {r.breaking.map((b, i) => {
              const L = LEVEL[b.level]
              return (
                <li key={i} className="px-4 py-2.5 text-[12.5px]">
                  <p className="flex flex-wrap items-center gap-2"><Badge tone={L.tone}>{L.label}</Badge><span className="text-ink">{b.message}</span></p>
                  {b.evidence.length > 0 && <ul className="mt-1.5 space-y-0.5 pl-1 font-mono text-[11px] text-ink-2">{b.evidence.slice(0, 12).map((e, j) => <li key={j} className="[overflow-wrap:anywhere]">{e}</li>)}{b.evidence.length > 12 && <li className="font-sans text-ink-3">and {b.evidence.length - 12} more</li>}</ul>}
                </li>
              )
            })}
          </ul>
        ) : <p className="px-4 py-4 text-[12.5px] text-ink-2">{r.change ? 'Nothing in the scan would break.' : 'Choose a change to see what would break.'}</p>}
      </section>
      <dl className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(150px, 100%), 1fr))' }}>
        {[['Components', r.components.length], ['One step out', r.indirect.length], ['Files', r.files.length], ['Modules', r.modules.length], ['Usage sites', r.usageSites], ['Dependent tokens', r.dependentTokens.length]].map(([label, n]) => (
          <div key={label as string} className="rounded-card border border-line bg-surface px-4 py-3"><dt className="text-[11.5px] font-medium text-ink-3">{label}</dt><dd className="tabular text-[20px] font-semibold text-ink">{(n as number).toLocaleString()}</dd></div>
        ))}
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Components" count={r.components.length + r.indirect.length} empty="No component in the scan uses it.">
          <ul className="divide-y divide-line text-[12.5px]">
            {[...r.components.map((c) => ({ c, direct: true })), ...r.indirect.map((c) => ({ c, direct: false }))].slice(0, 60).map(({ c, direct }) => (
              <li key={`${direct}${c.id}`} className="px-4 py-2"><span className="font-medium text-ink">{c.name}</span>{!direct && <span className="ml-2"><Badge>One step out</Badge></span>} <span className="text-ink-2">{c.how}</span><span className="block"><FilePath path={c.file} line={c.line} max={50} /></span></li>
            ))}
          </ul>
        </Section>
        <Section title="Files" count={r.files.length} empty="No files reference it.">
          <ul className="divide-y divide-line text-[12.5px]">
            {r.files.slice(0, 60).map((f) => <li key={f.file} className="px-4 py-2"><FilePath path={f.file} max={56} />{f.lines.length > 0 && <span className="tabular ml-1 text-[11px] text-ink-3">lines {f.lines.slice(0, 8).join(', ')}{f.lines.length > 8 ? '…' : ''}</span>}<span className="block text-ink-2">{f.reasons.slice(0, 3).join('; ')}{f.reasons.length > 3 ? ` and ${f.reasons.length - 3} more` : ''}</span></li>)}
          </ul>
          {r.files.length > 60 && <p className="border-t border-line px-4 py-2 text-[11.5px] text-ink-3">Showing 60 of {r.files.length}. The Markdown export lists them all.</p>}
        </Section>
        <Section title="Modules" count={r.modules.length} empty="No modules affected.">
          <ul className="divide-y divide-line text-[12.5px]">{r.modules.map((m) => <li key={m.id} className="flex justify-between px-4 py-2"><span className="text-ink">{m.name}</span><span className="tabular text-ink-2">{plural(m.components, 'component')}</span></li>)}</ul>
        </Section>
        <Section title="Variants" count={r.variants.length} empty="The affected components have no variants.">
          <ul className="divide-y divide-line text-[12.5px]">{r.variants.map((v) => <li key={`${v.componentId}${v.prop}`} className="px-4 py-2"><span className="font-medium text-ink">{v.name}</span> <span className="font-mono text-[11.5px]">{v.prop}</span>: <span className="text-ink-2">{v.values.join(', ')}</span></li>)}</ul>
        </Section>
        <Section title="Dependent tokens" count={r.dependentTokens.length} empty="No other token is defined from it.">
          <ul className="divide-y divide-line text-[12.5px]">{r.dependentTokens.slice(0, 60).map((t) => <li key={t.name} className="px-4 py-2"><span className="font-mono text-[11.5px] text-ink">{t.name}</span> <ValueText value={t.value} className="ml-1" /><span className="block text-[11px] text-ink-3">{t.where}</span></li>)}</ul>
        </Section>
        <Section title="Icons and system components" count={r.icons.length + r.systemComponents.length} empty="No icons or design system components involved.">
          <ul className="divide-y divide-line text-[12.5px]">
            {r.icons.map((i) => <li key={i.name} className="px-4 py-2"><span className="text-ink">{i.name}</span> <span className="text-ink-3">icon from {i.from}</span></li>)}
            {r.systemComponents.map((n) => <li key={n} className="px-4 py-2"><span className="text-ink">{n}</span> <span className="text-ink-3">design system component built on it</span></li>)}
          </ul>
        </Section>
      </div>
      {r.contrast.length > 0 && (
        <section className="rounded-card border border-line bg-surface shadow-card">
          <h3 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Contrast before and after</h3>
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-[12.5px]">
            <thead className="text-[11.5px] text-ink-3"><tr><th scope="col" className="px-4 py-2 font-medium">Theme</th><th scope="col" className="px-4 py-2 font-medium">Pair</th><th scope="col" className="px-4 py-2 text-right font-medium">Before</th><th scope="col" className="px-4 py-2 text-right font-medium">After</th><th scope="col" className="px-4 py-2 font-medium">WCAG</th></tr></thead>
            <tbody className="divide-y divide-line">{r.contrast.map((c, i) => <tr key={i}><td className="px-4 py-2">{c.theme}</td><td className="px-4 py-2">{c.pair}</td><td className="tabular px-4 py-2 text-right">{c.before}</td><td className="tabular px-4 py-2 text-right">{c.after}</td><td className="px-4 py-2">{c.passesAfter ? <Badge tone="success">Passes {c.min}:1</Badge> : <Badge tone={c.passedBefore ? 'danger' : 'warning'}>{c.passedBefore ? 'Would fail' : 'Already fails'} {c.min}:1</Badge>}</td></tr>)}</tbody>
          </table></div>
        </section>
      )}
    </div>
  )
}

/** The report for a serialised target and change, recomputed only when one of them or the analysis changes */
function useImpactReport(targetKey: string, changeKey: string, impactCtx: ImpactContext): ImpactReport | null {
  const { scan, ds, tokens, standards, classes } = impactCtx
  return useMemo(() => (targetKey
    ? analyzeImpact(JSON.parse(targetKey) as ImpactTarget, changeKey ? (JSON.parse(changeKey) as ProposedChange) : undefined, { scan, ds, tokens, standards, classes })
    : null), [targetKey, changeKey, scan, ds, tokens, standards, classes])
}

function Body({ ctx }: { ctx: GovernanceContext }) {
  const { updateActive } = useDesignSystem()
  const { toast } = useToast()
  const ids = { target: useId(), change: useId(), input: useId() }
  const [linked] = useState(() => ({ t: readQueryParamOnce('t'), p: readQueryParamOnce('p'), c: readQueryParamOnce('c') }))
  const [kind, setKind] = useState<Kind>(linked.c && ctx.scan ? 'component' : linked.p && ctx.scan ? 'product-token' : 'system-token')
  const index = useMemo(() => buildTokenIndex(ctx.ds, ctx.theme), [ctx.ds, ctx.theme])
  const [systemPath, setSystemPath] = useState(linked.t ?? index.find((e) => e.path.startsWith('color.'))?.path ?? index[0]?.path ?? '')
  const [productName, setProductName] = useState(linked.p ?? ctx.g.tokens?.product[0]?.name ?? '')
  const [componentId, setComponentId] = useState<string | null>(linked.c ?? [...(ctx.scan?.components ?? [])].sort((a, b) => b.usageCount - a.usageCount)[0]?.id ?? null)
  const [tokenFilter, setTokenFilter] = useState('')
  const deferredFilter = useDeferredValue(tokenFilter)
  const [changeKind, setChangeKind] = useState<ChangeKind>('none')
  const [input, setInput] = useState('')
  const [confirm, setConfirm] = useState(false)

  const entry = index.find((e) => e.path === systemPath)
  const component = ctx.scan?.components.find((c) => c.id === componentId)
  const filtered = useMemo(() => { const t = deferredFilter.toLowerCase(); const list = t ? index.filter((e) => `${e.path} ${e.cssVar} ${e.resolved}`.toLowerCase().includes(t)) : index; return list.slice(0, 300) }, [index, deferredFilter])
  const options = kind === 'component' ? COMPONENT_CHANGES : TOKEN_CHANGES
  const change: ProposedChange | undefined = changeKind === 'none' ? undefined
    : changeKind === 'value' || changeKind === 'rename' ? (input.trim() ? { kind: changeKind, to: input.trim() } : undefined)
    : changeKind === 'remove-prop' ? (input ? { kind: 'remove-prop', prop: input } : undefined)
    : { kind: changeKind } as ProposedChange
  const target: ImpactTarget | null = kind === 'system-token' ? (systemPath ? { kind, path: systemPath } : null) : kind === 'product-token' ? (productName ? { kind, name: productName } : null) : componentId ? { kind, id: componentId } : null
  // Keyed on the serialised target and change: both are rebuilt every render
  const targetKey = target ? JSON.stringify(target) : ''
  const changeKey = change ? JSON.stringify(change) : ''
  const report = useImpactReport(targetKey, changeKey, { scan: ctx.scan, ds: ctx.ds, tokens: ctx.g.tokens, standards: ctx.g.standards, classes: ctx.g.classes })

  const canApply = kind === 'system-token' && change?.kind === 'value' && !!entry && !['component', 'custom'].includes(entry.source.kind) && (entry.source.kind !== 'shade' || isValidHex(change.to))
  const pick = (k: Kind) => { setKind(k); setChangeKind('none'); setInput('') }
  const record = () => {
    if (!report) return
    const breaking = report.breaking.filter((b) => b.level === 'breaking').length
    historyStore.append({ kind: 'approval', title: `Approved: ${describeChange(report.change)} · ${report.title}`, detail: `${plural(report.components.length, 'component')}, ${plural(report.files.length, 'file')}, ${plural(breaking, 'breaking change')}. Recorded only; no code was changed.`, systemId: ctx.ds.id, source: ctx.source })
    toast({ title: 'Approval recorded', description: 'It is in the change history. Product code is never changed from here.', variant: 'success' })
  }
  const apply = async () => {
    if (!canApply || !entry || change?.kind !== 'value') return
    try {
      await saveVersion(ctx, `Before ${entry.path} → ${change.to}`, { auto: true })
    } catch (e) {
      toast({ title: 'Not applied', description: `A version could not be saved first: ${e instanceof Error ? e.message : 'storage error'}. Nothing changed.`, variant: 'error' })
      return
    }
    updateActive((ds) => setTokenValue(ds, entry.source, change.to, ctx.theme.id))
    historyStore.append({ kind: 'approval', title: `Applied: ${entry.path} ${entry.resolved} → ${change.to}`, detail: `In ${ctx.ds.name}. A version was saved first and can be restored from Versions.`, systemId: ctx.ds.id, source: ctx.source })
    toast({ title: `${entry.path} changed to ${change.to}`, description: 'A version was saved first; restore it from Versions to undo.', variant: 'success' })
    setChangeKind('none'); setInput('')
  }

  return (
    <>
      <div className="mb-4 grid gap-4 rounded-card border border-line bg-surface p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <SegmentedControl ariaLabel="What changes" size="sm" value={kind} onChange={pick} options={[{ value: 'system-token', label: 'Design token' }, { value: 'product-token', label: 'Product token', title: ctx.scan ? undefined : 'Needs a scan' }, { value: 'component', label: 'Component', title: ctx.scan ? undefined : 'Needs a scan' }]} />
          {kind === 'system-token' && (
            <Field label={`Token in ${ctx.ds.name}`} htmlFor={ids.target}>
              <div className="flex flex-wrap gap-1.5">
                <SearchInput className="min-w-0 flex-1 basis-[160px]" value={tokenFilter} onChange={setTokenFilter} placeholder="Filter tokens" ariaLabel="Filter tokens" />
                <Select id={ids.target} selectSize="md" className="min-w-0 flex-[2] basis-[220px]" value={systemPath} onChange={(e) => { setSystemPath(e.target.value); setInput('') }} options={(filtered.some((e) => e.path === systemPath) || !entry ? filtered : [entry, ...filtered]).map((e) => ({ value: e.path, label: `${e.path} · ${e.resolved}` }))} />
              </div>
            </Field>
          )}
          {kind === 'product-token' && (ctx.scan ? (ctx.g.tokens?.product.length ? (
            <Field label="Token defined or used in the product" htmlFor={ids.target}>
              <Select id={ids.target} value={productName} onChange={(e) => setProductName(e.target.value)} options={ctx.g.tokens.product.map((t) => ({ value: t.name, label: `${t.name}${t.undefined ? ' (not defined)' : ` · ${t.value}`}` }))} />
            </Field>
          ) : <Note>The scan in view has no product tokens. {ctx.g.tokens?.definitionsAvailable ? '' : 'It predates token recording; scan again to collect them.'}</Note>) : <Note>Scan a codebase first to analyse product tokens.</Note>)}
          {kind === 'component' && (ctx.scan ? <ComponentPicker components={ctx.scan.components} value={componentId} onChange={(v) => { setComponentId(v); setInput('') }} label="Component" /> : <Note>Scan a codebase first to analyse components.</Note>)}
        </div>
        <div className="space-y-3">
          <Field label="Proposed change" htmlFor={ids.change}>
            <Select id={ids.change} value={changeKind} onChange={(e) => { setChangeKind(e.target.value as ChangeKind); setInput('') }} options={options} />
          </Field>
          {(changeKind === 'value' || changeKind === 'rename') && (
            <Field label={changeKind === 'value' ? 'New value' : 'New name'} htmlFor={ids.input} hint={changeKind === 'value' && entry?.source.kind === 'shade' ? 'A hex colour, e.g. #1d4ed8' : undefined} error={changeKind === 'value' && kind === 'system-token' && entry?.source.kind === 'shade' && input.trim() && !isValidHex(input.trim()) ? 'Enter a hex colour' : undefined}>
              <Input id={ids.input} mono value={input} onChange={(e) => setInput(e.target.value)} placeholder={changeKind === 'value' ? (kind === 'system-token' ? entry?.resolved : ctx.g.tokens?.product.find((p) => p.name === productName)?.value) : undefined} />
            </Field>
          )}
          {changeKind === 'remove-prop' && component && (
            <Field label="Prop" htmlFor={ids.input}>
              <Select id={ids.input} value={input} onChange={(e) => setInput(e.target.value)} options={[{ value: '', label: component.props.length ? 'Choose a prop' : 'It declares no props' }, ...component.props.map((p) => ({ value: p.name, label: `${p.name}${p.type ? `: ${p.type}` : ''}` }))]} />
            </Field>
          )}
        </div>
      </div>

      {report ? (
        <>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-mono text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">{report.title}</h2>
              <p className="text-[12.5px] text-ink-2">{report.subtitle} · {describeChange(report.change)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" icon={<Download size={13} aria-hidden />} onClick={() => { downloadText(`impact-${fileStem(report.title)}.md`, impactMarkdown(report), 'text/markdown'); historyStore.append({ kind: 'report', title: `Exported the impact report for ${report.title}`, systemId: ctx.ds.id, source: ctx.source }) }}>Export report</Button>
              <Button size="sm" disabled={!report.change} onClick={record} title={report.change ? undefined : 'Choose a change first'}>Record approval</Button>
              {kind === 'system-token' && <Button size="sm" variant="primary" disabled={!canApply} onClick={() => setConfirm(true)} title={canApply ? undefined : 'Only a new value for a design system token can be applied'}>Approve and apply</Button>}
            </div>
          </div>
          <Report r={report} />
        </>
      ) : <Note>{target ? 'That target is not in the system or the scan in view any more. Choose another.' : 'Choose what to analyse.'}</Note>}

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`Change ${entry?.path ?? 'the token'}?`}
        description={<>
          <span className="block">{entry?.path} goes from <span className="font-mono">{entry?.resolved}</span> to <span className="font-mono">{change?.kind === 'value' ? change.to : ''}</span> in {ctx.ds.name}{entry?.themeDependent ? ` (${ctx.theme.name} theme)` : ''}.</span>
          <span className="mt-2 block">{report ? `${plural(report.components.length, 'product component')} and ${plural(report.dependentTokens.length, 'dependent token')} are affected; ${plural(report.breaking.filter((b) => b.level === 'breaking').length, 'breaking change')}.` : ''} A version is saved first so it can be restored. Product code is not changed.</span>
        </>}
        confirmLabel="Save a version and apply"
        onConfirm={() => { setConfirm(false); void apply() }}
      />
    </>
  )
}

export default function ImpactPage({ onGo }: PageProps) {
  const { ctx, codebase } = useGovernance()
  return (
    <>
      <PageHeader title={HEADER.title} description={HEADER.description} />
      {ctx.scan ? <ScanBar scan={ctx.scan} summaries={codebase.summaries} className="mb-2" /> : <p className={cx('mb-2 text-[12.5px] text-ink-2')}>{codebase.state === 'loading' ? 'Loading the scan…' : 'No scan in view: design token impact covers the design system only. Scan a codebase to include product components.'}</p>}
      <StandardLine ctx={ctx} onGo={onGo} />
      <Body key={`${ctx.ds.id}:${ctx.scan?.id ?? 'none'}`} ctx={ctx} />
    </>
  )
}
