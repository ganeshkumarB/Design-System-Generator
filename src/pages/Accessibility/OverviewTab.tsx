import type { ReactNode } from 'react'
import { Info, UserRoundCheck } from 'lucide-react'
import { CATEGORIES, COVERAGE_NOTE, SOURCES, SOURCE_LABEL, type CategoryId, type FindingSource, type Outcome, type WorkspaceSummary } from '../../accessibility'
import { Button, Card } from '../../components/common'
import { cx } from '../../utils/format'
import { OUTCOME_PLURAL, OUTCOME_SHORT } from './constants'
import { CountLink, Notice, OutcomeIcon } from './ui'

const COLUMNS: Outcome[] = ['failure', 'warning', 'manual', 'pass']
const NOUN: Record<Outcome, string> = { failure: 'failures', warning: 'warnings', manual: 'items that need manual review', pass: 'passed checks' }

export interface OverviewProps {
  summary: WorkspaceSummary
  /** Open the automated findings list; no source means every source */
  onOpen: (target: { source?: FindingSource; outcome: Outcome; category?: CategoryId }) => void
  onOpenManual: (target: { category?: CategoryId | 'general' }) => void
  /** Per-source line under the name, and an action when the source has nothing to check yet */
  sourceInfo: Record<FindingSource, { detail: ReactNode; action?: ReactNode; unavailable?: boolean }>
}

function Th({ outcome }: { outcome: Outcome }) {
  return <th scope="col" className="w-[16%] px-1 py-2 text-right text-[11.5px] font-medium sm:w-[17%] sm:px-2 sm:text-[12.5px]"><span className="inline-flex items-center justify-end gap-1"><OutcomeIcon outcome={outcome} size={12} className="hidden sm:block" /><span className="hidden sm:inline">{outcome === 'manual' ? 'Manual' : OUTCOME_PLURAL[outcome]}</span><span className="sm:hidden">{OUTCOME_SHORT[outcome]}</span></span></th>
}

export function OverviewTab({ summary, onOpen, onOpenManual, sourceInfo }: OverviewProps) {
  const m = summary.manualReview
  const totals: Array<{ outcome: Outcome; sub: string; open: () => void }> = [
    { outcome: 'failure', sub: 'Automated checks that did not meet the criterion', open: () => onOpen({ outcome: 'failure' }) },
    { outcome: 'warning', sub: 'Likely problems and advisory findings to review', open: () => onOpen({ outcome: 'warning' }) },
    { outcome: 'manual', sub: `${summary.scannerManual} from the code scanner, ${m.notReviewed} checklist items not reviewed`, open: () => onOpenManual({}) },
    { outcome: 'pass', sub: 'Automated checks that passed. Not counted for the codebase', open: () => onOpen({ outcome: 'pass' }) },
  ]
  return (
    <div className="flex flex-col gap-4">
      <Notice icon={<Info size={15} aria-hidden />}>
        <p className="font-medium text-ink">{COVERAGE_NOTE}</p>
        <p className="mt-0.5">Counts below are results of checks that ran on the tokens, component definitions and scanned source in this workspace. Nothing is estimated, and there is no score: the manual review covers what automation cannot decide.</p>
      </Notice>

      <section aria-labelledby="a11y-totals">
        <h2 id="a11y-totals" className="sr-only">Totals</h2>
        <ul className="grid grid-cols-2 overflow-hidden rounded-card border border-line bg-surface shadow-card lg:grid-cols-4">
          {totals.map((t, i) => {
            const count = summary.totals[t.outcome]
            return (
              <li key={t.outcome} className={cx('border-line', i % 2 === 1 && 'border-l', i >= 2 && 'border-t lg:border-t-0', i === 2 && 'lg:border-l')}>
                <button type="button" onClick={t.open} disabled={count === 0} aria-label={`${count} ${NOUN[t.outcome]}${count ? '. Open the list' : ''}`} className="flex h-full w-full flex-col items-start gap-1 px-4 py-3.5 text-left motion-safe:transition-colors hover:bg-slate-50 disabled:hover:bg-transparent sm:px-5">
                  <span className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-2"><OutcomeIcon outcome={t.outcome} size={13} />{OUTCOME_PLURAL[t.outcome]}</span>
                  <span className="text-[26px] font-semibold leading-8 tabular text-ink">{count}</span>
                  <span className="text-[12px] leading-[1.4] text-ink-3">{t.sub}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="a11y-manual-summary" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-card border border-dashed border-line-strong bg-surface px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id="a11y-manual-summary" className="flex items-center gap-1.5 text-[13px] font-semibold text-ink"><UserRoundCheck size={14} aria-hidden className="text-ink-3" />Manual review, set by reviewers</h2>
          <p className="mt-0.5 text-[12.5px] text-ink-2"><span className="tabular font-medium text-ink">{m.reviewed} of {m.total} reviewed</span>: <span className="tabular">{m.pass}</span> pass, <span className="tabular">{m.fail}</span> fail, <span className="tabular">{m.na}</span> not applicable. These are human judgements and are not part of the automated counts above.</p>
        </div>
        <Button size="sm" onClick={() => onOpenManual({})}>Open checklist</Button>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="By source" description="Automated findings from each source. Product codebase checks list issues found; passes are not counted." padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-[12.5px]">
              <caption className="sr-only">Automated findings by source and outcome. Each count opens the matching list.</caption>
              <thead><tr className="border-b border-line text-ink-3"><th scope="col" className="px-4 py-2 text-left font-medium sm:px-5">Source</th>{COLUMNS.map((o) => <Th key={o} outcome={o} />)}</tr></thead>
              <tbody>
                {SOURCES.map((s) => {
                  const info = sourceInfo[s]
                  return (
                    <tr key={s} className="border-b border-line align-top last:border-b-0">
                      <th scope="row" className="px-4 py-2.5 text-left font-normal sm:px-5">
                        <span className="block font-medium text-ink">{SOURCE_LABEL[s]}</span>
                        <span className="block text-[12px] leading-[1.4] text-ink-3">{info.detail}</span>
                        {info.action && <span className="mt-1.5 block">{info.action}</span>}
                      </th>
                      {COLUMNS.map((o) => (
                        <td key={o} className="px-1 py-2.5 text-right sm:px-2">
                          {info.unavailable ? <span className="text-ink-3"><span aria-hidden>-</span><span className="sr-only">Not available</span></span>
                            : s === 'codebase' && o === 'pass' ? <span className="text-[12px] text-ink-3">Not counted</span>
                              : <CountLink count={summary.bySource[s][o]} label={`${NOUN[o]} in ${SOURCE_LABEL[s]}`} onOpen={() => onOpen({ source: s, outcome: o })} />}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="By category" description="Manual review adds checklist items nobody has reviewed yet to the findings the code scanner could not decide." padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-[12.5px]">
              <caption className="sr-only">Findings by category and outcome. Each count opens the matching list.</caption>
              <thead><tr className="border-b border-line text-ink-3"><th scope="col" className="px-4 py-2 text-left font-medium sm:px-5">Category</th>{COLUMNS.map((o) => <Th key={o} outcome={o} />)}</tr></thead>
              <tbody>
                {CATEGORIES.map((c) => (
                  <tr key={c.id} className="border-b border-line">
                    <th scope="row" className="px-4 py-2 text-left font-medium text-ink sm:px-5">{c.name}</th>
                    {COLUMNS.map((o) => (
                      <td key={o} className="px-1 py-2 text-right sm:px-2">
                        <CountLink count={summary.byCategory[c.id][o]} label={`${NOUN[o]} in ${c.name}`} onOpen={() => (o === 'manual' ? onOpenManual({ category: c.id }) : onOpen({ outcome: o, category: c.id }))} />
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th scope="row" className="px-4 py-2 text-left font-normal sm:px-5"><span className="block font-medium text-ink">General</span><span className="block text-[12px] text-ink-3">Reflow, resize, motion, pointer: manual checks only</span></th>
                  {COLUMNS.map((o) => (
                    <td key={o} className="px-1 py-2 text-right sm:px-2">
                      {o === 'manual' ? <CountLink count={summary.checklistOpen.general} label="general checks not reviewed" onOpen={() => onOpenManual({ category: 'general' })} /> : <span className="text-ink-3"><span aria-hidden>-</span><span className="sr-only">No automated checks</span></span>}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  )
}
