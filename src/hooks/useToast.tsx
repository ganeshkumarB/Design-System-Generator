import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import { cx } from '../utils/format'

export interface ToastOptions {
  title: string
  description?: string
  variant?: 'success' | 'info' | 'error'
  duration?: number
}
interface ToastItem extends ToastOptions { id: number }

const ToastContext = createContext<{ toast: (o: ToastOptions) => void } | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const counter = useRef(0)
  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), [])
  const toast = useCallback((o: ToastOptions) => {
    const id = ++counter.current
    setItems((list) => [...list.slice(-3), { ...o, id }])
    window.setTimeout(() => dismiss(id), o.duration ?? 3200)
  }, [dismiss])
  const value = useMemo(() => ({ toast }), [toast])
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2">
        {items.map((t) => {
          const Icon = t.variant === 'error' ? TriangleAlert : t.variant === 'info' ? Info : CheckCircle2
          return (
            <div key={t.id} role="status" className={cx('pointer-events-auto flex items-start gap-3 rounded-[10px] border bg-navy-900 px-3.5 py-3 text-white shadow-pop', 'motion-safe:animate-[toast-in_180ms_ease-out]')}>
              <Icon size={18} className={cx('mt-px shrink-0', t.variant === 'error' ? 'text-red-300' : t.variant === 'info' ? 'text-accent-300' : 'text-emerald-300')} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium leading-5">{t.title}</p>
                {t.description && <p className="mt-0.5 text-[12px] leading-4 text-slate-300">{t.description}</p>}
              </div>
              <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="-m-1 rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white">
                <X size={14} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
