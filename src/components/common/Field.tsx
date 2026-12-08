import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { cx } from '../../utils/format'

export interface FieldProps {
  label?: ReactNode
  hint?: ReactNode
  error?: ReactNode
  htmlFor?: string
  className?: string
  children: ReactNode
  inline?: boolean
}

/** Label + control + hint/error. Children receive `id` via htmlFor convention when provided. */
export function Field({ label, hint, error, htmlFor, className, children, inline }: FieldProps) {
  return (
    <div className={cx(inline ? 'flex items-center justify-between gap-4' : 'flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={htmlFor} className="text-[12.5px] font-medium text-ink-2">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="text-[12px] text-red-600">{error}</p>
      ) : hint ? (
        <p className="text-[12px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  )
}

export const inputClass =
  'h-9 w-full min-w-0 rounded-control border border-line bg-surface px-3 text-[13px] text-ink placeholder:text-ink-4 transition-colors hover:border-line-strong focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-200 disabled:bg-slate-50 disabled:text-ink-4 aria-[invalid=true]:border-red-500 aria-[invalid=true]:focus:ring-red-100'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  mono?: boolean
  inputSize?: 'sm' | 'md'
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, mono, inputSize = 'md', ...rest }, ref) {
  return <input ref={ref} className={cx(inputClass, inputSize === 'sm' && 'h-8 px-2.5 text-[12.5px]', mono && 'font-mono tabular', className)} {...rest} />
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx(inputClass, 'h-auto min-h-[96px] resize-y py-2.5 leading-[1.55]', className)} {...rest} />
})

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options: { value: string; label: string; disabled?: boolean }[]
  selectSize?: 'sm' | 'md'
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ className, options, selectSize = 'md', ...rest }, ref) {
  return (
    <div className={cx('relative', className)}>
      <select ref={ref} className={cx(inputClass, 'appearance-none pr-8', selectSize === 'sm' && 'h-8 px-2.5 text-[12.5px]')} {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
        ))}
      </select>
      <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
    </div>
  )
})

export interface NumberInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  value: number
  onChange: (v: number) => void
  unit?: string
  inputSize?: 'sm' | 'md'
}

export function NumberInput({ value, onChange, unit, className, inputSize = 'md', min, max, step, ...rest }: NumberInputProps) {
  return (
    <div className={cx('relative', className)}>
      <input
        type="number"
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = e.target.valueAsNumber
          if (Number.isFinite(v)) onChange(v)
        }}
        className={cx(inputClass, 'tabular', unit && 'pr-9', inputSize === 'sm' && 'h-8 px-2.5 text-[12.5px]')}
        {...rest}
      />
      {unit && <span aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-ink-4">{unit}</span>}
    </div>
  )
}

export interface SwitchProps {
  checked: boolean
  onChange: (v: boolean) => void
  label?: string
  description?: string
  id?: string
  disabled?: boolean
  className?: string
}

export function Switch({ checked, onChange, label, description, id, disabled, className }: SwitchProps) {
  const auto = useId()
  const switchId = id ?? auto
  return (
    <div className={cx('flex items-start justify-between gap-3', className)}>
      {(label || description) && (
        <span className="flex flex-col">
          {label && <label htmlFor={switchId} className="text-[13px] font-medium text-ink">{label}</label>}
          {description && <span className="text-[12px] text-ink-3">{description}</span>}
        </span>
      )}
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50', checked ? 'bg-accent-600' : 'bg-slate-300 dark:bg-slate-500')}
      >
        <span className={cx('absolute left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform', checked && 'translate-x-4')} />
      </button>
    </div>
  )
}

export interface SegmentedOption<T extends string> { value: T; label: ReactNode; title?: string }

export function SegmentedControl<T extends string>({ value, onChange, options, ariaLabel, size = 'md', className }: {
  value: T
  onChange: (v: T) => void
  options: SegmentedOption<T>[]
  ariaLabel: string
  size?: 'sm' | 'md'
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cx('scrollbar-none inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[9px] bg-slate-100 p-0.5', className)}>
      {options.map((o) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cx(
              'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] font-medium transition-colors',
              size === 'sm' ? 'h-6 px-2.5 text-[12px]' : 'h-7 px-3 text-[12.5px]',
              selected ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)] ring-1 ring-black/5' : 'text-ink-3 hover:text-ink',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
