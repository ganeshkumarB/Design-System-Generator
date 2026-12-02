import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { IconButton } from './Button'
import { cx } from '../../utils/format'

export interface DialogProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  width?: 'sm' | 'md' | 'lg' | 'xl'
  /** Dialogs that destroy data use the danger tone on the title */
  tone?: 'default' | 'danger'
}

const widths = { sm: 'w-[420px]', md: 'w-[560px]', lg: 'w-[760px]', xl: 'w-[960px]' }

/** Native <dialog> wrapper: focus trapping, Escape and backdrop dismissal come from the platform. */
export function Dialog({ open, onClose, title, description, children, footer, width = 'md', tone = 'default' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onCancel = (e: Event) => { e.preventDefault(); onClose() }
    el.addEventListener('cancel', onCancel)
    return () => el.removeEventListener('cancel', onCancel)
  }, [onClose])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClick={(e) => { if (e.target === ref.current) onClose() }}
      className={cx(
        'm-auto max-h-[calc(100vh-4rem)] max-w-[calc(100vw-2rem)] overflow-visible rounded-[20px] border border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-navy-950/40 backdrop:backdrop-blur-[2px]',
        'open:motion-safe:animate-[scale-in_160ms_ease-out] backdrop:motion-safe:animate-[fade-in_160ms_ease-out]',
        widths[width],
      )}
    >
      {open && (
        <div className="flex max-h-[calc(100vh-4rem)] flex-col">
          <header className="flex items-start justify-between gap-4 px-6 pb-3 pt-5">
            <div className="min-w-0">
              <h2 id={titleId} className={cx('text-[16px] font-semibold leading-6', tone === 'danger' ? 'text-red-700' : 'text-ink')}>{title}</h2>
              {description && <p id={descId} className="mt-1 text-[13px] leading-[1.5] text-ink-2">{description}</p>}
            </div>
            <IconButton label="Close dialog" onClick={onClose} className="-mr-2 -mt-1"><X size={16} /></IconButton>
          </header>
          {children && <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-6 py-2">{children}</div>}
          {footer && <footer className="flex items-center justify-end gap-2 border-t border-line px-6 py-3.5">{footer}</footer>}
        </div>
      )}
    </dialog>
  )
}
