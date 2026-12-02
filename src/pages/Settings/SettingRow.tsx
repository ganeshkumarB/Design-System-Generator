import type { ReactNode } from 'react'
import { cx } from '../../utils/format'
import { descriptionId } from './ids'

/**
 * One setting: label and description on the left, the control on the right.
 * The row stacks when its container is narrow (container query on the section
 * column, so it does not depend on whether the sidebar is open).
 *
 * `labelFor` points the label at a single control (input, select, switch). Rows
 * whose control names itself (a segmented group, a button) leave it out.
 */
export function SettingRow({ id, label, labelFor, description, note, children, className }: {
  id: string
  label: string
  labelFor?: string
  description?: ReactNode
  /** A second line under the description: a live example or the current state */
  note?: ReactNode
  children: ReactNode
  className?: string
}) {
  const labelClass = 'text-[13px] font-medium leading-5 text-ink'
  return (
    <div className={cx('flex flex-col gap-2.5 border-b border-line px-5 py-3.5 last:border-b-0 @xl:flex-row @xl:items-center @xl:justify-between @xl:gap-8', className)}>
      <div className="min-w-0 @xl:max-w-[460px] @xl:flex-1">
        {labelFor ? <label htmlFor={labelFor} className={labelClass}>{label}</label> : <p id={`${id}-label`} className={labelClass}>{label}</p>}
        {description && <p id={descriptionId(id)} className="mt-0.5 text-[12.5px] leading-[1.45] text-ink-3">{description}</p>}
        {note && <div className="mt-1 text-[12px] leading-[1.45] text-ink-2">{note}</div>}
      </div>
      <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-2 @xl:justify-end">{children}</div>
    </div>
  )
}

/** Inline code sample used in examples under a setting */
export function Sample({ children }: { children: ReactNode }) {
  return <code className="rounded bg-slate-100 px-1 py-px font-mono text-[11.5px] text-ink">{children}</code>
}
