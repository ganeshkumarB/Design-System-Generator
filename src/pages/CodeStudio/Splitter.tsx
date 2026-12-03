import { useRef } from 'react'
import { cx } from '../../utils/format'

/**
 * A vertical drag handle between two panels. Pointer drag, or focus it and use the arrow keys
 * (Shift for bigger steps), Home and End. Exposed as a separator with its current value.
 */
export function Splitter({ label, value, min, max, onChange, invert, className }: {
  label: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  /** The panel being sized is to the right of the handle */
  invert?: boolean
  className?: string
}) {
  const start = useRef<{ x: number; v: number } | null>(null)
  const clamp = (v: number) => Math.round(Math.min(max, Math.max(min, v)))
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = { x: e.clientX, v: value } }}
      onPointerMove={(e) => { if (!start.current) return; const dx = e.clientX - start.current.x; onChange(clamp(start.current.v + (invert ? -dx : dx))) }}
      onPointerUp={() => { start.current = null }}
      onPointerCancel={() => { start.current = null }}
      onDoubleClick={() => onChange(clamp((min + max) / 2))}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 64 : 16
        const dir = invert ? -1 : 1
        if (e.key === 'ArrowLeft') onChange(clamp(value - step * dir))
        else if (e.key === 'ArrowRight') onChange(clamp(value + step * dir))
        else if (e.key === 'Home') onChange(min)
        else if (e.key === 'End') onChange(max)
        else return
        e.preventDefault()
      }}
      className={cx('group relative hidden w-2 shrink-0 cursor-col-resize touch-none select-none lg:block', 'focus-visible:outline-none', className)}
    >
      <span aria-hidden className="absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-line transition-colors group-hover:bg-accent-400 group-focus-visible:w-[3px] group-focus-visible:bg-accent-500 motion-reduce:transition-none" />
    </div>
  )
}
