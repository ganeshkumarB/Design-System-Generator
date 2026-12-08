import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { cx } from '../../utils/format'

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'subtle'
export type ButtonSize = 'xs' | 'sm' | 'md'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  iconRight?: ReactNode
  loading?: boolean
}

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-on-ink hover:bg-ink-hover active:bg-ink-active disabled:bg-slate-300 dark:disabled:bg-slate-200 dark:disabled:text-ink-4',
  /** The one call to action of a step, in the brand accent */
  accent: 'bg-accent-600 text-white shadow-xs hover:bg-accent-700 active:bg-accent-800 disabled:bg-slate-300 dark:hover:bg-[#5050c8] dark:active:bg-[#4545b5] dark:disabled:bg-slate-200 dark:disabled:text-ink-4',
  secondary: 'bg-surface text-ink border border-line-strong shadow-xs hover:bg-surface-2 active:bg-slate-100 disabled:text-ink-4 disabled:bg-slate-50',
  subtle: 'bg-accent-50 text-accent-700 hover:bg-accent-100 active:bg-accent-200 disabled:text-ink-4 disabled:bg-slate-50',
  ghost: 'text-ink-2 hover:bg-slate-100 hover:text-ink active:bg-slate-200 disabled:text-ink-4 disabled:hover:bg-transparent',
  danger: 'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 shadow-xs disabled:bg-red-300 dark:bg-[#b91c1c] dark:hover:bg-[#a51d1d] dark:active:bg-[#911a1a] dark:disabled:bg-red-200 dark:disabled:text-ink-4',
}
const sizes: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-[12px] gap-1.5 rounded-[7px]',
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-control',
  md: 'h-9 px-3.5 text-[13px] gap-2 rounded-control',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, iconRight, loading, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx('inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-medium transition-colors duration-150', variants[variant], sizes[size], className)}
      {...rest}
    >
      {loading ? <Loader2 size={size === 'xs' ? 13 : 15} className="animate-spin" aria-hidden /> : icon}
      {children}
      {iconRight}
    </button>
  )
})

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  variant?: 'ghost' | 'secondary' | 'primary'
  size?: 'xs' | 'sm' | 'md'
}

const iconSizes = { xs: 'h-6 w-6 rounded-[6px]', sm: 'h-7 w-7 rounded-[7px]', md: 'h-8 w-8 rounded-control' }

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = 'ghost', size = 'sm', className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex shrink-0 items-center justify-center transition-colors duration-150 disabled:opacity-50',
        variant === 'ghost' && 'text-ink-3 hover:bg-slate-100 hover:text-ink',
        variant === 'secondary' && 'border border-line bg-surface text-ink-2 hover:bg-slate-50 hover:text-ink',
        variant === 'primary' && 'bg-ink text-on-ink hover:bg-ink-hover',
        iconSizes[size],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
})
