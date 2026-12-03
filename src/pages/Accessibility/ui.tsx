import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, CircleDashed, CircleMinus, ClipboardList, TriangleAlert } from 'lucide-react'
import { OUTCOME_LABEL, type Outcome } from '../../accessibility'
import { MANUAL_STATUS_LABEL, type ManualStatus } from '../../accessibility'
import { cx } from '../../utils/format'
import { OUTCOME_SHORT, OUTCOME_TEXT, selectClass } from './constants'

const OUTCOME_ICON = { failure: CircleAlert, warning: TriangleAlert, manual: ClipboardList, pass: CircleCheck } as const
const OUTCOME_FILL: Record<Outcome, string> = { failure: 'bg-red-50 border-red-200', warning: 'bg-amber-50 border-amber-200', manual: 'bg-sky-50 border-sky-200', pass: 'bg-emerald-50 border-emerald-200' }

export function OutcomeIcon({ outcome, size = 14, className }: { outcome: Outcome; size?: number; className?: string }) {
  const Icon = OUTCOME_ICON[outcome]
  return <Icon size={size} aria-hidden className={cx('shrink-0', OUTCOME_TEXT[outcome], className)} />
}

/** Outcome as icon plus word; colour only reinforces */
export function OutcomeBadge({ outcome, advisory, long, className }: { outcome: Outcome; advisory?: boolean; long?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex h-[22px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 text-[11.5px] font-medium', OUTCOME_FILL[outcome], OUTCOME_TEXT[outcome], className)}>
      <OutcomeIcon outcome={outcome} size={12} />
      {long ? OUTCOME_LABEL[outcome] : OUTCOME_SHORT[outcome]}
      {advisory && <span className="font-normal">, advisory</span>}
    </span>
  )
}

const STATUS_ICON = { 'not-reviewed': CircleDashed, pass: CircleCheck, fail: CircleAlert, na: CircleMinus } as const
const STATUS_TEXT: Record<ManualStatus, string> = { 'not-reviewed': 'text-ink-3', pass: 'text-emerald-800', fail: 'text-red-700', na: 'text-ink-2' }

export function ManualStatusIcon({ status, size = 14 }: { status: ManualStatus; size?: number }) {
  const Icon = STATUS_ICON[status]
  return <Icon size={size} aria-hidden className={cx('shrink-0', STATUS_TEXT[status])} />
}

/** Reviewer-set status. Dashed outline marks it as a human judgement, apart from automated results. */
export function ManualStatusBadge({ status }: { status: ManualStatus }) {
  return (
    <span className={cx('inline-flex h-[22px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-line-strong bg-surface px-2 text-[11.5px] font-medium', STATUS_TEXT[status])}>
      <ManualStatusIcon status={status} size={12} />
      {MANUAL_STATUS_LABEL[status]}
    </span>
  )
}

/** Native select with a visible label; the label element wraps the control so the association needs no ids */
export function FilterSelect<T extends string>({ label, value, onChange, options, className }: { label: string; value: T; onChange: (v: T) => void; options: Array<{ value: T; label: string }>; className?: string }) {
  return (
    <label className={cx('flex min-w-0 flex-col gap-1 text-[11.5px] font-medium text-ink-3', className)}>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className={cx(selectClass, 'w-full')}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}

/** A count that opens the matching list; zero is plain text because there is nothing to open */
export function CountLink({ count, label, onOpen, className }: { count: number; label: string; onOpen: () => void; className?: string }) {
  if (count === 0) return <span className={cx('tabular text-ink-3', className)}><span aria-hidden>0</span><span className="sr-only">{`0 ${label}`}</span></span>
  return (
    <button type="button" onClick={onOpen} aria-label={`${count} ${label}. Open the list`} className={cx('tabular rounded px-1.5 py-0.5 font-semibold text-ink underline decoration-line-strong underline-offset-[3px] hover:bg-slate-100 hover:decoration-ink', className)}>
      {count}
    </button>
  )
}

export function Notice({ icon, children, className }: { icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-start gap-2.5 rounded-card border border-line bg-surface px-4 py-3 text-[12.5px] leading-[1.5] text-ink-2', className)}>
      {icon && <span className="mt-0.5 shrink-0 text-ink-3">{icon}</span>}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
