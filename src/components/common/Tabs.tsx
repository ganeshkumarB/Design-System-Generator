import { useEffect, useRef, type ReactNode } from 'react'
import { cx } from '../../utils/format'

export interface TabItem<T extends string> { id: T; label: ReactNode; count?: number; icon?: ReactNode }

export function Tabs<T extends string>({ value, onChange, items, ariaLabel, variant = 'underline', className }: {
  value: T
  onChange: (v: T) => void
  items: TabItem<T>[]
  ariaLabel: string
  variant?: 'underline' | 'pills'
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  // On narrow screens the list scrolls sideways; keep the selected tab in view without moving the page
  useEffect(() => {
    const list = ref.current
    const tab = list?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return
    const left = tab.offsetLeft - list.offsetLeft
    if (left < list.scrollLeft) list.scrollLeft = left - 8
    else if (left + tab.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = left + tab.offsetWidth - list.clientWidth + 8
  }, [value])
  const onKeyDown = (e: React.KeyboardEvent) => {
    const idx = items.findIndex((i) => i.id === value)
    let next = idx
    if (e.key === 'ArrowRight') next = (idx + 1) % items.length
    else if (e.key === 'ArrowLeft') next = (idx - 1 + items.length) % items.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    else return
    e.preventDefault()
    onChange(items[next].id)
    ref.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
  }
  return (
    <div ref={ref} role="tablist" aria-label={ariaLabel} onKeyDown={onKeyDown} className={cx('scrollbar-none flex max-w-full items-center overflow-x-auto overflow-y-hidden', variant === 'underline' ? 'gap-1 border-b border-line' : 'gap-1 rounded-full border border-line bg-surface p-1 shadow-xs w-max', className)}>
      {items.map((item) => {
        const selected = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            className={cx(
              'inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium transition-colors',
              variant === 'underline'
                ? cx('-mb-px border-b-2 px-2.5 py-2', selected ? 'border-accent-600 text-ink' : 'border-transparent text-ink-3 hover:border-line-strong hover:text-ink')
                : cx('h-8 rounded-full px-3.5', selected ? 'bg-accent-100 text-accent-800' : 'text-ink-3 hover:bg-slate-100 hover:text-ink'),
            )}
          >
            {item.icon}
            {item.label}
            {item.count !== undefined && <span className={cx('rounded-full px-1.5 text-[11px] tabular', selected ? 'bg-white text-accent-700' : 'bg-slate-100 text-ink-3')}>{item.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Search', className, ariaLabel = 'Search' }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; ariaLabel?: string }) {
  return (
    <div className={cx('relative', className)}>
      <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="h-8 w-full rounded-full border border-line bg-surface pl-8 pr-3 text-[13px] text-ink shadow-xs placeholder:text-ink-4 hover:border-line-strong focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-200"
      />
    </div>
  )
}
