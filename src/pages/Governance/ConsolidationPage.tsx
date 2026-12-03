import { useDeferredValue, useMemo, useState } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import type { PageProps } from '../../App'
import { flattenTokens } from '../../engine/resolve'
import {
  buildFamilyReport, CONSOLIDATION_FAMILIES, distance, CONSOLIDATION_LABEL, DEFAULT_DECISIONS, HUE_LABEL, HUES, planCsv, planJson, planMarkdown, STRICTNESS_HELP, targetKey,
  type ConsolidationDecisions, type ConsolidationFamily, type FamilyReport, type Hue, type Role, type Strictness, type Target, type ValueEntry, type ValueGroup,
} from '../../governance/consolidate'
import { historyStore, setConsolidation, useConsolidationChoices } from '../../governance/store'
import { parseColour } from '../../governance/values'
import { Badge, Button, Menu, SearchInput, SegmentedControl, Select, Tabs } from '../../components/common'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { downloadText } from '../../utils/download'
import { cx } from '../../utils/format'
import { Fact, FilePath, Pager } from '../Codebase/codebaseUi'
import { fileStem, pageSlice, plural } from '../Codebase/helpers'
import { GovernanceGate, GovernanceHeader, Note, type ReadyContext } from './governanceUi'

const HEADER = {
  title: 'Value consolidation',
  description: 'How many colours, font sizes, weights and font families the product uses, which are the same value written more than one way, which are so close they could be one, and what each group could become. Nothing in the code is changed.',
}
const PER_PAGE = 20
const ROLE_LABEL: Record<Role, string> = { error: 'Error', success: 'Success', warning: 'Warning', info: 'Info', brand: 'Brand', text: 'Text', background: 'Background', border: 'Border' }
const STRICTNESS_LABEL: Record<Strictness, string> = { strict: 'Strict', balanced: 'Balanced', broad: 'Broad' }

const hexOf = (v: string) => parseColour(v.split('/')[0])?.hex
const alphaOf = (v: string) => { const m = /\/([\d.]+)$/.exec(v); return m ? parseFloat(m[1]) : 1 }

/** A value drawn the way it looks: a swatch for colours, a sample for type */
function Sample({ family, value, size = 'md' }: { family: ConsolidationFamily; value: string; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'h-4 w-4' : 'h-8 w-8'
  if (family === 'color') {
    const hex = hexOf(value)
    return <span aria-hidden className={cx(box, 'inline-block shrink-0 rounded-[5px] border border-line-strong bg-[length:8px_8px] bg-[conic-gradient(#e5e7eb_25%,#fff_0_50%,#e5e7eb_0_75%,#fff_0)]')}><span className="block h-full w-full rounded-[4px]" style={{ background: hex, opacity: alphaOf(value) }} /></span>
  }
  const style = family === 'font-size' ? { fontSize: `min(${value}, 28px)` } : family === 'font-weight' ? { fontWeight: Number(value) } : { fontFamily: value }
  return <span aria-hidden className={cx('inline-flex shrink-0 items-center justify-center rounded-[5px] border border-line bg-surface-2 leading-none text-ink', size === 'sm' ? 'h-5 min-w-5 px-1 text-[12px]' : 'h-8 min-w-8 px-1.5 text-[15px]')} style={style}>Aa</span>
}

const targetLabel = (t: Target) => (t.kind === 'system' ? `${t.token} · ${t.value}${t.match === 'close' ? ' (close)' : ''}` : t.kind === 'variable' ? `${t.name} · ${t.value}` : t.value)
const targetKind = (t: Target) => (t.kind === 'system' ? 'Design token' : t.kind === 'variable' ? 'Product variable' : 'Value')

function distanceText(family: ConsolidationFamily, leader: ValueEntry, m: ValueEntry): string {
  if (m === leader) return 'Most used'
  if (family === 'color') return `ΔE ${distance('color', leader, m).toFixed(3)}`
  if (leader.num !== undefined && m.num !== undefined) { const d = m.num - leader.num; return `${d > 0 ? '+' : ''}${+d.toFixed(2)}${family === 'font-size' ? 'px' : ''}` }
  return ''
}

function GroupCard({ ctx, group, family, onTarget, onSeparate }: { ctx: ReadyContext; group: ValueGroup; family: ConsolidationFamily; onTarget: (id: string, key: string | null) => void; onSeparate: (key: string) => void }) {
  const [open, setOpen] = useState(group.members.length > 1)
  const leader = group.members[0]
  const merges = group.members.length > 1
  const changed = targetKey(group.target) !== targetKey(group.suggested)
  // Several design tokens can hold one value; without a role to go on, the person has to choose
  const sameValueTokens = group.target.kind === 'system' ? group.options.filter((o) => o.kind === 'system' && o.value === group.target.value).length : 0
  const headingId = `cg-${group.id.replace(/[^a-z0-9]/gi, '-')}`
  return (
    <li className="rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4 py-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="flex shrink-0 -space-x-1.5 pt-0.5">{group.members.slice(0, 6).map((m) => <Sample key={m.key} family={family} value={m.value} />)}</div>
          <div className="min-w-0">
            <h3 id={headingId} tabIndex={-1} className="text-[13.5px] font-semibold text-ink focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500">
              {merges ? `${group.members.length} values could be one` : <span className="font-mono text-[12.5px]">{leader.value}</span>}
            </h3>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-2">
              <span className="tabular">{plural(group.uses, 'use')}</span>
              {group.hue && <span>{HUE_LABEL[group.hue]}</span>}
              {group.roles.map((r) => <Badge key={r} tone={r === 'error' ? 'danger' : r === 'success' ? 'success' : r === 'warning' ? 'warning' : r === 'info' ? 'info' : 'neutral'}>{ROLE_LABEL[r]}</Badge>)}
            </p>
          </div>
        </div>
        <div className="w-full min-w-0 sm:w-[340px]">
          <label htmlFor={`${headingId}-t`} className="mb-1 flex items-center justify-between text-[11.5px] font-medium text-ink-3">
            <span>{merges ? 'Becomes' : 'Use'}</span>
            {changed && <button type="button" className="font-medium text-accent-700 hover:underline" onClick={() => onTarget(group.id, null)}>Use the suggestion</button>}
          </label>
          <Select id={`${headingId}-t`} selectSize="sm" value={targetKey(group.target)} onChange={(e) => onTarget(group.id, e.target.value)}
            options={group.options.map((o) => ({ value: targetKey(o), label: `${targetKind(o)}: ${targetLabel(o)}${targetKey(o) === targetKey(group.suggested) ? ' · suggested' : ''}` }))} />
          {merges && group.target.kind === 'value' && !group.options.some((o) => o.kind === 'system') && <p className="mt-1 text-[11.5px] leading-[1.4] text-ink-3">No design token is this close. Merge into the most used value, or add a token to {ctx.ds.name} for it.</p>}
          {sameValueTokens > 1 && !changed && <p className="mt-1 text-[11.5px] leading-[1.4] text-ink-3">{sameValueTokens} design tokens hold this value. Pick the one for how it is used{group.roles.length ? '' : ': the scan did not record which property uses it'}.</p>}
        </div>
      </div>
      <div className="border-t border-line">
        <button type="button" aria-expanded={open} aria-controls={`${headingId}-m`} onClick={() => setOpen(!open)} className="w-full px-4 py-2 text-left text-[12px] font-medium text-accent-700 hover:bg-surface-2">
          {open ? 'Hide' : 'Show'} {merges ? `the ${group.members.length} values` : 'where it is used'}
        </button>
        {open && (
          <div id={`${headingId}-m`} className="relative overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[12.5px]" aria-labelledby={headingId}>
              <thead className="border-y border-line text-[11.5px] text-ink-3"><tr>
                <th scope="col" className="px-4 py-2 font-medium">Value</th>
                <th scope="col" className="px-4 py-2 font-medium">Difference</th>
                <th scope="col" className="px-4 py-2 font-medium">Written as</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Uses</th>
                <th scope="col" className="px-4 py-2 font-medium">Variables</th>
                <th scope="col" className="px-4 py-2 font-medium">Files</th>
                <th scope="col" className="px-4 py-2"><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {group.members.map((m) => (
                  <tr key={m.key}>
                    <th scope="row" className="px-4 py-2 align-top font-normal"><span className="inline-flex items-center gap-2 font-mono text-[11.5px] text-ink"><Sample family={family} value={m.value} size="sm" />{m.value}</span></th>
                    <td className="tabular whitespace-nowrap px-4 py-2 align-top text-ink-2">{distanceText(family, leader, m)}</td>
                    <td className="max-w-[220px] px-4 py-2 align-top font-mono text-[11px] text-ink-2 [overflow-wrap:anywhere]">{m.spellings.slice(0, 4).join(', ')}{m.spellings.length > 4 && ` +${m.spellings.length - 4}`}{m.spellings.length > 1 && <span className="mt-0.5 block font-sans text-[11px] text-ink-3">{m.spellings.length} spellings of one value</span>}</td>
                    <td className="tabular px-4 py-2 text-right align-top">{m.uses.toLocaleString()}{m.variables.length > 0 && m.literalUses > 0 && <span className="block text-[11px] text-ink-3">{m.literalUses.toLocaleString()} as literals</span>}</td>
                    <td className="max-w-[220px] px-4 py-2 align-top">{m.variables.length ? m.variables.slice(0, 3).map((v) => <span key={v.name} className="block font-mono text-[11px] text-ink-2">{v.name} <span className="font-sans text-ink-3">×{v.references}</span></span>) : <span className="text-ink-3">None</span>}{m.variables.length > 3 && <span className="text-[11px] text-ink-3">+{m.variables.length - 3} more</span>}</td>
                    <td className="max-w-[220px] px-4 py-2 align-top">{m.files.slice(0, 2).map((f) => <span key={f} className="block"><FilePath path={f} max={28} /></span>)}{m.files.length > 2 && <span className="text-[11px] text-ink-3">+{m.files.length - 2} more</span>}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right align-top">{merges && <Button size="xs" onClick={() => {
                      onSeparate(m.key)
                      // The row leaves with the button that had focus; keep the keyboard in this group (or the next one if the group dissolved)
                      requestAnimationFrame(() => (document.getElementById(headingId) ?? document.getElementById(`cg-${(group.members.find((x) => x !== m)?.key ?? '').replace(/[^a-z0-9]/gi, '-')}`))?.focus())
                    }} aria-label={`Keep ${m.value} apart from this group`}>Keep apart</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </li>
  )
}

type View = 'merge' | 'many-ways' | 'all'

function FamilyView({ ctx, family, report, decisions, onDecisions }: { ctx: ReadyContext; family: ConsolidationFamily; report: FamilyReport; decisions: ConsolidationDecisions; onDecisions: (d: ConsolidationDecisions | null) => void }) {
  const [view, setView] = useState<View>('merge')
  const [hue, setHue] = useState<Hue | 'all'>('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const deferred = useDeferredValue(query)
  const label = CONSOLIDATION_LABEL[family]
  const s = report.summary
  const hues = useMemo(() => (family === 'color' ? HUES.filter((h) => report.groups.some((g) => g.hue === h)) : []), [family, report.groups])
  const groups = useMemo(() => {
    const terms = deferred.toLowerCase().split(/\s+/).filter(Boolean)
    const manyWays = (e: ValueEntry) => e.spellings.length > 1 || e.variables.length > 1 || (e.variables.length > 0 && e.literalUses > 0)
    return report.groups.filter((g) => (view === 'all' || (view === 'merge' ? g.members.length > 1 : g.members.some(manyWays)))
      && (hue === 'all' || g.hue === hue)
      && terms.every((t) => g.members.some((m) => `${m.value} ${m.spellings.join(' ')} ${m.variables.map((v) => v.name).join(' ')} ${m.roles.join(' ')} ${m.files.join(' ')}`.toLowerCase().includes(t))))
  }, [report.groups, view, hue, deferred])
  const slice = pageSlice(groups, page, PER_PAGE)
  const reset = (fn: () => void) => { fn(); setPage(1) }
  const kept = decisions.separate.filter((k) => report.entries.some((e) => e.key === k))
  const chosen = Object.keys(decisions.targets).length
  const set = (d: Partial<ConsolidationDecisions>) => onDecisions({ ...decisions, ...d })

  if (!report.entries.length) {
    return <Note tone={family === 'color' ? 'neutral' : 'warning'}>No {label.many.toLowerCase()} were found in this scan. {family !== 'color' && 'Font sizes, weights and families are read from component styles; scans made before style values were recorded have none. Scan the project again from Sources to count them.'}</Note>
  }
  return (
    <>
      <dl className="mb-4 grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(170px, 100%), 1fr))' }}>
        <Fact label={`Distinct ${label.many.toLowerCase()}`} value={s.distinct.toLocaleString()} note={`${plural(s.uses, 'use')} in all`} />
        <Fact label="Same value, more than one way" value={s.sameValueManyWays.toLocaleString()} note="Different spellings, several variables, or a variable and literals" />
        <Fact label="Near-duplicates to merge" value={s.mergeableGroups.toLocaleString()} note={`${plural(s.valuesInMergeable, 'value')} in those groups`} />
        <Fact label="After merging" value={s.after.toLocaleString()} note={s.distinct > s.after ? `${(s.distinct - s.after).toLocaleString()} fewer, ${Math.round((1 - s.after / s.distinct) * 100)}% less` : 'Nothing to merge at this strictness'} />
      </dl>

      <div className="mb-3 rounded-card border border-line bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="text-[12.5px] font-medium text-ink">How close counts as the same</span>
          <SegmentedControl ariaLabel="How close counts as the same" size="sm" value={decisions.strictness} onChange={(v) => { set({ strictness: v }); setPage(1) }} options={(['strict', 'balanced', 'broad'] as Strictness[]).map((v) => ({ value: v, label: STRICTNESS_LABEL[v] }))} />
          {(kept.length > 0 || chosen > 0 || decisions.strictness !== DEFAULT_DECISIONS.strictness) && (
            <Button size="xs" variant="ghost" icon={<RotateCcw size={12} aria-hidden />} onClick={() => { onDecisions(null); setPage(1) }}>
              Reset {[kept.length && plural(kept.length, 'value kept apart', 'values kept apart'), chosen && plural(chosen, 'choice')].filter(Boolean).join(' and ') || 'strictness'}
            </Button>
          )}
        </div>
        <p className="mt-1.5 text-[12px] leading-[1.5] text-ink-2">{STRICTNESS_HELP[decisions.strictness]}{family === 'font-family' && ' Font families are only grouped when they are the same family written differently.'}</p>
        {kept.length > 0 && (
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-2">
            <span>Kept apart:</span>
            {kept.map((k) => { const v = k.split('|')[1]; return (
              <button key={k} type="button" onClick={() => set({ separate: decisions.separate.filter((x) => x !== k) })} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 py-0.5 pl-1 pr-2 font-mono text-[11px] hover:border-line-strong" aria-label={`Let ${v} join a group again`}>
                <Sample family={family} value={v} size="sm" />{v}<span aria-hidden className="font-sans text-ink-3">×</span>
              </button>
            ) })}
          </p>
        )}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Show" selectSize="sm" className="w-[250px]" value={view} onChange={(e) => reset(() => setView(e.target.value as View))} options={[
            { value: 'merge', label: `Groups to merge (${s.mergeableGroups})` },
            { value: 'many-ways', label: `Same value, more than one way (${s.sameValueManyWays})` },
            { value: 'all', label: `Every ${label.one.toLowerCase()} (${plural(report.groups.length, 'group')})` },
          ]} />
          {hues.length > 1 && <Select aria-label="Hue" selectSize="sm" className="w-[150px]" value={hue} onChange={(e) => reset(() => setHue(e.target.value as Hue | 'all'))} options={[{ value: 'all', label: 'Every hue' }, ...hues.map((h) => ({ value: h, label: HUE_LABEL[h] }))]} />}
          <span className="tabular text-[12px] text-ink-3">{plural(groups.length, 'group')}</span>
        </div>
        <SearchInput className="w-[260px] max-w-full" value={query} onChange={(v) => reset(() => setQuery(v))} placeholder="Value, variable, role or file" ariaLabel={`Search ${label.many.toLowerCase()}`} />
      </div>

      {groups.length ? (
        <>
          <ul className="space-y-3">
            {slice.items.map((g) => (
              <GroupCard key={g.id} ctx={ctx} group={g} family={family}
                onTarget={(id, key) => { const targets = { ...decisions.targets }; if (key && key !== targetKey(g.suggested)) targets[id] = key; else delete targets[id]; set({ targets }) }}
                onSeparate={(key) => set({ separate: [...new Set([...decisions.separate, key])] })} />
            ))}
          </ul>
          <div className="mt-3 rounded-card border border-line bg-surface"><Pager {...slice} total={groups.length} noun="Groups" onPage={setPage} /></div>
        </>
      ) : (
        <Note>{view === 'merge' ? `No ${label.many.toLowerCase()} are close enough to merge at this strictness. Try Broad, or show every ${label.one.toLowerCase()}.` : view === 'many-ways' ? `Every ${label.one.toLowerCase()} is written one way.` : 'Nothing matches the search.'}</Note>
      )}
      {ctx.g.standards.tailwindConfig && <div className="mt-3"><Note>The project has a tailwind.config, which the scan does not read. Values set through Tailwind theme classes are not counted here.</Note></div>}
    </>
  )
}

type Format = 'markdown' | 'json' | 'csv'
const EXT: Record<Format, { ext: string; mime: string; label: string }> = {
  markdown: { ext: 'md', mime: 'text/markdown', label: 'Markdown' },
  json: { ext: 'json', mime: 'application/json', label: 'JSON' },
  csv: { ext: 'csv', mime: 'text/csv', label: 'CSV' },
}

function Body({ ctx }: { ctx: ReadyContext }) {
  const [family, setFamily] = useState<ConsolidationFamily>(() => { const f = readQueryParamOnce('f'); return CONSOLIDATION_FAMILIES.includes(f as ConsolidationFamily) ? (f as ConsolidationFamily) : 'color' })
  const choices = useConsolidationChoices(ctx.source)
  const flat = useMemo(() => flattenTokens(ctx.ds, ctx.theme), [ctx.ds, ctx.theme])
  const remBase = ctx.rules.remBase
  const reports = useMemo(() => {
    const ti = ctx.g.tokens!
    return Object.fromEntries(CONSOLIDATION_FAMILIES.map((f) => [f, buildFamilyReport(ti, flat, f, choices[f] ?? DEFAULT_DECISIONS, remBase)])) as Record<ConsolidationFamily, FamilyReport>
  }, [ctx.g.tokens, flat, choices, remBase])
  const meta = { scan: { id: ctx.scan.id, label: ctx.scan.source.label, createdAt: ctx.scan.createdAt }, system: { id: ctx.ds.id, name: ctx.ds.name } }
  const exportAs = (format: Format) => {
    const text = format === 'json' ? planJson(reports, meta) : format === 'csv' ? planCsv(reports) : planMarkdown(reports, meta)
    downloadText(`${fileStem(ctx.scan.source.label)}-consolidation.${EXT[format].ext}`, text, EXT[format].mime)
    historyStore.append({ kind: 'report', title: `Exported the consolidation plan as ${EXT[format].label}`, detail: `${ctx.scan.source.label} against ${ctx.ds.name}`, systemId: ctx.ds.id, source: ctx.source })
  }
  // The header already asks for a rescan when the scan predates governance data
  const noStyleFacts = !!ctx.scan.tokens && !ctx.scan.components.some((c) => c.style)
  return (
    <>
      {noStyleFacts && <div className="mb-3"><Note tone="warning">This scan was made before component style values were recorded, so only colours defined as variables are counted and font sizes, weights and families are missing. Scan the project again from Sources for the full picture.</Note></div>}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <Tabs ariaLabel="Value types" value={family} onChange={setFamily} items={CONSOLIDATION_FAMILIES.map((f) => ({ id: f, label: CONSOLIDATION_LABEL[f].many, count: reports[f].summary.distinct }))} />
        <Menu label="Export plan" items={(Object.keys(EXT) as Format[]).map((f) => ({ id: f, label: `${EXT[f].label} (.${EXT[f].ext})`, onSelect: () => exportAs(f) }))}
          trigger={(p) => <Button size="sm" icon={<Download size={13} aria-hidden />} {...p}>Export plan</Button>} />
      </div>
      <FamilyView key={family} ctx={ctx} family={family} report={reports[family]} decisions={choices[family] ?? DEFAULT_DECISIONS} onDecisions={(d) => setConsolidation(ctx.source, family, d)} />
    </>
  )
}

export default function ConsolidationPage({ onNavigate, onGo }: PageProps) {
  return (
    <GovernanceGate header={HEADER} onNavigate={onNavigate}>
      {(ctx) => (
        <>
          <GovernanceHeader header={HEADER} ctx={ctx} onGo={onGo} summaries={ctx.summaries} />
          <Body ctx={ctx} />
          <div className="mt-6"><Note>Values are compared after normalising: hex case and short hex, rgb() and hsl() to hex, rem to px at the rules' base size. A product variable counts once per reference; a literal once per use. Colours are compared in OKLab (ΔE), so two values with a small ΔE look almost the same; colours with different transparency are never merged. The most used value leads each group. This is a plan to review and export: the code is never changed.</Note></div>
        </>
      )}
    </GovernanceGate>
  )
}
