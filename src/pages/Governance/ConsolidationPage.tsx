import { useDeferredValue, useId, useMemo, useState } from 'react'
import { ArrowRight, Baseline, CaseSensitive, Check, ChevronDown, CircleHelp, Combine, Download, Palette, RotateCcw, ScanSearch, SpellCheck, Type } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { PageProps } from '../../App'
import { flattenTokens } from '../../engine/resolve'
import {
  buildFamilyReport, CONSOLIDATION_FAMILIES, CONSOLIDATION_LABEL, DEFAULT_DECISIONS, distance, HUE_LABEL, HUES, planCsv, planJson, planMarkdown, STRICTNESS_HELP, targetKey,
  type ConsolidationDecisions, type ConsolidationFamily, type FamilyReport, type Hue, type Role, type Strictness, type Target, type ValueEntry, type ValueGroup,
} from '../../governance/consolidate'
import { historyStore, setConsolidation, useConsolidationChoices } from '../../governance/store'
import { parseColour } from '../../governance/values'
import { Badge, Button, EmptyState, Menu, SearchInput, SegmentedControl, Select, Tabs } from '../../components/common'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { downloadText } from '../../utils/download'
import { cx } from '../../utils/format'
import { FilePath, GoLink, Pager } from '../Codebase/codebaseUi'
import { fileStem, pageSlice, plural } from '../Codebase/helpers'
import { GovernanceGate, GovernanceHeader, type ReadyContext } from './governanceUi'

const HEADER = {
  title: 'Value consolidation',
  description: 'Spot duplicate colours and type values, and merge each group into one.',
}
const PER_PAGE = 20
const ROLE_LABEL: Record<Role, string> = { error: 'Error', success: 'Success', warning: 'Warning', info: 'Info', brand: 'Brand', text: 'Text', background: 'Background', border: 'Border' }
const ROLE_TONE: Partial<Record<Role, 'danger' | 'success' | 'warning' | 'info'>> = { error: 'danger', success: 'success', warning: 'warning', info: 'info' }
const STRICTNESS_LABEL: Record<Strictness, string> = { strict: 'Strict', balanced: 'Balanced', broad: 'Broad' }
const FAMILY_ICON: Record<ConsolidationFamily, LucideIcon> = { color: Palette, 'font-size': Type, 'font-weight': Baseline, 'font-family': CaseSensitive }
/** What a value is called in a group title: "7 reds", "3 sizes" */
const NOUN: Record<ConsolidationFamily, [string, string]> = { color: ['colour', 'colours'], 'font-size': ['size', 'sizes'], 'font-weight': ['weight', 'weights'], 'font-family': ['family', 'families'] }
const HUE_NOUN: Record<Hue, [string, string]> = { red: ['red', 'reds'], orange: ['orange', 'oranges'], yellow: ['yellow', 'yellows'], green: ['green', 'greens'], teal: ['teal', 'teals'], blue: ['blue', 'blues'], purple: ['purple', 'purples'], pink: ['pink', 'pinks'], neutral: ['grey', 'greys'] }
/** One representative colour per hue for the filter dots */
const HUE_DOT: Record<Hue, string> = { red: '#e5484d', orange: '#f76b15', yellow: '#f5d90a', green: '#30a46c', teal: '#12a594', blue: '#0090ff', purple: '#8e4ec6', pink: '#d6409f', neutral: '#8b8d98' }

const hexOf = (v: string) => parseColour(v.split('/')[0])?.hex
const alphaOf = (v: string) => { const m = /\/([\d.]+)$/.exec(v); return m ? parseFloat(m[1]) : 1 }

/** A value drawn the way it looks: a swatch for colours, a sample for type */
function Sample({ family, value, size = 'md', className }: { family: ConsolidationFamily; value: string; size?: 'sm' | 'md'; className?: string }) {
  const r = size === 'sm' ? 'rounded-[4px]' : 'rounded-[6px]'
  if (family === 'color') {
    return (
      <span aria-hidden className={cx(size === 'sm' ? 'h-4 w-4' : 'h-7 w-7', r, 'inline-block shrink-0 bg-[length:8px_8px] bg-[conic-gradient(#e5e7eb_25%,#fff_0_50%,#e5e7eb_0_75%,#fff_0)]', className)}>
        <span className={cx('block h-full w-full ring-1 ring-inset ring-black/10', r)} style={{ background: hexOf(value), opacity: alphaOf(value) }} />
      </span>
    )
  }
  const style = family === 'font-size' ? { fontSize: `min(${value}, 22px)` } : family === 'font-weight' ? { fontWeight: Number(value) } : { fontFamily: value }
  return <span aria-hidden className={cx('inline-flex shrink-0 items-center justify-center bg-surface-2 leading-none text-ink ring-1 ring-inset ring-line', r, size === 'sm' ? 'h-5 min-w-5 px-1 text-[11px]' : 'h-7 min-w-7 px-1 text-[14px]', className)} style={style}>Aa</span>
}

const targetLabel = (t: Target) => (t.kind === 'system' ? `${t.token}${t.match === 'close' ? ' (close)' : ''}` : t.kind === 'variable' ? t.name : t.value)
const targetKind = (t: Target) => (t.kind === 'system' ? 'Token' : t.kind === 'variable' ? 'Variable' : 'Value')

function groupTitle(group: ValueGroup, family: ConsolidationFamily): string {
  const n = group.members.length
  const [one, many] = family === 'color' && group.hue ? HUE_NOUN[group.hue] : NOUN[family]
  return `${n} ${n === 1 ? one : many}`
}

function distanceText(family: ConsolidationFamily, leader: ValueEntry, m: ValueEntry): string {
  if (m === leader) return 'Most used'
  if (family === 'color') return `ΔE ${distance('color', leader, m).toFixed(3)}`
  if (leader.num !== undefined && m.num !== undefined) { const d = m.num - leader.num; return `${d > 0 ? '+' : ''}${+d.toFixed(2)}${family === 'font-size' ? 'px' : ''}` }
  return ''
}

/** One group as a row: what it holds, what it becomes, and its values on demand */
function GroupRow({ ctx, group, family, onTarget, onSeparate }: { ctx: ReadyContext; group: ValueGroup; family: ConsolidationFamily; onTarget: (id: string, key: string | null) => void; onSeparate: (key: string) => void }) {
  const [open, setOpen] = useState(false)
  const leader = group.members[0]
  const merges = group.members.length > 1
  const title = groupTitle(group, family)
  const changed = targetKey(group.target) !== targetKey(group.suggested)
  const noToken = merges && !group.options.some((o) => o.kind === 'system')
  const headingId = `cg-${group.id.replace(/[^a-z0-9]/gi, '-')}`
  const hint = noToken ? `No ${ctx.ds.name} token is this close` : ''
  return (
    <li>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(240px,340px)_auto]">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex shrink-0 items-center">{group.members.slice(0, 5).map((m, i) => <Sample key={m.key} family={family} value={m.value} className={cx(i > 0 && '-ml-2', 'ring-2 ring-surface')} />)}</div>
          <div className="min-w-0">
            <h3 id={headingId} tabIndex={-1} className="truncate text-[13.5px] font-medium text-ink focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500">
              {merges ? <>{title}<span className="font-normal text-ink-3"> → 1</span></> : <span className="font-mono text-[12.5px]">{leader.value}</span>}
            </h3>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-3">
              <span className="tabular">{plural(group.uses, 'use')}</span>
              {group.roles.slice(0, 2).map((r) => <Badge key={r} tone={ROLE_TONE[r] ?? 'neutral'}>{ROLE_LABEL[r]}</Badge>)}
            </p>
          </div>
        </div>
        <div className="col-span-2 flex min-w-0 items-start gap-2 md:col-span-1">
          <ArrowRight size={14} aria-hidden className="mt-[9px] hidden shrink-0 text-ink-4 md:block" />
          <div className="min-w-0 flex-1">
            <Select aria-label={`${title} become`} aria-describedby={hint ? `${headingId}-hint` : undefined} selectSize="sm" value={targetKey(group.target)} onChange={(e) => onTarget(group.id, e.target.value)}
              options={group.options.map((o) => ({ value: targetKey(o), label: `${targetKey(o) === targetKey(group.suggested) ? '★ ' : ''}${targetKind(o)} · ${targetLabel(o)}` }))} />
            {(hint || changed) && (
              <p id={`${headingId}-hint`} className="mt-1 flex flex-wrap items-center gap-x-2 text-[11.5px] text-ink-3">
                {hint && <span>{hint}</span>}
                {changed && <button type="button" className="font-medium text-accent-700 hover:underline" onClick={() => onTarget(group.id, null)}>Use suggestion</button>}
              </p>
            )}
          </div>
        </div>
        <button type="button" aria-expanded={open} aria-controls={`${headingId}-m`} aria-label={`${open ? 'Hide' : 'Show'} the values in ${title}`} onClick={() => setOpen(!open)}
          className="col-start-2 row-start-1 inline-flex h-8 w-8 items-center justify-center justify-self-end rounded-control text-ink-3 hover:bg-slate-100 hover:text-ink md:col-start-3">
          <ChevronDown size={16} aria-hidden className={cx('motion-safe:transition-transform', open && 'rotate-180')} />
        </button>
      </div>
      {open && (
        <div id={`${headingId}-m`} className="relative overflow-x-auto border-t border-line bg-surface-2">
          <table className="w-full min-w-[640px] text-left text-[12.5px]" aria-labelledby={headingId}>
            <thead className="text-[11.5px] text-ink-3"><tr>
              <th scope="col" className="px-4 py-2 font-medium">Value</th>
              <th scope="col" className="px-4 py-2 font-medium">Difference</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Uses</th>
              <th scope="col" className="px-4 py-2 font-medium">Where</th>
              <th scope="col" className="px-4 py-2"><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {group.members.map((m) => {
                const aka = [...m.variables.slice(0, 2).map((v) => v.name), ...m.spellings.filter((x) => x.toLowerCase() !== m.value).slice(0, 2)]
                return (
                  <tr key={m.key}>
                    <th scope="row" className="px-4 py-2 align-top font-normal">
                      <span className="inline-flex items-center gap-2 font-mono text-[11.5px] text-ink"><Sample family={family} value={m.value} size="sm" />{m.value}</span>
                      {aka.length > 0 && <span className="mt-0.5 block pl-6 font-mono text-[11px] text-ink-3 [overflow-wrap:anywhere]">{aka.join(' · ')}</span>}
                    </th>
                    <td className="tabular whitespace-nowrap px-4 py-2 align-top text-ink-3">{distanceText(family, leader, m)}</td>
                    <td className="tabular px-4 py-2 text-right align-top text-ink">{m.uses.toLocaleString()}</td>
                    <td className="max-w-[300px] px-4 py-2 align-top">{m.files[0] ? <FilePath path={m.files[0]} max={34} /> : <span className="text-ink-3">–</span>}{m.files.length > 1 && <span className="ml-1.5 text-[11px] text-ink-3">+{m.files.length - 1}</span>}</td>
                    <td className="whitespace-nowrap px-4 py-1.5 text-right align-top">
                      {merges && <Button size="xs" variant="ghost" aria-label={`Keep ${m.value} apart from this group`} onClick={() => {
                        onSeparate(m.key)
                        // The row leaves with the button that had focus; keep the keyboard in this group (or the next one if it dissolved)
                        requestAnimationFrame(() => (document.getElementById(headingId) ?? document.getElementById(`cg-${(group.members.find((x) => x !== m)?.key ?? '').replace(/[^a-z0-9]/gi, '-')}`))?.focus())
                      }}>Keep apart</Button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </li>
  )
}

function Stat({ icon: Icon, label, value, note }: { icon: LucideIcon; label: string; value: number; note: string }) {
  return (
    <div className="flex items-center gap-3 bg-surface px-5 py-4">
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-slate-100 text-ink-2"><Icon size={17} /></span>
      <div className="min-w-0">
        <dt className="text-[12.5px] text-ink-3">{label}</dt>
        <dd className="flex flex-wrap items-baseline gap-x-2"><span className="tabular text-[20px] font-semibold leading-7 text-ink">{value.toLocaleString()}</span><span className="text-[12px] text-ink-3">{note}</span></dd>
      </div>
    </div>
  )
}

/** Before and after, drawn: the two counts, a bar of what is left, and the most used values themselves */
function Summary({ family, report }: { family: ConsolidationFamily; report: FamilyReport }) {
  const s = report.summary
  const [one, many] = NOUN[family]
  const left = s.distinct ? s.after / s.distinct : 1
  return (
    <section aria-label="Summary" className="mb-8 grid gap-px overflow-hidden rounded-card border border-line bg-line md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="bg-surface p-5">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="tabular text-[32px] font-semibold leading-none tracking-[-0.02em] text-ink-3"><span className="sr-only">From </span>{s.distinct.toLocaleString()}</span>
          <ArrowRight size={20} aria-hidden className="text-ink-4" />
          <span className="tabular text-[32px] font-semibold leading-none tracking-[-0.02em] text-ink"><span className="sr-only">to </span>{s.after.toLocaleString()}</span>
          <span className="text-[13px] text-ink-3">{many}</span>
        </p>
        <div aria-hidden className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-ink" style={{ width: `${Math.max(2, left * 100)}%` }} /></div>
        <p className="mt-2 text-[12.5px] text-ink-3">{s.distinct > s.after ? `${Math.round((1 - left) * 100)}% fewer once near-duplicates merge` : 'Nothing to merge at this match level'}</p>
        <div aria-hidden className="mt-4 flex flex-wrap gap-1">{report.entries.slice(0, 32).map((e) => <Sample key={e.key} family={family} value={e.value} size="sm" />)}</div>
      </div>
      <dl className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 md:grid-cols-1">
        <Stat icon={Combine} label="Groups to merge" value={s.mergeableGroups} note={plural(s.valuesInMergeable, 'value')} />
        <Stat icon={SpellCheck} label="Written more than one way" value={s.sameValueManyWays} note={`of ${plural(s.distinct, one, many)}`} />
      </dl>
    </section>
  )
}

type View = 'merge' | 'many-ways' | 'all'

function FamilyView({ ctx, onGo, family, report, decisions, onDecisions }: { ctx: ReadyContext; onGo: PageProps['onGo']; family: ConsolidationFamily; report: FamilyReport; decisions: ConsolidationDecisions; onDecisions: (d: ConsolidationDecisions | null) => void }) {
  const [view, setView] = useState<View>('merge')
  const [hue, setHue] = useState<Hue | 'all'>('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [help, setHelp] = useState(false)
  const helpId = useId()
  const deferred = useDeferredValue(query)
  const [one, many] = NOUN[family]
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
    const fonts = family !== 'color'
    return (
      <EmptyState icon={<ScanSearch size={18} aria-hidden />} title={`No ${many} found`}
        description={fonts ? 'This scan was made before type values were recorded. Scan the project again to count them.' : 'The scan found no colours in component styles or variables.'}
        action={fonts ? <GoLink href="#/cb-sources" onGo={onGo}>Scan again</GoLink> : undefined} />
    )
  }
  return (
    <>
      <Summary family={family} report={report} />

      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Select aria-label="Show" selectSize="sm" className="w-[220px]" value={view} onChange={(e) => reset(() => setView(e.target.value as View))} options={[
          { value: 'merge', label: `To merge (${s.mergeableGroups})` },
          { value: 'many-ways', label: `Written more than one way (${s.sameValueManyWays})` },
          { value: 'all', label: `All ${many} (${report.groups.length})` },
        ]} />
        {hues.length > 1 && (
          <div role="radiogroup" aria-label="Hue" className="flex flex-wrap items-center">
            {(['all', ...hues] as Array<Hue | 'all'>).map((h) => {
              const on = hue === h
              const name = h === 'all' ? 'Every hue' : HUE_LABEL[h]
              return (
                <button key={h} type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={() => reset(() => setHue(h))}
                  className={cx('inline-flex h-8 min-w-8 items-center justify-center rounded-control px-2 text-[12px] font-medium', on ? 'bg-slate-200/70 text-ink' : 'text-ink-3 hover:bg-slate-100 hover:text-ink')}>
                  {h === 'all' ? 'All' : <span className={cx('block h-3.5 w-3.5 rounded-full ring-1 ring-inset ring-black/10', on && 'ring-2 ring-ink/40')} style={{ background: HUE_DOT[h] }} />}
                </button>
              )
            })}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <span aria-hidden className="text-[12.5px] text-ink-3">Match</span>
          <SegmentedControl ariaLabel="How close counts as the same" size="sm" value={decisions.strictness} onChange={(v) => reset(() => set({ strictness: v }))} options={(['strict', 'balanced', 'broad'] as Strictness[]).map((v) => ({ value: v, label: STRICTNESS_LABEL[v], title: STRICTNESS_HELP[v] }))} />
          <button type="button" aria-expanded={help} aria-controls={helpId} onClick={() => setHelp(!help)} aria-label="How matching works" title="How matching works"
            className={cx('inline-flex h-8 w-8 items-center justify-center rounded-control hover:bg-slate-100 hover:text-ink', help ? 'bg-slate-100 text-ink' : 'text-ink-3')}><CircleHelp size={16} aria-hidden /></button>
          <SearchInput className="w-[200px] max-w-full" value={query} onChange={(v) => reset(() => setQuery(v))} placeholder="Search" ariaLabel={`Search ${many}`} />
        </div>
      </div>

      {help && (
        <div id={helpId} className="mb-3 rounded-card border border-line bg-surface-2 px-4 py-3 text-[12.5px] leading-[1.6] text-ink-2">
          <p><span className="font-medium text-ink">{STRICTNESS_LABEL[decisions.strictness]}.</span> {STRICTNESS_HELP[decisions.strictness]}</p>
          <p className="mt-1 text-ink-3">
            The most used value leads each group. {family === 'color' ? 'Colours are compared by how they look (OKLab ΔE). Greys never merge with tints, and different transparency never merges.' : family === 'font-family' ? 'Families merge only when they are the same family written differently.' : 'Values in rem are compared in px at the rules’ base size.'} Nothing in the code changes.
          </p>
        </div>
      )}

      {(kept.length > 0 || chosen > 0 || decisions.strictness !== DEFAULT_DECISIONS.strictness) && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-3">
          {kept.map((k) => { const v = k.split('|')[1]; return (
            <button key={k} type="button" onClick={() => set({ separate: decisions.separate.filter((x) => x !== k) })} aria-label={`Let ${v} join a group again`}
              className="inline-flex h-7 items-center gap-1.5 rounded-control border border-line bg-surface pl-1.5 pr-2 font-mono text-[11px] text-ink-2 hover:border-line-strong">
              <Sample family={family} value={v} size="sm" />{v}<span aria-hidden className="font-sans text-ink-4">×</span>
            </button>
          ) })}
          {chosen > 0 && <span className="inline-flex h-7 items-center gap-1 px-1"><Check size={13} aria-hidden />{plural(chosen, 'choice')}</span>}
          <Button size="xs" variant="ghost" icon={<RotateCcw size={12} aria-hidden />} onClick={() => reset(() => onDecisions(null))}>Reset</Button>
        </div>
      )}

      {groups.length ? (
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          <ul className="divide-y divide-line">
            {slice.items.map((g) => (
              <GroupRow key={g.id} ctx={ctx} group={g} family={family}
                onTarget={(id, key) => { const targets = { ...decisions.targets }; if (key && key !== targetKey(g.suggested)) targets[id] = key; else delete targets[id]; set({ targets }) }}
                onSeparate={(key) => set({ separate: [...new Set([...decisions.separate, key])] })} />
            ))}
          </ul>
          <Pager {...slice} total={groups.length} noun="Groups" onPage={setPage} />
        </div>
      ) : (
        <EmptyState icon={<Check size={18} aria-hidden />}
          title={view === 'merge' ? 'Nothing to merge' : view === 'many-ways' ? `Every ${one} is written one way` : 'No matches'}
          description={view === 'merge' && decisions.strictness !== 'broad' ? 'No values are this close. A broader match finds more.' : undefined}
          action={view === 'merge' && decisions.strictness !== 'broad' ? <Button size="sm" onClick={() => reset(() => set({ strictness: 'broad' }))}>Try Broad</Button> : undefined} />
      )}
    </>
  )
}

type Format = 'markdown' | 'json' | 'csv'
const EXT: Record<Format, { ext: string; mime: string; label: string }> = {
  markdown: { ext: 'md', mime: 'text/markdown', label: 'Markdown' },
  json: { ext: 'json', mime: 'application/json', label: 'JSON' },
  csv: { ext: 'csv', mime: 'text/csv', label: 'CSV' },
}

function Body({ ctx, onGo }: { ctx: ReadyContext; onGo: PageProps['onGo'] }) {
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
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <Tabs ariaLabel="Value types" value={family} onChange={setFamily} items={CONSOLIDATION_FAMILIES.map((f) => { const Icon = FAMILY_ICON[f]; return { id: f, icon: <Icon size={14} aria-hidden />, label: CONSOLIDATION_LABEL[f].many, count: reports[f].summary.distinct } })} />
        <Menu label="Export plan" items={(Object.keys(EXT) as Format[]).map((f) => ({ id: f, label: `${EXT[f].label} (.${EXT[f].ext})`, onSelect: () => exportAs(f) }))}
          trigger={(p) => <Button size="sm" icon={<Download size={13} aria-hidden />} {...p}>Export plan</Button>} />
      </div>
      <FamilyView key={family} ctx={ctx} onGo={onGo} family={family} report={reports[family]} decisions={choices[family] ?? DEFAULT_DECISIONS} onDecisions={(d) => setConsolidation(ctx.source, family, d)} />
    </>
  )
}

export default function ConsolidationPage({ onNavigate, onGo }: PageProps) {
  return (
    <GovernanceGate header={HEADER} onNavigate={onNavigate}>
      {(ctx) => (
        <>
          <GovernanceHeader header={HEADER} ctx={ctx} onGo={onGo} summaries={ctx.summaries} />
          <Body ctx={ctx} onGo={onGo} />
        </>
      )}
    </GovernanceGate>
  )
}
