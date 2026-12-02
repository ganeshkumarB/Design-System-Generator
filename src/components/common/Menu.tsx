import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { cx } from '../../utils/format'

export interface MenuItem {
  id: string
  label: ReactNode
  icon?: ReactNode
  onSelect?: () => void
  danger?: boolean
  disabled?: boolean
  shortcut?: string
  separatorBefore?: boolean
}

export function Menu({ trigger, items, align = 'end', width = 220, label }: {
  trigger: (props: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': 'menu'; 'aria-controls': string; ref: React.RefObject<HTMLButtonElement | null> }) => ReactNode
  items: MenuItem[]
  align?: 'start' | 'end'
  width?: number
  label: string
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (!listRef.current?.contains(e.target as Node) && !triggerRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus() }
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    const first = listRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')
    first?.focus()
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [open])

  const onKeyDown = (e: React.KeyboardEvent) => {
    const nodes = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? [])
    const i = nodes.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); nodes[(i + 1) % nodes.length]?.focus() }
    if (e.key === 'ArrowUp') { e.preventDefault(); nodes[(i - 1 + nodes.length) % nodes.length]?.focus() }
    if (e.key === 'Home') { e.preventDefault(); nodes[0]?.focus() }
    if (e.key === 'End') { e.preventDefault(); nodes[nodes.length - 1]?.focus() }
    if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div className="relative inline-flex">
      {trigger({ onClick: () => setOpen((v) => !v), 'aria-expanded': open, 'aria-haspopup': 'menu', 'aria-controls': id, ref: triggerRef })}
      {open && (
        <div
          ref={listRef}
          id={id}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
          style={{ width }}
          className={cx('absolute top-full z-50 mt-1.5 rounded-[14px] border border-line bg-surface p-1.5 shadow-pop motion-safe:animate-[scale-in_120ms_ease-out]', align === 'end' ? 'right-0' : 'left-0')}
        >
          {items.map((item) => (
            <div key={item.id}>
              {item.separatorBefore && <div role="separator" className="my-1 h-px bg-line" />}
              <button
                type="button"
                role="menuitem"
                aria-disabled={item.disabled || undefined}
                disabled={item.disabled}
                onClick={() => { if (item.disabled) return; setOpen(false); item.onSelect?.() }}
                className={cx(
                  'flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-[13px] outline-none transition-colors',
                  item.danger ? 'text-red-600 hover:bg-red-50 focus-visible:bg-red-50' : 'text-ink hover:bg-slate-100 focus-visible:bg-slate-100',
                  item.disabled && 'opacity-50',
                )}
              >
                {item.icon && <span className="text-ink-3 [&>svg]:h-4 [&>svg]:w-4">{item.icon}</span>}
                <span className="flex-1 truncate">{item.label}</span>
                {item.shortcut && <kbd className="font-mono text-[11px] text-ink-4">{item.shortcut}</kbd>}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
