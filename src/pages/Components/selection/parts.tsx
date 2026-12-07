import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { CatalogEntry } from '../../../studio/catalog'
import { describe } from '../../../studio/catalog'
import { CatalogPreview } from '../../../studio/CatalogPreview'
import { cx } from '../../../utils/format'


/** A real checkbox that can also show "some selected" */
export function TriCheckbox({ checked, mixed, onChange, label, className, children }: {
  checked: boolean
  mixed?: boolean
  onChange: (next: boolean) => void
  /** Accessible name when the visible text is not enough */
  label?: string
  className?: string
  children?: ReactNode
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!mixed && !checked }, [mixed, checked])
  return (
    <label className={cx('inline-flex cursor-pointer select-none items-center gap-2 text-[13px] text-ink-2', className)}>
      <input
        ref={ref}
        type="checkbox"
        checked={checked}
        aria-checked={mixed && !checked ? 'mixed' : checked}
        aria-label={label}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 cursor-pointer rounded accent-accent-600"
      />
      {children}
    </label>
  )
}

/** One component the user can include. The whole card is the checkbox's label. */
export function CatalogCard({ entry, selected, onToggle, dsStyle }: { entry: CatalogEntry; selected: boolean; onToggle: () => void; dsStyle: CSSProperties }) {
  return (
    <label
      title={describe(entry)}
      className={cx(
        'group relative flex cursor-pointer items-center gap-3 rounded-[12px] border bg-surface p-2 transition-[border-color,box-shadow,background-color] duration-150 sm:flex-col sm:items-stretch sm:gap-0',
        'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-500 has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-canvas',
        selected ? 'border-accent-500 bg-accent-50/70 shadow-[0_0_0_1px_var(--color-accent-500)]' : 'border-line hover:border-line-strong hover:shadow-card',
      )}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={onToggle}
        className="order-first h-4 w-4 shrink-0 cursor-pointer rounded accent-accent-600 sm:absolute sm:left-3 sm:top-3 sm:z-10"
      />
      <div style={dsStyle} className={cx('flex h-[60px] w-[112px] shrink-0 items-center justify-center overflow-hidden rounded-[8px] sm:h-[84px] sm:w-auto', selected ? 'bg-surface/80' : 'bg-surface-2')}>
        <CatalogPreview id={entry.id} />
      </div>
      <span className={cx('min-w-0 truncate text-[13px] sm:px-1 sm:pb-1 sm:pt-2.5 sm:text-center', selected ? 'font-semibold text-accent-800' : 'font-medium text-ink')}>{entry.name}</span>
    </label>
  )
}
