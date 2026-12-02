/**
 * Reusable React + TypeScript component sources. They style themselves with the
 * `.ds-*` classes from the exported component stylesheet, which in turn reads
 * only design-token variables, so the components follow every theme and token
 * edit without changes to this code.
 */
import type { DesignSystem } from '../types/designSystem'

export interface SourceFile {
  id: string
  filename: string
  title: string
  description: string
  language: 'tsx' | 'typescript' | 'markdown' | 'css'
  /** Which studio component ids this file covers, for cross-links */
  covers: string[]
  build: (ds: DesignSystem) => string
}

const banner = (ds: DesignSystem, file: string) => `// ${file} · ${ds.name} design system · generated ${new Date(ds.updatedAt).toISOString().slice(0, 10)}\n// Styles: components.css (reads tokens.css). Pass your own icons as ReactNode.\n`

const CX = `export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
`

const BUTTON = `import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cx } from './cx'

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'destructive' | 'ghost'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Leading icon */
  icon?: ReactNode
  /** Trailing icon */
  iconRight?: ReactNode
  /** Shows a spinner, disables the control and keeps its width */
  loading?: boolean
}

/**
 * Token-driven button. Hover, active, focus-visible and disabled styles come from
 * components.css; the loading state is announced with aria-busy.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon, iconRight, loading = false, disabled, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx('ds-btn', \`ds-btn--\${variant}\`, size !== 'md' && \`ds-btn--\${size}\`, loading && 'is-loading', className)}
      {...rest}
    >
      {icon}
      {children}
      {iconRight}
    </button>
  )
})

export interface IconButtonProps extends Omit<ButtonProps, 'icon' | 'iconRight' | 'children'> {
  /** Required: the accessible name, since there is no visible label */
  label: string
  children: ReactNode
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = 'secondary', size = 'md', className, children, ...rest },
  ref,
) {
  return (
    <Button ref={ref} variant={variant} size={size} aria-label={label} title={label} className={cx('ds-btn--icon', className)} {...rest}>
      {children}
    </Button>
  )
})
`

const INPUT = `import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cx } from './cx'

export type ControlSize = 'sm' | 'md' | 'lg'

export interface FieldProps {
  label: ReactNode
  hint?: ReactNode
  /** Rendered with role="alert" and linked through aria-describedby */
  error?: ReactNode
  required?: boolean
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true; 'aria-required'?: true }) => ReactNode
}

/** Label above the control, hint or error below. The render prop wires ids so screen readers announce everything. */
export function Field({ label, hint, error, required, children }: FieldProps) {
  const id = useId()
  const descId = error || hint ? \`\${id}-desc\` : undefined
  return (
    <div className="ds-field">
      <label className="ds-label" htmlFor={id}>{label}{required && <span aria-hidden> *</span>}</label>
      {children({ id, 'aria-describedby': descId, 'aria-invalid': error ? true : undefined, 'aria-required': required || undefined })}
      {error ? <p id={descId} className="ds-field__error" role="alert">{error}</p> : hint ? <p id={descId} className="ds-field__hint">{hint}</p> : null}
    </div>
  )
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  size?: ControlSize
  /** Leading icon inside the field (search, calendar …) */
  icon?: ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ size = 'md', icon, className, type = 'text', ...rest }, ref) {
  const control = <input ref={ref} type={type} className={cx('ds-input', size !== 'md' && \`ds-input--\${size}\`, type === 'date' && 'ds-input--date', className)} {...rest} />
  return icon ? <div className="ds-input-wrap">{icon}{control}</div> : control
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, rows = 3, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cx('ds-input', className)} {...rest} />
})

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  size?: ControlSize
  options: Array<{ value: string; label: string; disabled?: boolean }>
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ size = 'md', options, className, ...rest }, ref) {
  return (
    <div className="ds-select-wrap">
      <select ref={ref} className={cx('ds-input ds-select', size !== 'md' && \`ds-input--\${size}\`, className)} {...rest}>
        {options.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
      </select>
    </div>
  )
})

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode
  indeterminate?: boolean
}

/** Checkbox with the whole label as hit target; indeterminate is exposed as aria-checked="mixed" */
export function Checkbox({ label, indeterminate, className, disabled, ...rest }: CheckboxProps) {
  const id = useId()
  return (
    <label className={cx('ds-check', indeterminate && 'is-indeterminate', disabled && 'is-disabled', className)} htmlFor={id}>
      <input id={id} type="checkbox" disabled={disabled} aria-checked={indeterminate ? 'mixed' : undefined} {...rest} />
      <span className="ds-check__box" aria-hidden>
        {!indeterminate && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}
      </span>
      {label}
    </label>
  )
}

export interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> { label: ReactNode }

export function Radio({ label, className, disabled, ...rest }: RadioProps) {
  const id = useId()
  return (
    <label className={cx('ds-check ds-check--radio', disabled && 'is-disabled', className)} htmlFor={id}>
      <input id={id} type="radio" disabled={disabled} {...rest} />
      <span className="ds-check__box" aria-hidden />
      {label}
    </label>
  )
}

export interface ToggleProps {
  checked: boolean
  onChange: (next: boolean) => void
  label: ReactNode
  size?: 'sm' | 'md'
  disabled?: boolean
}

/** Immediate on/off switch (role="switch"); use for settings that apply as soon as they change */
export function Toggle({ checked, onChange, label, size = 'md', disabled }: ToggleProps) {
  const id = useId()
  return (
    <div className="ds-row">
      <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} className={cx('ds-toggle', size === 'sm' && 'ds-toggle--sm')} onClick={() => onChange(!checked)} />
      <label htmlFor={id} className="ds-body-sm">{label}</label>
    </div>
  )
}
`

const CARD = `import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'

export type CardVariant = 'default' | 'flat' | 'raised' | 'interactive'

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  variant?: CardVariant
  title?: ReactNode
  description?: ReactNode
  /** Right-aligned header actions */
  actions?: ReactNode
  footer?: ReactNode
  /** Interactive cards are focusable and respond to Enter/Space */
  onActivate?: () => void
}

/** Bounded surface for related content. Padding, radius and shadow come from card.* component tokens. */
export function Card({ variant = 'default', title, description, actions, footer, onActivate, className, children, ...rest }: CardProps) {
  const interactive = variant === 'interactive'
  return (
    <article
      className={cx('ds-card', variant !== 'default' && \`ds-card--\${variant}\`, className)}
      tabIndex={interactive ? 0 : undefined}
      role={interactive ? 'button' : undefined}
      onClick={interactive ? onActivate : undefined}
      onKeyDown={interactive ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onActivate?.() } } : undefined}
      {...rest}
    >
      {(title || actions) && (
        <header className="ds-card__header">
          <div>
            {title && <h3 className="ds-h4">{title}</h3>}
            {description && <p className="ds-caption">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className="ds-card__body">{children}</div>
      {footer && <footer className="ds-card__footer">{footer}</footer>}
    </article>
  )
}
`

const BADGE = `import type { HTMLAttributes } from 'react'
import { cx } from './cx'

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'error' | 'info'
export type BadgeStyle = 'subtle' | 'outline' | 'solid'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
  styleVariant?: BadgeStyle
  /** Leading status dot; the text still carries the meaning */
  dot?: boolean
  square?: boolean
}

/** Compact status or count label. Pair tone with text, never colour alone. */
export function Badge({ tone = 'neutral', styleVariant = 'subtle', dot, square, className, children, ...rest }: BadgeProps) {
  return (
    <span className={cx('ds-badge', \`ds-badge--\${tone}\`, styleVariant === 'outline' && 'ds-badge--outline', styleVariant === 'solid' && 'ds-badge--solid', square && 'ds-badge--square', className)} {...rest}>
      {dot && <span className="ds-badge__dot" aria-hidden />}
      {children}
    </span>
  )
}
`

const ALERT = `import type { ReactNode } from 'react'
import { cx } from './cx'

export type Tone = 'info' | 'success' | 'warning' | 'error' | 'neutral'

export interface AlertProps {
  tone?: Tone
  title: ReactNode
  children?: ReactNode
  /** Icon for the tone; supply from your icon set */
  icon?: ReactNode
  onDismiss?: () => void
  /** Single-line layout */
  inline?: boolean
  dismissLabel?: string
}

/** Persistent in-page message. Errors and warnings use role="alert" so they are announced immediately. */
export function Alert({ tone = 'info', title, children, icon, onDismiss, inline, dismissLabel = 'Dismiss' }: AlertProps) {
  return (
    <div role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'} className={cx('ds-alert', \`ds-alert--\${tone}\`, inline && 'ds-alert--inline')}>
      {icon}
      <div>
        <p className="ds-alert__title">{title}</p>
        {!inline && children && <p className="ds-alert__body">{children}</p>}
      </div>
      {onDismiss && <button type="button" className="ds-alert__close" aria-label={dismissLabel} onClick={onDismiss}>×</button>}
    </div>
  )
}

export interface ToastProps {
  tone?: Exclude<Tone, 'neutral'>
  variant?: 'dark' | 'light'
  title: ReactNode
  children?: ReactNode
  icon?: ReactNode
  action?: { label: string; onClick: () => void }
}

/** Transient confirmation. Render inside a live region container (role="status") that you own. */
export function Toast({ tone = 'success', variant = 'dark', title, children, icon, action }: ToastProps) {
  return (
    <div className={cx('ds-toast', \`ds-toast--\${tone}\`, variant === 'light' && 'ds-toast--light')}>
      {icon}
      <div>
        <p className="ds-toast__title">{title}</p>
        {children && <p className="ds-toast__body">{children}</p>}
      </div>
      {action && <button type="button" className="ds-toast__action" onClick={action.onClick}>{action.label}</button>}
    </div>
  )
}
`

const NAVIGATION = `import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from './cx'

/* ------------------------------------------------------------ Tabs */

export interface TabItem { id: string; label: ReactNode; disabled?: boolean }

export interface TabsProps {
  items: TabItem[]
  value: string
  onChange: (id: string) => void
  variant?: 'underline' | 'pills'
  'aria-label': string
}

/** Roving-tabindex tablist: arrow keys, Home and End move between tabs. */
export function Tabs({ items, value, onChange, variant = 'underline', ...rest }: TabsProps) {
  const ref = useRef<HTMLDivElement>(null)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const enabled = items.filter((i) => !i.disabled)
    const idx = enabled.findIndex((i) => i.id === value)
    let next = idx
    if (e.key === 'ArrowRight') next = (idx + 1) % enabled.length
    else if (e.key === 'ArrowLeft') next = (idx - 1 + enabled.length) % enabled.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = enabled.length - 1
    else return
    e.preventDefault()
    onChange(enabled[next].id)
    ref.current?.querySelector<HTMLElement>(\`[data-tab="\${enabled[next].id}"]\`)?.focus()
  }
  return (
    <div ref={ref} role="tablist" aria-label={rest['aria-label']} className={cx('ds-tabs', variant === 'pills' && 'ds-tabs--pills')} onKeyDown={onKeyDown}>
      {items.map((item) => (
        <button key={item.id} type="button" role="tab" data-tab={item.id} aria-selected={item.id === value} tabIndex={item.id === value ? 0 : -1} disabled={item.disabled} className="ds-tab" onClick={() => onChange(item.id)}>
          {item.label}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------ Breadcrumb */

export interface Crumb { label: ReactNode; href?: string; onClick?: () => void }

export function Breadcrumb({ items, separator = '/' }: { items: Crumb[]; separator?: ReactNode }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="ds-breadcrumb">
        {items.map((c, i) => {
          const last = i === items.length - 1
          return (
            <li key={i} className="ds-row" style={{ gap: 6 }}>
              {last ? <span aria-current="page">{c.label}</span> : <a href={c.href ?? '#'} onClick={c.onClick}>{c.label}</a>}
              {!last && <span className="ds-breadcrumb__sep" aria-hidden>{separator}</span>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/* ------------------------------------------------------------ Pagination */

function pageList(total: number, current: number): Array<number | 'gap'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const out: Array<number | 'gap'> = [1]
  const lo = Math.max(2, current - 1), hi = Math.min(total - 1, current + 1)
  if (lo > 2) out.push('gap')
  for (let p = lo; p <= hi; p++) out.push(p)
  if (hi < total - 1) out.push('gap')
  out.push(total)
  return out
}

export interface PaginationProps { total: number; page: number; onChange: (page: number) => void; previousLabel?: ReactNode; nextLabel?: ReactNode }

export function Pagination({ total, page, onChange, previousLabel = '‹', nextLabel = '›' }: PaginationProps) {
  const current = Math.min(Math.max(1, page), total)
  return (
    <nav aria-label="Pagination">
      <ul className="ds-pagination">
        <li><button type="button" className="ds-page" aria-label="Previous page" disabled={current === 1} onClick={() => onChange(current - 1)}>{previousLabel}</button></li>
        {pageList(total, current).map((p, i) => p === 'gap'
          ? <li key={\`gap-\${i}\`} className="ds-page" aria-hidden>…</li>
          : <li key={p}><button type="button" className="ds-page" aria-current={p === current ? 'page' : undefined} aria-label={\`Page \${p}\`} onClick={() => onChange(p)}>{p}</button></li>)}
        <li><button type="button" className="ds-page" aria-label="Next page" disabled={current === total} onClick={() => onChange(current + 1)}>{nextLabel}</button></li>
      </ul>
    </nav>
  )
}

/* ------------------------------------------------------------ Sidebar navigation */

export interface NavItem { id: string; label: ReactNode; icon?: ReactNode; badge?: ReactNode; href?: string; disabled?: boolean }

export function SidebarNav({ items, current, onSelect, groupLabel, 'aria-label': ariaLabel = 'Primary' }: { items: NavItem[]; current: string; onSelect: (id: string) => void; groupLabel?: ReactNode; 'aria-label'?: string }) {
  return (
    <nav className="ds-sidenav" aria-label={ariaLabel}>
      {groupLabel && <p className="ds-sidenav__group">{groupLabel}</p>}
      {items.map((item) => (
        <a key={item.id} href={item.href ?? '#'} className="ds-sidenav__item" aria-current={item.id === current ? 'page' : undefined} aria-disabled={item.disabled || undefined} onClick={(e) => { e.preventDefault(); if (!item.disabled) onSelect(item.id) }}>
          {item.icon}
          {item.label}
          {item.badge && <span className="ds-badge ds-badge--neutral ds-sidenav__badge">{item.badge}</span>}
        </a>
      ))}
    </nav>
  )
}

/* ------------------------------------------------------------ Menu */

export interface MenuItem { id: string; label: ReactNode; icon?: ReactNode; shortcut?: string; danger?: boolean; disabled?: boolean; separatorBefore?: boolean; onSelect?: () => void }

export interface MenuProps {
  items: MenuItem[]
  open: boolean
  onClose: () => void
  label: string
  /** The trigger receives the aria wiring; render your own button */
  trigger: (props: { 'aria-haspopup': 'menu'; 'aria-expanded': boolean; 'aria-controls': string }) => ReactNode
}

/** Static-positioned menu: arrow keys move focus, Escape closes, Enter/Space select. Position it with your own popover layer. */
export function Menu({ items, open, onClose, label, trigger }: MenuProps) {
  const id = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const nodes = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])
    const idx = nodes.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); nodes[(idx + 1) % nodes.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); nodes[(idx - 1 + nodes.length) % nodes.length]?.focus() }
    else if (e.key === 'Home') { e.preventDefault(); nodes[0]?.focus() }
    else if (e.key === 'End') { e.preventDefault(); nodes[nodes.length - 1]?.focus() }
    else if (e.key === 'Escape') { e.preventDefault(); onClose() }
  }
  return (
    <div className="ds-stack" style={{ alignItems: 'flex-start' }}>
      {trigger({ 'aria-haspopup': 'menu', 'aria-expanded': open, 'aria-controls': id })}
      {open && (
        <div id={id} ref={listRef} role="menu" aria-label={label} className="ds-menu" onKeyDown={onKeyDown}>
          {items.map((item, i) => (
            <div key={item.id}>
              {item.separatorBefore && <div className="ds-menu__separator" role="separator" />}
              <button type="button" role="menuitem" className={cx('ds-menu__item', item.danger && 'ds-menu__item--danger')} disabled={item.disabled} tabIndex={i === 0 ? 0 : -1} onClick={() => { item.onSelect?.(); onClose() }}>
                {item.icon}
                {item.label}
                {item.shortcut && <kbd className="ds-menu__shortcut">{item.shortcut}</kbd>}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
`

const DIALOG = `import { useEffect, useId, useRef, type ReactNode } from 'react'
import { cx } from './cx'

export interface DialogProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** Footer actions; put the primary action last */
  footer?: ReactNode
  /** Wider layout for forms */
  size?: 'default' | 'modal'
}

/**
 * Native <dialog>: the platform provides focus trapping, Escape and the backdrop.
 * The backdrop colour comes from the opacity.backdrop token via components.css.
 */
export function Dialog({ open, onClose, title, description, children, footer, size = 'default' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId(), descId = useId()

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
    const onClick = (e: MouseEvent) => { if (e.target === el) onClose() }
    el.addEventListener('cancel', onCancel)
    el.addEventListener('click', onClick)
    return () => { el.removeEventListener('cancel', onCancel); el.removeEventListener('click', onClick) }
  }, [onClose])

  return (
    <dialog ref={ref} aria-labelledby={titleId} aria-describedby={description ? descId : undefined} className={cx('ds-dialog', size === 'modal' && 'ds-dialog--modal')} style={{ padding: 0, border: 0, background: 'transparent' }}>
      <div className="ds-dialog__header"><h2 id={titleId} className="ds-h4">{title}</h2></div>
      <div className="ds-dialog__body">
        {description && <p id={descId} style={{ margin: 0 }}>{description}</p>}
        {children}
      </div>
      {footer && <div className="ds-dialog__footer">{footer}</div>}
    </dialog>
  )
}
`

const INDEX = `export { Button, IconButton } from './Button'
export type { ButtonProps, ButtonSize, ButtonVariant, IconButtonProps } from './Button'
export { Field, Input, Textarea, Select, Checkbox, Radio, Toggle } from './Input'
export type { FieldProps, InputProps, SelectProps, CheckboxProps, RadioProps, ToggleProps, ControlSize } from './Input'
export { Card } from './Card'
export type { CardProps, CardVariant } from './Card'
export { Badge } from './Badge'
export type { BadgeProps, BadgeTone, BadgeStyle } from './Badge'
export { Alert, Toast } from './Alert'
export type { AlertProps, ToastProps, Tone } from './Alert'
export { Tabs, Breadcrumb, Pagination, SidebarNav, Menu } from './Navigation'
export type { TabItem, TabsProps, Crumb, PaginationProps, NavItem, MenuItem, MenuProps } from './Navigation'
export { Dialog } from './Dialog'
export type { DialogProps } from './Dialog'
export { cx } from './cx'
`

const readme = (ds: DesignSystem) => `# ${ds.name} components

React 19 + TypeScript components that read only design tokens.

## Install

1. Copy this folder into your app (for example \`src/ds/\`).
2. Load the stylesheets once, tokens first:

\`\`\`ts
import './ds/tokens.css'
import './ds/components.css'
\`\`\`

3. Wrap your app in the root class and pick a theme:

\`\`\`tsx
<div className="ds-root" data-theme="${ds.activeThemeId}">
  <App />
</div>
\`\`\`

Switch themes by changing \`data-theme\` (${ds.themes.map((t) => `\`${t.id}\``).join(', ')}). Components never need to change.

## Components

| File | Exports | Notes |
|---|---|---|
| Button.tsx | Button, IconButton | variants ${'`primary` `secondary` `tertiary` `destructive` `ghost`'}; sizes sm/md/lg; loading sets aria-busy |
| Input.tsx | Field, Input, Textarea, Select, Checkbox, Radio, Toggle | Field wires label, hint and error (role="alert") through aria-describedby |
| Card.tsx | Card | default, flat, raised, interactive (focusable, Enter/Space) |
| Badge.tsx | Badge | six tones, subtle/outline/solid |
| Alert.tsx | Alert, Toast | error and warning alerts use role="alert" |
| Navigation.tsx | Tabs, Breadcrumb, Pagination, SidebarNav, Menu | roving tabindex and arrow-key navigation |
| Dialog.tsx | Dialog | native \`<dialog>\`; Escape, backdrop and focus trapping from the platform |

## Tokens the components read

Semantic colours (\`--color-text-primary\`, \`--color-interactive-primary\` …), component aliases (\`--button-radius\`, \`--card-padding\`, \`--input-height-md\` …), sizing (\`--sizing-control-md\`), radius, shadows and the type scale. Edit them in the Token Explorer and re-export; this code does not change.

## Accessibility

Focus rings use \`--color-focus-ring\` with the width from \`--focus-ring-width\`. Disabled controls use the \`disabled.*\` tokens. Status colour is always paired with text or an icon you supply. Contrast is only as good as your tokens: run the Accessibility audit after editing colours.
`

export const COMPONENT_SOURCE_FILES: SourceFile[] = [
  { id: 'readme', filename: 'README.md', title: 'Read me', description: 'Install steps, theme switching and what each file exports.', language: 'markdown', covers: [], build: readme },
  { id: 'button', filename: 'Button.tsx', title: 'Button', description: 'Button and IconButton with five variants, three sizes, loading and disabled states.', language: 'tsx', covers: ['primary-button', 'secondary-button', 'tertiary-button', 'destructive-button', 'ghost-button', 'icon-button'], build: (ds) => banner(ds, 'Button.tsx') + BUTTON },
  { id: 'input', filename: 'Input.tsx', title: 'Inputs', description: 'Field, Input, Textarea, Select, Checkbox, Radio and Toggle with accessible wiring.', language: 'tsx', covers: ['text-input', 'search-input', 'textarea', 'select', 'checkbox', 'radio', 'toggle', 'date-input'], build: (ds) => banner(ds, 'Input.tsx') + INPUT },
  { id: 'card', filename: 'Card.tsx', title: 'Card', description: 'Card with header, body, footer and an interactive variant.', language: 'tsx', covers: ['card'], build: (ds) => banner(ds, 'Card.tsx') + CARD },
  { id: 'badge', filename: 'Badge.tsx', title: 'Badge', description: 'Status and count labels in six tones.', language: 'tsx', covers: ['badge'], build: (ds) => banner(ds, 'Badge.tsx') + BADGE },
  { id: 'alert', filename: 'Alert.tsx', title: 'Alert and Toast', description: 'Persistent alerts and transient toasts with correct live-region roles.', language: 'tsx', covers: ['alert', 'toast'], build: (ds) => banner(ds, 'Alert.tsx') + ALERT },
  { id: 'navigation', filename: 'Navigation.tsx', title: 'Navigation', description: 'Tabs, Breadcrumb, Pagination, SidebarNav and Menu with keyboard support.', language: 'tsx', covers: ['tabs', 'breadcrumb', 'pagination', 'sidebar-navigation', 'dropdown-menu'], build: (ds) => banner(ds, 'Navigation.tsx') + NAVIGATION },
  { id: 'dialog', filename: 'Dialog.tsx', title: 'Dialog', description: 'Native dialog element for confirmations and short forms.', language: 'tsx', covers: ['dialog', 'modal'], build: (ds) => banner(ds, 'Dialog.tsx') + DIALOG },
  { id: 'cx', filename: 'cx.ts', title: 'cx helper', description: 'Tiny class-name joiner used by every component.', language: 'typescript', covers: [], build: (ds) => banner(ds, 'cx.ts') + CX },
  { id: 'index', filename: 'index.ts', title: 'Barrel', description: 'Re-exports every component and type.', language: 'typescript', covers: [], build: (ds) => banner(ds, 'index.ts') + INDEX },
]
