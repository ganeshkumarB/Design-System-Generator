import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from '../../utils/format'

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  padded?: boolean
  as?: 'div' | 'section'
}

export function Card({ title, description, actions, padded = true, className, children, as: Tag = 'section', ...rest }: CardProps) {
  return (
    <Tag className={cx('rounded-card border border-line bg-surface shadow-card', className)} {...rest}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3.5">
          {/* The basis lets actions drop below the title on narrow cards instead of pushing past the edge */}
          <div className="min-w-0 flex-1 basis-[180px]">
            {title && <h2 className="text-[14px] font-semibold leading-5 text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-[12.5px] leading-[1.45] text-ink-3">{description}</p>}
          </div>
          {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx(padded && 'p-5')}>{children}</div>
    </Tag>
  )
}

export function PageHeader({ eyebrow, title, description, actions, className }: {
  eyebrow?: ReactNode
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3', className)}>
      <div className="min-w-0 max-w-[640px]">
        {eyebrow && <p className="mb-2 inline-flex h-6 items-center rounded-full bg-accent-50 px-2.5 text-[11.5px] font-medium text-accent-700 ring-1 ring-accent-100">{eyebrow}</p>}
        <h1 className="text-[28px] font-semibold leading-[34px] tracking-[-0.025em] text-ink">{title}</h1>
        {description && <p className="mt-1.5 text-[13.5px] leading-[1.5] text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function SectionTitle({ children, actions, className }: { children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-3 flex items-center justify-between gap-4', className)}>
      <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">{children}</h3>
      {actions}
    </div>
  )
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'; className?: string }) {
  const tones = {
    neutral: 'bg-slate-100 text-ink-2 border-slate-200',
    accent: 'bg-accent-50 text-accent-700 border-accent-200',
    success: 'bg-lime-100 text-lime-800 border-lime-200',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    danger: 'bg-red-50 text-red-700 border-red-200',
    info: 'bg-sky-50 text-sky-700 border-sky-200',
  }
  return <span className={cx('inline-flex h-[22px] items-center whitespace-nowrap rounded-full border px-2.5 text-[11.5px] font-medium', tones[tone], className)}>{children}</span>
}

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center justify-center rounded-card border border-dashed border-line-strong px-6 py-10 text-center', className)}>
      {icon && <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-ink-3">{icon}</div>}
      <p className="text-[14px] font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-[360px] text-[12.5px] leading-[1.5] text-ink-3">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function KeyValue({ label, value, mono }: { label: ReactNode; value: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[12.5px]">
      <dt className="text-ink-3">{label}</dt>
      <dd className={cx('text-right text-ink', mono && 'font-mono text-[12px]')}>{value}</dd>
    </div>
  )
}
