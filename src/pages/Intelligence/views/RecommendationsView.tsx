import { useMemo, useState } from 'react'
import { Check, Eye, EyeOff, RotateCcw, Undo2, Wand2, X } from 'lucide-react'
import type { Recommendation } from '../../../intelligence'
import { describeFix, fixPreview } from '../../../intelligence'
import { useDesignSystem } from '../../../store/designSystemStore'
import { useToast } from '../../../hooks/useToast'
import { Badge, Button, Card, ColorSwatch, Dialog, SegmentedControl } from '../../../components/common'
import type { AuditApi } from '../IntelligencePage'
import { CATEGORY_LABEL, SEVERITY_LABEL, SEVERITY_TONE } from '../shared'
import { NoAudit } from './NoAudit'

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

export function RecommendationsView({ audit }: { audit: AuditApi }) {
  const r = audit.result
  const { active } = useDesignSystem()
  const { toast } = useToast()
  const [reviewing, setReviewing] = useState<Recommendation | null>(null)
  const [filter, setFilter] = useState<'all' | 'fixable' | 'manual'>('all')
  const list = useMemo(() => audit.visibleRecommendations.filter((x) => filter === 'all' || (filter === 'fixable' ? !!x.fix : !x.fix)), [audit.visibleRecommendations, filter])
  const dismissedList = useMemo(() => (r ? r.recommendations.filter((x) => audit.dismissed.has(x.id)) : []), [r, audit.dismissed])
  const ignoredList = useMemo(() => (r ? r.recommendations.filter((x) => audit.ignored.has(x.id)) : []), [r, audit.ignored])

  if (!r) return <NoAudit audit={audit} what="recommendations" />

  const apply = (x: Recommendation) => {
    audit.apply(x)
    setReviewing(null)
    toast({ title: 'Fix applied', description: `${describeFix(x.fix!)} · Undo is available until the next fix.` })
  }
  const issueOf = (x: Recommendation) => r.issues.find((i) => i.id === x.issueId)

  return (
    <div className="flex flex-col gap-4">
      {audit.lastApplied && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-accent-200 bg-accent-50 px-4 py-2.5 text-[12.5px] text-accent-900" role="status">
          <span><Check size={13} className="mr-1 inline" aria-hidden />Applied “{audit.lastApplied.recommendation.title}”. The audit re-ran on the updated system.</span>
          <Button size="xs" variant="secondary" icon={<Undo2 size={12} />} onClick={() => { audit.undo(); toast({ title: 'Fix undone', description: 'The system is back to its previous state.' }) }}>Undo</Button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl ariaLabel="Recommendation filter" size="sm" value={filter} onChange={setFilter} options={[{ value: 'all', label: `All ${audit.visibleRecommendations.length}` }, { value: 'fixable', label: `One-click ${audit.visibleRecommendations.filter((x) => x.fix).length}` }, { value: 'manual', label: `Manual ${audit.visibleRecommendations.filter((x) => !x.fix).length}` }]} />
        <p className="text-[12.5px] text-ink-3">Review shows the exact change before anything is written. Ignore hides for this run; Dismiss hides until you restore it.</p>
      </div>

      {list.length === 0 ? <Card><p className="text-[13px] text-ink-2">Nothing open in this filter.</p></Card> : (
        <ul className="flex flex-col gap-2">
          {list.map((x) => (
            <li key={x.id} className="rounded-card border border-line bg-surface px-4 py-3">
              <div className="flex flex-wrap items-start gap-3">
                <Badge tone={SEVERITY_TONE[x.severity]} className="mt-0.5 w-[88px] shrink-0 justify-center">{SEVERITY_LABEL[x.severity]}</Badge>
                <div className="min-w-[260px] flex-1">
                  <p className="text-[13.5px] font-semibold text-ink">{x.title}</p>
                  <p className="mt-0.5 text-[12.5px] leading-[1.5] text-ink-2">{x.summary}</p>
                  <p className="mt-1 text-[11.5px] text-ink-4">{CATEGORY_LABEL[x.category]} · {x.impact} impact · {x.effort} effort{x.fix ? ` · ${describeFix(x.fix)}` : ' · manual change'}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1">
                  <Button size="xs" variant="secondary" icon={<Eye size={12} />} onClick={() => setReviewing(x)}>Review</Button>
                  {x.fix && <Button size="xs" variant="primary" icon={<Wand2 size={12} />} onClick={() => setReviewing(x)}>Apply fix</Button>}
                  <Button size="xs" variant="ghost" icon={<EyeOff size={12} />} onClick={() => audit.ignore(x.id)} title="Hide for this audit run">Ignore</Button>
                  <Button size="xs" variant="ghost" icon={<X size={12} />} onClick={() => { audit.dismiss(x.id); toast({ title: 'Dismissed', description: 'Restore it from the dismissed list below.' }) }} title="Hide until restored">Dismiss</Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {(ignoredList.length > 0 || dismissedList.length > 0) && (
        <Card title="Hidden" description={`${ignoredList.length} ignored for this run · ${dismissedList.length} dismissed`} padded={false}>
          <ul>
            {ignoredList.map((x) => <li key={x.id} className="flex items-center justify-between gap-3 border-b border-line px-4 py-2 text-[12.5px] last:border-b-0"><span className="text-ink-2"><Badge>ignored</Badge> {x.title}</span><Button size="xs" variant="ghost" icon={<RotateCcw size={12} />} onClick={() => audit.unignore(x.id)}>Show</Button></li>)}
            {dismissedList.map((x) => <li key={x.id} className="flex items-center justify-between gap-3 border-b border-line px-4 py-2 text-[12.5px] last:border-b-0"><span className="text-ink-2"><Badge tone="warning">dismissed</Badge> {x.title}</span><Button size="xs" variant="ghost" icon={<RotateCcw size={12} />} onClick={() => audit.restoreDismissed(x.id)}>Restore</Button></li>)}
          </ul>
        </Card>
      )}

      {reviewing && (
        <Dialog
          open
          onClose={() => setReviewing(null)}
          width="md"
          title={reviewing.title}
          description={reviewing.summary}
          footer={<><Button variant="secondary" onClick={() => setReviewing(null)}>Cancel</Button>{reviewing.fix ? <Button variant="primary" icon={<Wand2 size={14} />} onClick={() => apply(reviewing)}>Apply fix</Button> : <Button variant="primary" onClick={() => setReviewing(null)}>Got it</Button>}</>}
        >
          <div className="flex flex-col gap-4 py-2 text-[13px]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Why</p>
              <p className="mt-1 leading-[1.55] text-ink-2">{reviewing.rationale}</p>
              {issueOf(reviewing) && <p className="mt-1 text-[12px] text-ink-3">Finding: {issueOf(reviewing)!.description}</p>}
            </div>
            {reviewing.fix ? (() => {
              const p = fixPreview(active, reviewing.fix)
              return (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">The change</p>
                  <p className="mt-1 text-ink-2">{describeFix(reviewing.fix)}</p>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <div className="rounded-control border border-line bg-slate-50 px-3 py-2">
                      <p className="text-[11px] text-ink-3">Current</p>
                      <p className="mt-0.5 flex items-center gap-2 font-mono text-[12.5px] text-ink">{p.currentResolved && HEX.test(p.currentResolved) && <ColorSwatch color={p.currentResolved} size={16} />}{p.current}{p.currentResolved && p.currentResolved !== p.current && <span className="text-ink-4">{p.currentResolved}</span>}</p>
                    </div>
                    <div className="rounded-control border border-accent-200 bg-accent-50 px-3 py-2">
                      <p className="text-[11px] text-accent-700">Proposed</p>
                      <p className="mt-0.5 flex items-center gap-2 font-mono text-[12.5px] text-ink">{p.proposedResolved && HEX.test(p.proposedResolved) && <ColorSwatch color={p.proposedResolved} size={16} />}{p.proposed}{p.proposedResolved && p.proposedResolved !== p.proposed && <span className="text-ink-4">{p.proposedResolved}</span>}</p>
                    </div>
                  </div>
                  <p className="mt-2 text-[12px] text-ink-3">Applying writes to the active system, saves it and re-runs the audit. One level of undo is kept.</p>
                </div>
              )
            })() : (
              <p className="rounded-control bg-slate-50 px-3 py-2 text-[12.5px] text-ink-2">This recommendation needs a human decision, so there is no automatic fix. Use the links in the audit results to open the affected tokens or components.</p>
            )}
          </div>
        </Dialog>
      )}
    </div>
  )
}
