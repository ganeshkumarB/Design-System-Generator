import { useId, type ReactNode } from 'react'
import { CalendarDays, Check, Search } from 'lucide-react'
import type { ComponentDef, PreviewProps, PreviewState } from './types'
import { BODY_FONT_TOKENS, CONTROL_SIZES, CONTROL_TOKENS, SIZE_OPTIONS, bool, cx, num, sizeClass, state, stateClass, stateOption, str, tok } from './shared'

const INPUT_STATES: PreviewState[] = ['default', 'hover', 'focus', 'disabled', 'error']
const CHECK_STATES: PreviewState[] = ['default', 'hover', 'focus', 'disabled']

/** Label + control + hint or error, all visible. */
export function DsField({ label, hint, error, htmlFor, children }: { label: string; hint?: string; error?: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="ds-field" style={{ width: 280, maxWidth: '100%' }}>
      <label className="ds-label" htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <p className="ds-field__error" role="alert">{error}</p> : hint ? <p className="ds-field__hint">{hint}</p> : null}
    </div>
  )
}

function inputAttrs(s: PreviewState) {
  return { disabled: s === 'disabled', 'aria-invalid': s === 'error' || undefined }
}

function TextInputPreview({ props, set }: PreviewProps) {
  const id = useId()
  const s = state(props)
  const error = s === 'error' ? str(props, 'errorMessage', 'This field is required') : undefined
  const control = (
    <input
      id={id}
      type="text"
      className={cx('ds-input', sizeClass('ds-input', str(props, 'size', 'md')), stateClass(s))}
      placeholder={str(props, 'placeholder')}
      value={str(props, 'value')}
      onChange={(e) => set('value', e.target.value)}
      aria-describedby={error ? `${id}-err` : undefined}
      {...inputAttrs(s)}
    />
  )
  return (
    <DsField label={str(props, 'label', 'Label')} hint={str(props, 'hint')} error={error} htmlFor={id}>
      {bool(props, 'search') ? <div className="ds-input-wrap"><Search aria-hidden />{control}</div> : control}
    </DsField>
  )
}

function TextareaPreview({ props, set }: PreviewProps) {
  const id = useId()
  const s = state(props)
  const error = s === 'error' ? str(props, 'errorMessage', 'Keep it under 200 characters') : undefined
  return (
    <DsField label={str(props, 'label', 'Description')} hint={str(props, 'hint')} error={error} htmlFor={id}>
      <textarea id={id} className={cx('ds-input', stateClass(s))} rows={num(props, 'rows', 3)} placeholder={str(props, 'placeholder')} value={str(props, 'value')} onChange={(e) => set('value', e.target.value)} {...inputAttrs(s)} />
    </DsField>
  )
}

const SELECT_CHOICES = ['Viewer', 'Editor', 'Admin', 'Owner']

function SelectPreview({ props, set }: PreviewProps) {
  const id = useId()
  const s = state(props)
  const error = s === 'error' ? str(props, 'errorMessage', 'Choose a role') : undefined
  return (
    <DsField label={str(props, 'label', 'Role')} hint={str(props, 'hint')} error={error} htmlFor={id}>
      <div className="ds-select-wrap">
        <select id={id} className={cx('ds-input ds-select', sizeClass('ds-input', str(props, 'size', 'md')), stateClass(s))} value={str(props, 'value', 'Editor')} onChange={(e) => set('value', e.target.value)} {...inputAttrs(s)}>
          {SELECT_CHOICES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
    </DsField>
  )
}

function DateInputPreview({ props, set }: PreviewProps) {
  const id = useId()
  const s = state(props)
  const error = s === 'error' ? str(props, 'errorMessage', 'Choose a date in the future') : undefined
  return (
    <DsField label={str(props, 'label', 'Due date')} hint={str(props, 'hint')} error={error} htmlFor={id}>
      <div className="ds-input-wrap">
        <CalendarDays aria-hidden />
        <input
          id={id}
          type="date"
          className={cx('ds-input ds-input--date', sizeClass('ds-input', str(props, 'size', 'md')), stateClass(s))}
          value={str(props, 'value')}
          min={str(props, 'min') || undefined}
          onChange={(e) => set('value', e.target.value)}
          aria-describedby={error ? `${id}-err` : undefined}
          {...inputAttrs(s)}
        />
      </div>
    </DsField>
  )
}

/** Checkbox or radio built on a hidden native input and a styled box */
export function DsCheck({ type, name, label, checked, indeterminate, state: s = 'default', onChange, value }: {
  type: 'checkbox' | 'radio'
  name?: string
  label: string
  checked: boolean
  indeterminate?: boolean
  state?: PreviewState
  onChange: () => void
  value?: string
}) {
  const id = useId()
  return (
    <label className={cx('ds-check', type === 'radio' && 'ds-check--radio', indeterminate && 'is-indeterminate', stateClass(s))} htmlFor={id} style={{ position: 'relative' }}>
      <input id={id} type={type} name={name} value={value} checked={checked} disabled={s === 'disabled'} onChange={onChange} aria-checked={indeterminate ? 'mixed' : undefined} />
      <span className="ds-check__box" aria-hidden>{type === 'checkbox' && !indeterminate && <Check strokeWidth={3} />}</span>
      {label}
    </label>
  )
}

function CheckboxPreview({ props, set }: PreviewProps) {
  return <DsCheck type="checkbox" label={str(props, 'label', 'Email me a weekly summary')} checked={bool(props, 'checked')} indeterminate={bool(props, 'indeterminate')} state={state(props)} onChange={() => { set('checked', !bool(props, 'checked')); if (bool(props, 'indeterminate')) set('indeterminate', false) }} />
}

const RADIO_CHOICES = ['Public', 'Team only', 'Private']

function RadioPreview({ props, set }: PreviewProps) {
  const name = useId()
  const current = str(props, 'value', 'Team only')
  return (
    <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--ds-gap)' }}>
      <legend className="ds-label" style={{ marginBottom: 6 }}>{str(props, 'label', 'Visibility')}</legend>
      {RADIO_CHOICES.map((c) => <DsCheck key={c} type="radio" name={name} value={c} label={c} checked={current === c} state={state(props)} onChange={() => set('value', c)} />)}
    </fieldset>
  )
}

export function DsToggle({ checked, label, size = 'md', state: s = 'default', onChange }: { checked: boolean; label: string; size?: string; state?: PreviewState; onChange: () => void }) {
  const id = useId()
  return (
    <div className="ds-row">
      <button id={id} type="button" role="switch" aria-checked={checked} className={cx('ds-toggle', size === 'sm' && 'ds-toggle--sm', stateClass(s))} disabled={s === 'disabled'} onClick={onChange} />
      <label htmlFor={id} className="ds-body-sm" style={{ color: s === 'disabled' ? 'var(--ds-color-disabled-text)' : undefined }}>{label}</label>
    </div>
  )
}

function TogglePreview({ props, set }: PreviewProps) {
  return <DsToggle checked={bool(props, 'checked', true)} label={str(props, 'label', 'Enable notifications')} size={str(props, 'size', 'md')} state={state(props)} onChange={() => set('checked', !bool(props, 'checked', true))} />
}

const INPUT_TOKENS = [
  tok('surface.default', 'Fill'),
  tok('border.default', 'Border'),
  tok('border.strong', 'Hover border'),
  tok('text.primary', 'Value'),
  tok('text.tertiary', 'Placeholder'),
  tok('text.secondary', 'Label'),
  tok('text.error', 'Error message'),
  tok('feedback.error', 'Invalid border'),
  tok('radius.md', 'Corner radius', 'dimension'),
  tok('shadow.xs', 'Resting shadow', 'shadow'),
  tok('text.body-sm.size', 'Value size', 'typography'),
  tok('control.h.md', 'Height at MD', 'dimension'),
  ...BODY_FONT_TOKENS,
  ...CONTROL_TOKENS,
]

const textOptions = (withSize: boolean) => [
  ...(withSize ? [{ type: 'segmented' as const, key: 'size', label: 'Size', options: SIZE_OPTIONS }] : []),
  stateOption(INPUT_STATES),
  { type: 'text' as const, key: 'label', label: 'Label' },
  { type: 'text' as const, key: 'placeholder', label: 'Placeholder' },
  { type: 'text' as const, key: 'value', label: 'Value' },
  { type: 'text' as const, key: 'hint', label: 'Hint' },
  { type: 'text' as const, key: 'errorMessage', label: 'Error message' },
]

const CHECK_TOKENS = [
  tok('interactive.primary', 'Checked fill'),
  tok('text.on-primary', 'Check mark'),
  tok('border.strong', 'Unchecked border'),
  tok('surface.default', 'Unchecked fill'),
  tok('text.primary', 'Label'),
  tok('radius.sm', 'Box radius', 'dimension'),
  ...BODY_FONT_TOKENS,
  ...CONTROL_TOKENS,
]

export const INPUT_DEFS: ComponentDef[] = [
  { id: 'text-input', name: 'Text input', category: 'inputs', description: 'Single-line entry with a visible label, optional hint and inline validation.', tokens: INPUT_TOKENS, options: textOptions(true), defaults: { size: 'md', state: 'default', label: 'Workspace name', placeholder: 'e.g. Acme Analytics', value: '', hint: 'Shown to everyone in the workspace', errorMessage: 'Workspace name is required', search: false }, sizes: CONTROL_SIZES, states: INPUT_STATES, Preview: TextInputPreview },
  { id: 'search-input', name: 'Search input', category: 'inputs', description: 'Text input with a leading search icon for filtering lists and tables.', tokens: INPUT_TOKENS, options: textOptions(true), defaults: { size: 'md', state: 'default', label: 'Search', placeholder: 'Search projects', value: '', hint: '', errorMessage: 'No results', search: true }, sizes: CONTROL_SIZES, states: INPUT_STATES, Preview: TextInputPreview },
  { id: 'textarea', name: 'Textarea', category: 'inputs', description: 'Multi-line entry that grows vertically; for descriptions and notes.', tokens: INPUT_TOKENS, options: [...textOptions(false), { type: 'number', key: 'rows', label: 'Rows', min: 2, max: 10 }], defaults: { state: 'default', label: 'Description', placeholder: 'What is this project for?', value: '', hint: 'Markdown is supported', errorMessage: 'Keep it under 200 characters', rows: 3 }, states: INPUT_STATES, Preview: TextareaPreview },
  { id: 'select', name: 'Select', category: 'inputs', description: 'Native single-choice dropdown styled with the system tokens.', tokens: INPUT_TOKENS, options: [{ type: 'segmented', key: 'size', label: 'Size', options: SIZE_OPTIONS }, stateOption(INPUT_STATES), { type: 'text', key: 'label', label: 'Label' }, { type: 'select', key: 'value', label: 'Selected value', options: SELECT_CHOICES.map((c) => ({ value: c, label: c })) }, { type: 'text', key: 'hint', label: 'Hint' }, { type: 'text', key: 'errorMessage', label: 'Error message' }], defaults: { size: 'md', state: 'default', label: 'Role', value: 'Editor', hint: '', errorMessage: 'Choose a role' }, sizes: CONTROL_SIZES, states: INPUT_STATES, Preview: SelectPreview },
  { id: 'date-input', name: 'Date input', category: 'inputs', description: 'Native date picker styled with the system tokens; the browser supplies the calendar.', tokens: INPUT_TOKENS, options: [{ type: 'segmented', key: 'size', label: 'Size', options: SIZE_OPTIONS }, stateOption(INPUT_STATES), { type: 'text', key: 'label', label: 'Label' }, { type: 'text', key: 'value', label: 'Value (YYYY-MM-DD)', placeholder: '2026-12-31' }, { type: 'text', key: 'min', label: 'Earliest date', placeholder: '2026-01-01' }, { type: 'text', key: 'hint', label: 'Hint' }, { type: 'text', key: 'errorMessage', label: 'Error message' }], defaults: { size: 'md', state: 'default', label: 'Due date', value: '2026-12-15', min: '', hint: 'Invoices are sent at 09:00 on this day', errorMessage: 'Choose a date in the future' }, sizes: CONTROL_SIZES, states: INPUT_STATES, Preview: DateInputPreview },
  { id: 'checkbox', name: 'Checkbox', category: 'inputs', description: 'Binary or indeterminate choice; the whole label is the hit target.', tokens: CHECK_TOKENS, options: [stateOption(CHECK_STATES), { type: 'text', key: 'label', label: 'Label' }, { type: 'switch', key: 'checked', label: 'Checked' }, { type: 'switch', key: 'indeterminate', label: 'Indeterminate' }], defaults: { state: 'default', label: 'Email me a weekly summary', checked: true, indeterminate: false }, states: CHECK_STATES, Preview: CheckboxPreview },
  { id: 'radio', name: 'Radio', category: 'inputs', description: 'Mutually exclusive choice from a short visible list.', tokens: CHECK_TOKENS, options: [stateOption(CHECK_STATES), { type: 'text', key: 'label', label: 'Group label' }, { type: 'select', key: 'value', label: 'Selected', options: RADIO_CHOICES.map((c) => ({ value: c, label: c })) }], defaults: { state: 'default', label: 'Visibility', value: 'Team only' }, states: CHECK_STATES, Preview: RadioPreview },
  { id: 'toggle', name: 'Toggle', category: 'inputs', description: 'Immediate on/off switch for settings that apply as soon as they change.', tokens: [tok('interactive.primary', 'On track'), tok('border.strong', 'Off track'), tok('shadow.sm', 'Thumb shadow', 'shadow'), tok('text.primary', 'Label'), ...BODY_FONT_TOKENS, ...CONTROL_TOKENS], options: [{ type: 'segmented', key: 'size', label: 'Size', options: SIZE_OPTIONS.slice(0, 2) }, stateOption(CHECK_STATES), { type: 'text', key: 'label', label: 'Label' }, { type: 'switch', key: 'checked', label: 'On' }], defaults: { size: 'md', state: 'default', label: 'Enable notifications', checked: true }, sizes: [{ value: 'sm', label: 'SM', metric: () => '28 × 16px' }, { value: 'md', label: 'MD', metric: () => '36 × 20px' }], states: CHECK_STATES, Preview: TogglePreview },
]
