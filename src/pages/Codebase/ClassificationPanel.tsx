import { useId, useMemo, useState, type ReactNode } from 'react'
import type { ScanResult, ScannedComponent, StyleSourceKind, StyleState } from '../../codebase/types'
import { CATEGORIES, CATEGORY_BY_ID, categoryLabel, type CategoryId, type Classification, type EvidenceSignal } from '../../codebase/classify'
import { categoryStore } from '../../codebase/categoryStore'
import { sourceKey } from '../../codebase/store'
import { FAMILY_LABEL, visualStyle } from '../../codebase/visualStyle'
import { Badge, Select } from '../../components/common'
import { cx } from '../../utils/format'
import { Chip, SourceRef } from './codebaseUi'
import { plural } from './helpers'

const SIGNAL_LABEL: Record<EvidenceSignal, string> = { name: 'Name', markup: 'Markup', semantics: 'ARIA', props: 'Props', packages: 'Packages', children: 'Children', structure: 'Location', styles: 'Styles' }
const SOURCE_LABEL: Record<StyleSourceKind, string> = { tailwind: 'Utility classes', stylesheet: 'Imported stylesheet', 'css-module': 'CSS module', styled: 'Styled template', 'sfc-style': 'Vue <style> block', inline: 'Inline style', 'global-class': 'Global stylesheet' }
const STATES: StyleState[] = ['base', 'hover', 'focus', 'active', 'disabled']
const STATE_LABEL: Record<StyleState, string> = { base: 'Default', hover: 'Hover', focus: 'Focus', active: 'Active or selected', disabled: 'Disabled' }
const CONF_TONE = { high: 'success', medium: 'warning', low: 'danger' } as const

/** `A · Action` with the kind, or Unclassified; compact for table cells */
export function CategoryBadge({ k, compact }: { k: Classification | undefined; compact?: boolean }) {
  if (!k || !k.category) {
    return <span title={k?.uncertain ?? 'Not classified'} className="text-[12px] text-ink-3">Unclassified</span>
  }
  const info = CATEGORY_BY_ID.get(k.category)!
  const title = `${categoryLabel(k.category)}${k.kind ? `, ${k.kind}` : ''}. ${k.manual ? 'Set by you.' : `Confidence ${k.confidence.label} (${Math.round(k.confidence.score * 100)}%).`}`
  return (
    <span title={title} className="inline-flex min-w-0 items-center gap-1.5">
      <span aria-hidden className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border border-line bg-surface-2 font-mono text-[10.5px] font-semibold text-ink-2">{info.letter}</span>
      <span className="truncate text-[12px] text-ink">{compact ? (k.kind ?? info.label) : `${info.label}${k.kind ? ` · ${k.kind}` : ''}`}</span>
      {k.manual
        ? <span className="shrink-0 text-[11px] text-accent-700">Set by you</span>
        : !compact && <span className="tabular shrink-0 text-[11px] text-ink-3">{Math.round(k.confidence.score * 100)}%</span>}
    </span>
  )
}

function Section({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-line py-4">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-ink">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function CategorySection({ scan, component: c, classification: k }: { scan: ScanResult; component: ScannedComponent; classification: Classification | undefined }) {
  const selectId = useId()
  const [saved, setSaved] = useState<string | null>(null)
  if (!k) return null
  const source = sourceKey(scan)
  const current = categoryStore.get(source)[c.id]
  const options = [
    { value: 'auto', label: 'Detected from the source' },
    ...CATEGORIES.map((x) => ({ value: x.id, label: `${x.letter} · ${x.label}` })),
    { value: 'none', label: 'Unclassified' },
  ]
  const onChange = (value: string) => {
    const r = categoryStore.set(source, c.id, value === 'auto' ? null : (value as CategoryId | 'none'))
    setSaved(r.ok ? (value === 'auto' ? 'Correction removed; the detected category applies again.' : 'Saved. Later scans of this project keep this correction.') : `Could not save: ${r.message}`)
  }
  const evidence = k.category || k.manual ? k.evidence : (k.alternatives[0]?.evidence ?? [])
  const evidenceFor = k.manual ? k.detected : k.category ?? k.alternatives[0]?.category
  const others = (k.category ? k.alternatives : k.alternatives.slice(1)).filter((a) => a.category !== k.category)

  return (
    <Section
      title={<>Category {k.category ? <CategoryBadge k={k} /> : <Badge tone="neutral">Unclassified</Badge>}{!k.manual && k.category && <Badge tone={CONF_TONE[k.confidence.label]}>Confidence {k.confidence.label}</Badge>}</>}
      aside={
        <span className="flex items-center gap-2">
          <label htmlFor={selectId} className="text-[12px] text-ink-2">Set category</label>
          <Select id={selectId} selectSize="sm" className="w-[210px]" value={current ?? 'auto'} onChange={(e) => onChange(e.target.value)} options={options} />
        </span>
      }
    >
      {saved && <p role="status" className="mb-2 text-[12px] text-ink-2">{saved}</p>}
      {k.manual && <p className="mb-2 text-[12.5px] text-ink-2">You set this category. The evidence the scan found is still listed below.</p>}
      {!k.category && k.uncertain && <p className="mb-2 text-[12.5px] text-ink-2">{k.uncertain}. It is left unclassified rather than placed in a category the source does not support.</p>}
      {evidence.length > 0 ? (
        <>
          <h4 className="mb-1 text-[12px] font-semibold text-ink-2">{!evidenceFor ? 'Evidence' : k.manual ? `Evidence the scan found, for ${CATEGORY_BY_ID.get(evidenceFor)!.label}` : k.category ? 'Evidence' : `Evidence for ${CATEGORY_BY_ID.get(evidenceFor)!.label}`}</h4>
          <ul className="divide-y divide-line rounded-[10px] border border-line text-[12.5px]">
            {evidence.map((e, i) => (
              <li key={i} className="flex items-center justify-between gap-3 px-2.5 py-1.5">
                <span className="min-w-0 text-ink [overflow-wrap:anywhere]">{e.detail}</span>
                <span className="flex shrink-0 items-center gap-2 text-[11.5px] text-ink-3">{SIGNAL_LABEL[e.signal]}<span className="tabular w-8 text-right">+{Math.round(e.weight * 100)}</span></span>
              </li>
            ))}
          </ul>
        </>
      ) : <p className="text-[12.5px] text-ink-2">Nothing in the source points to a category: the name, markup, ARIA attributes, props and packages give no signal.</p>}
      {others.length > 0 && (
        <p className="mt-2 text-[12px] text-ink-2">
          Also possible: {others.slice(0, 3).map((a) => `${CATEGORY_BY_ID.get(a.category)!.label} (${Math.round(a.score * 100)})`).join(', ')}
        </p>
      )}
      <p className="mt-2 text-[11.5px] text-ink-3">Scores add the evidence of each kind, capped so no single kind decides alone. A category is assigned when its evidence reaches 45 points and competing evidence does not pull confidence below 40%.</p>
    </Section>
  )
}

export function VisualStyleSection({ scan, component: c, classification: k, iconIds }: { scan: ScanResult; component: ScannedComponent; classification: Classification | undefined; iconIds: Set<string> }) {
  const v = useMemo(() => visualStyle(c, k, iconIds), [c, k, iconIds])
  const t = v.traits
  const decls = c.style?.decls ?? {}
  const rows = STATES.flatMap((s) => Object.entries(decls[s] ?? {}).map(([prop, values]) => ({ state: s, prop, values })))
  const traitItems: Array<[string, string]> = [
    ['Corner radius', t.radius ? `${t.radius.shape[0].toUpperCase()}${t.radius.shape.slice(1)}${t.radius.px !== null ? `, ${t.radius.px >= 999 ? 'fully round' : `${Math.round(t.radius.px * 10) / 10}px`}` : `, ${t.radius.raw}`}` : 'Not declared'],
    ['Fill', { solid: 'Solid', translucent: 'Translucent', transparent: 'Transparent', gradient: 'Gradient', none: 'Not declared' }[t.fill]],
    ['Border', t.border ? 'Yes' : 'None declared'],
    ['Shadow', { none: 'None declared', subtle: 'Subtle', elevated: 'Elevated', glow: 'Glow' }[t.shadow]],
    ...(t.padding ? [['Padding', t.padding] as [string, string]] : []),
    ...(t.height ? [['Height', t.height] as [string, string]] : []),
    ...(t.fontSize || t.fontWeight ? [['Type', [t.fontSize, t.fontWeight && `weight ${t.fontWeight}`].filter(Boolean).join(', ')] as [string, string]] : []),
  ]
  const states = Object.entries(t.states)

  return (
    <Section title={<>Visual style {v.family && <Badge tone="neutral">{FAMILY_LABEL[v.family]}</Badge>}{t.coverage !== 'none' && <Badge tone={CONF_TONE[v.confidence]}>Confidence {v.confidence}</Badge>}</>}>
      {v.labels.length > 0 ? (
        <ul className="mb-3 grid gap-2 sm:grid-cols-2" aria-label="Style labels">
          {v.labels.map((l) => (
            <li key={l.id} className="rounded-[10px] border border-line px-2.5 py-2">
              <p className="text-[12.5px] font-semibold text-ink">{l.label}</p>
              <ul className="mt-0.5 space-y-0.5 text-[11.5px] text-ink-2">{l.evidence.map((e, i) => <li key={i} className="font-mono text-[11px] [overflow-wrap:anywhere]">{e}</li>)}</ul>
            </li>
          ))}
        </ul>
      ) : t.coverage !== 'none' && (
        <p className="mb-3 text-[12.5px] text-ink-2">{v.family ? 'The declarations found do not match any of the named styles for this kind of component.' : 'Style labels are given to buttons, dropdowns, navigation and cards. The traits below still describe this component.'}</p>
      )}

      {t.coverage !== 'none' && (
        <dl className="mb-3 grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-4">
          {traitItems.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[11.5px] font-medium text-ink-3">{label}</dt>
              <dd className="mt-0.5 text-[12.5px] text-ink [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
          <div className="col-span-2 min-w-0 sm:col-span-4">
            <dt className="text-[11.5px] font-medium text-ink-3">Interaction states styled</dt>
            <dd className="mt-0.5 text-[12.5px] text-ink">
              {states.length === 0 ? <span className="text-ink-2">None: no hover, focus, active or disabled styles were found</span> : (
                <span className="flex flex-wrap gap-1.5">{states.map(([s, props]) => <Chip key={s} title={props.join(', ')}>{STATE_LABEL[s as StyleState]}<span className="ml-1 text-ink-3">{props.slice(0, 2).join(', ')}{props.length > 2 ? '…' : ''}</span></Chip>)}</span>
              )}
              {!t.states.focus && t.coverage === 'styled' && v.family && (v.family !== 'card' || v.labels.some((l) => l.id === 'interactive')) && <span className="mt-1 block text-[12px] text-amber-800">No focus style was found in the source. Check the component shows a visible focus indicator.</span>}
            </dd>
          </div>
        </dl>
      )}

      {v.gaps.length > 0 && (
        <div className={cx('mb-3 rounded-[10px] border px-3 py-2 text-[12.5px] leading-[1.5]', t.coverage === 'none' ? 'border-line bg-surface-2' : 'border-amber-200 bg-amber-50')}>
          <ul className="list-disc space-y-0.5 pl-4 text-ink-2">{v.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>
        </div>
      )}

      {(c.style?.sources.length ?? 0) > 0 && (
        <div className="mb-2">
          <h4 className="mb-1 text-[12px] font-semibold text-ink-2">Where the styles come from</h4>
          <ul className="divide-y divide-line rounded-[10px] border border-line text-[12.5px]">
            {c.style!.sources.map((s, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-2.5 py-1.5">
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{SOURCE_LABEL[s.kind]}</span>
                  {s.file && <SourceRef source={scan.source} file={s.file} max={52} />}
                </span>
                <span className="min-w-0 text-[11.5px] text-ink-3"><span className="font-mono text-[11px] [overflow-wrap:anywhere]">{s.detail}</span> · {plural(s.count, 'declaration')}</span>
              </li>
            ))}
          </ul>
          {c.style!.sources.some((s) => s.kind === 'global-class') && <p className="mt-1 text-[11.5px] text-ink-3">Global stylesheet rules are matched by class name only, because the file that defines them is not imported by this component.</p>}
        </div>
      )}

      {rows.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer rounded-[4px] text-[12.5px] font-medium text-accent-700 hover:text-accent-800">All declarations ({rows.length})</summary>
          <div className="scrollbar-thin mt-2 overflow-x-auto rounded-[10px] border border-line">
            <table className="w-full min-w-[520px] border-collapse text-left text-[12px]">
              <thead className="bg-surface-2 text-[11.5px] text-ink-2">
                <tr>{['State', 'Property', 'Values'].map((h) => <th key={h} scope="col" className="border-b border-line px-2.5 py-1.5 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={`${r.state}:${r.prop}`} className="align-top">
                    <td className="px-2.5 py-1 text-ink-2">{STATE_LABEL[r.state]}</td>
                    <th scope="row" className="px-2.5 py-1 font-mono text-[11.5px] font-medium text-ink">{r.prop}</th>
                    <td className="px-2.5 py-1 font-mono text-[11.5px] text-ink-2 [overflow-wrap:anywhere]">{r.values.join(' | ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-[11.5px] text-ink-3">Read from the source as text. Several values mean variants or rules set the property differently; the browser's cascade is not applied.</p>
        </details>
      )}
    </Section>
  )
}
