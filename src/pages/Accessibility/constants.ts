import type { ManualCategory, ManualStatus, Outcome } from '../../accessibility'

/** Text colours that keep 4.5:1 on white and on the tinted badge fills */
export const OUTCOME_TEXT: Record<Outcome, string> = { failure: 'text-red-700', warning: 'text-amber-800', manual: 'text-sky-800', pass: 'text-emerald-800' }
/** Short words for dense rows and table headers */
export const OUTCOME_SHORT: Record<Outcome, string> = { failure: 'Failure', warning: 'Warning', manual: 'Manual', pass: 'Passed' }
export const OUTCOME_ONE: Record<Outcome, string> = { failure: 'Failure', warning: 'Warning', manual: 'Needs manual review', pass: 'Passed' }
export const OUTCOME_PLURAL: Record<Outcome, string> = { failure: 'Failures', warning: 'Warnings', manual: 'Needs manual review', pass: 'Passed' }

export const selectClass = 'h-8 min-w-0 rounded-control border border-line bg-surface pl-2.5 pr-7 text-[12.5px] text-ink hover:border-line-strong focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-200'

/** DOM-safe id for a finding; finding ids contain colons, pipes and paths */
export const findingDomId = (id: string) => `a11y-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`
export const findingButtonId = (id: string) => `${findingDomId(id)}-toggle`

export interface ManualFilter { category: ManualCategory | 'all'; status: ManualStatus | 'all' }
export const DEFAULT_MANUAL_FILTER: ManualFilter = { category: 'all', status: 'all' }
