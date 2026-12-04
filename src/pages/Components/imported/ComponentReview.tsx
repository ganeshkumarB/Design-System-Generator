/**
 * Review page for one imported component (#/components?imported=<id>): what was detected, why it
 * needs review, its tokens, and what to do with it. Previous and Next step through the review queue.
 */
import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import type { DesignSystem, ImportedComponent } from '../../../types/designSystem'
import { Badge, Button, Card, Tabs } from '../../../components/common'
import { findComponent } from '../../../components/ui-library'
import { useDesignSystem } from '../../../store/designSystemStore'
import { cssVariables, toVarName } from '../../../engine/resolve'
import { expectedStates, usageLabel } from '../../../engine/componentDetect'
import { APPROXIMATION_NOTE, ImportedPreview, LibraryPreview, StatusBadge, importedHref } from './importedUi'
import { SlotEditor } from './SlotEditor'
import { ReplacePanel, ReplacementPreview } from './ReplacePanel'

type Tab = 'preview' | 'props' | 'tokens' | 'code'

/** The neighbouring components still waiting for review, in list order, wrapping round */
function queueNeighbours(list: ImportedComponent[], id: string) {
  const at = list.findIndex((c) => c.id === id)
  const review = list.map((c, i) => ({ c, i })).filter((x) => x.c.status === 'review' && x.c.id !== id)
  if (!review.length) return { prev: undefined, next: undefined, position: 0, total: 0 }
  const next = review.find((x) => x.i > at) ?? review[0]
  const prev = [...review].reverse().find((x) => x.i < at) ?? review[review.length - 1]
  const inQueue = list[at]?.status === 'review'
  const total = review.length + (inQueue ? 1 : 0)
  const position = inQueue ? list.filter((c, i) => c.status === 'review' && i <= at).length : 0
  return { prev: prev.c, next: next.c, position, total }
}

function Compare({ c, ds }: { c: ImportedComponent; ds: DesignSystem }) {
  const def = findComponent(c.catalogType)
  return (
    <Card title="Current vs replacement" description={APPROXIMATION_NOTE}>
      <div className="grid gap-4 md:grid-cols-2">
        <figure className="flex min-w-0 flex-col gap-2">
          <figcaption className="text-[12.5px] font-medium text-ink-2">Current · {c.replacedFrom?.name ?? c.name} <span className="font-normal text-ink-3">(approximation)</span></figcaption>
          <ImportedPreview c={c.replacedFrom ? { ...c, ...c.replacedFrom } : c} ds={ds} values={c.replacedTokens ? Object.fromEntries(c.replacedTokens.map((t) => [t.name, t.value])) : undefined} />
        </figure>
        <figure className="flex min-w-0 flex-col gap-2">
          {c.replacement ? (
            <>
              <figcaption className="text-[12.5px] font-medium text-ink-2">Replacement · {c.replacement.name} <span className="font-normal text-ink-3">from {c.replacement.from}</span></figcaption>
              <ReplacementPreview c={c} ds={ds} />
            </>
          ) : def ? (
            <>
              <figcaption className="text-[12.5px] font-medium text-ink-2">Library {def.name.toLowerCase()} <span className="font-normal text-ink-3">with the system's own tokens</span></figcaption>
              <LibraryPreview id={def.id} ds={ds} />
            </>
          ) : (
            <>
              <figcaption className="text-[12.5px] font-medium text-ink-2">Replacement</figcaption>
              <p className="flex min-h-[180px] items-center justify-center rounded-control border border-dashed border-line px-6 text-center text-[12.5px] text-ink-3">No library component matches. Choose a replacement on the right to compare it here.</p>
            </>
          )}
        </figure>
      </div>
    </Card>
  )
}

function PropsTab({ c }: { c: ImportedComponent }) {
  const variantOf = new Map(c.variants.map((v) => [v.prop, v.values]))
  const expected = expectedStates(c.catalogType)
  return (
    <div className="flex flex-col gap-4">
      <Card title="Props" description={`${c.propNames.length} found in the source`}>
        {c.propNames.length ? (
          <ul className="divide-y divide-line">
            {c.propNames.map((p) => (
              <li key={p} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-[13px]">
                <span className="font-mono text-ink">{p}</span>
                {variantOf.has(p) ? <span className="text-[12px] text-ink-3">Variants: <span className="font-mono text-ink-2">{variantOf.get(p)!.join(' · ')}</span></span> : null}
                {c.replacement && <span className="text-[12px] text-ink-3">{c.replacement.propMap[p] ? <>maps to <span className="font-mono text-ink-2">{c.replacement.propMap[p]}</span></> : <span className="text-amber-800">not supported by {c.replacement.name}</span>}</span>}
              </li>
            ))}
          </ul>
        ) : <p className="text-[13px] text-ink-3">The scan found no props, so the component takes none or receives them in a way static analysis cannot read.</p>}
      </Card>
      <Card title="States" description="Interaction states found in the code. Missing states the library expects were added from the system.">
        {c.states.length ? (
          <ul className="flex flex-wrap gap-2">
            {c.states.map((s) => (
              <li key={s.state} className="flex items-center gap-1.5 rounded-control border border-line px-2.5 py-1.5 text-[12.5px] text-ink">
                <span className="capitalize">{s.state}</span>
                {s.found ? <Badge tone="success">Found</Badge> : expected.includes(s.state) ? <Badge tone="accent">Added</Badge> : <Badge>Missing</Badge>}
              </li>
            ))}
          </ul>
        ) : <p className="text-[13px] text-ink-3">No interaction states were found, and none are expected for this kind of component.</p>}
      </Card>
    </div>
  )
}

function CodeTab({ c, ds }: { c: ImportedComponent; ds: DesignSystem }) {
  const { activeTheme } = useDesignSystem()
  const vars = useMemo(() => {
    const prefix = `--ds-${toVarName(`component.${c.id}.`)}`
    return Object.entries(cssVariables(ds, activeTheme)).filter(([k]) => k.startsWith(prefix))
  }, [ds, activeTheme, c.id])
  return (
    <div className="flex flex-col gap-4">
      <Card title="Source" description="Where the component is defined. The app reads the scan; it never runs or changes this code.">
        <p className="font-mono text-[12.5px] text-ink">{c.sourceFile}:{c.line}</p>
        <p className="mt-1 text-[12.5px] text-ink-3">{usageLabel(c)}{c.usage.files.length ? `: ${c.usage.files.slice(0, 6).join(', ')}${c.usage.files.length > 6 ? ` and ${c.usage.files.length - 6} more` : ''}` : ''}</p>
      </Card>
      <Card title="Component tokens" description={`As exported for the ${activeTheme.name} theme`}>
        {vars.length ? <pre className="scrollbar-thin overflow-x-auto rounded-control bg-slate-50 p-3 font-mono text-[12px] leading-[1.6] text-ink">{vars.map(([k, v]) => `${k}: ${v};`).join('\n')}</pre> : <p className="text-[13px] text-ink-3">This component has no tokens.</p>}
      </Card>
      {c.replacement?.code && (
        <Card title={`Replacement code · ${c.replacement.ref}`} description="Pasted or uploaded; parsed for props and tokens, never run.">
          <pre className="scrollbar-thin max-h-[420px] overflow-auto rounded-control bg-slate-50 p-3 font-mono text-[12px] leading-[1.6] text-ink">{c.replacement.code}</pre>
        </Card>
      )}
    </div>
  )
}

export function ComponentReview({ c }: { c: ImportedComponent }) {
  const { active } = useDesignSystem()
  const [tab, setTab] = useState<Tab>('preview')
  const { prev, next, position, total } = queueNeighbours(active.components ?? [], c.id)
  const go = (to?: ImportedComponent) => { if (to) window.location.hash = importedHref(to.id).slice(1) }

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Review queue" className="flex flex-wrap items-center justify-between gap-2">
        <a href="#/components?view=imported" className="inline-flex items-center gap-1 text-[12.5px] font-medium text-accent-700 hover:underline"><ArrowLeft size={13} aria-hidden />All imported components</a>
        <span className="flex items-center gap-2">
          {total > 0 && <span className="text-[12.5px] text-ink-3 tabular">{position ? `${position} of ${total} to review` : `${total} to review`}</span>}
          <Button size="sm" icon={<ChevronLeft size={14} aria-hidden />} disabled={!prev} onClick={() => go(prev)} aria-label={prev ? `Previous: ${prev.name}` : 'Previous'}>Previous</Button>
          <Button size="sm" iconRight={<ChevronRight size={14} aria-hidden />} disabled={!next} onClick={() => go(next)} aria-label={next ? `Next: ${next.name}` : 'Next'}>Next</Button>
        </span>
      </nav>

      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">{c.name}</h1>
          <StatusBadge status={c.status} />
          {c.catalogType ? <Badge>{findComponent(c.catalogType)?.name ?? c.catalogType}</Badge> : <Badge>Custom</Badge>}
        </div>
        <p className="text-[12.5px] text-ink-3"><span className="font-mono text-ink-2">{c.sourceFile}</span> · {usageLabel(c)}</p>
      </header>

      {c.reasons.length > 0 && (
        <section aria-labelledby="review-reasons" className={c.status === 'review' ? 'rounded-card border border-amber-200 bg-amber-50 px-4 py-3' : 'rounded-card border border-line bg-surface-2 px-4 py-3'}>
          <h2 id="review-reasons" className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
            {c.status === 'review' && <AlertTriangle size={14} aria-hidden className="text-amber-700" />}
            {c.status === 'review' ? 'Why it needs review' : 'Found at import'}
          </h2>
          <ul className="mt-1 list-disc pl-5 text-[12.5px] leading-[1.55] text-ink-2">{c.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </section>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Tabs ariaLabel="Component details" value={tab} onChange={setTab} items={[{ id: 'preview', label: 'Preview' }, { id: 'props', label: 'Props', count: c.propNames.length }, { id: 'tokens', label: 'Tokens', count: c.slots.length }, { id: 'code', label: 'Code' }]} />
          <div role="tabpanel" aria-label={tab[0].toUpperCase() + tab.slice(1)}>
            {tab === 'preview' && <Compare c={c} ds={active} />}
            {tab === 'props' && <PropsTab c={c} />}
            {tab === 'tokens' && <Card title="Tokens used"><SlotEditor c={c} /></Card>}
            {tab === 'code' && <CodeTab c={c} ds={active} />}
          </div>
        </div>
        <ReplacePanel c={c} onEditTokens={() => setTab('tokens')} />
      </div>
    </div>
  )
}
