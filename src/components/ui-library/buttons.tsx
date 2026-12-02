import { ArrowRight, Plus, Settings, Trash2 } from 'lucide-react'
import type { ComponentDef, PlayProps, PreviewProps, PreviewState } from './types'
import { CONTROL_SIZES, CONTROL_TOKENS, SIZE_OPTIONS, bool, cx, sizeClass, state, stateClass, stateOption, str, tok } from './shared'

type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'destructive' | 'ghost'

const VARIANT_OPTIONS: { value: ButtonVariant; label: string }[] = [
  { value: 'primary', label: 'Primary' },
  { value: 'secondary', label: 'Secondary' },
  { value: 'tertiary', label: 'Tertiary' },
  { value: 'destructive', label: 'Destructive' },
  { value: 'ghost', label: 'Ghost' },
]

const ICONS = { plus: Plus, arrow: ArrowRight, settings: Settings, trash: Trash2 }
type IconName = keyof typeof ICONS

const ICON_OPTIONS = [
  { value: 'plus', label: 'Plus' },
  { value: 'arrow', label: 'Arrow right' },
  { value: 'settings', label: 'Settings' },
  { value: 'trash', label: 'Trash' },
]

/** Token-driven button. Real <button>; forced states use the is-* classes from preview.css. */
export function DsButton({ variant = 'primary', size = 'md', state: s = 'default', label, icon, iconRight, iconOnly, className }: {
  variant?: ButtonVariant
  size?: string
  state?: PreviewState
  label: string
  icon?: IconName | ''
  iconRight?: boolean
  iconOnly?: boolean
  className?: string
}) {
  const Icon = icon ? ICONS[icon] : null
  const disabled = s === 'disabled'
  return (
    <button
      type="button"
      className={cx('ds-btn', `ds-btn--${variant}`, sizeClass('ds-btn', size), iconOnly && 'ds-btn--icon', stateClass(s), className)}
      disabled={disabled}
      aria-busy={s === 'loading' || undefined}
      aria-label={iconOnly ? label : undefined}
    >
      {Icon && !iconRight && <Icon size={16} aria-hidden />}
      {!iconOnly && label}
      {Icon && iconRight && !iconOnly && <Icon size={16} aria-hidden />}
    </button>
  )
}

function ButtonPreview({ props }: PreviewProps) {
  return (
    <DsButton
      variant={str(props, 'variant', 'primary') as ButtonVariant}
      size={str(props, 'size', 'md')}
      state={state(props)}
      label={str(props, 'label', 'Button')}
      icon={bool(props, 'icon') ? (str(props, 'iconName', 'plus') as IconName) : ''}
      iconRight={bool(props, 'iconRight')}
    />
  )
}

function IconButtonPreview({ props }: PreviewProps) {
  return (
    <DsButton
      variant={str(props, 'variant', 'secondary') as ButtonVariant}
      size={str(props, 'size', 'md')}
      state={state(props)}
      label={str(props, 'label', 'Settings')}
      icon={str(props, 'iconName', 'settings') as IconName}
      iconOnly
    />
  )
}

const BUTTON_STATES: PreviewState[] = ['default', 'hover', 'focus', 'active', 'disabled', 'loading']

const buttonOptions = (states: PreviewState[]) => [
  { type: 'select' as const, key: 'variant', label: 'Variant', options: VARIANT_OPTIONS },
  { type: 'segmented' as const, key: 'size', label: 'Size', options: SIZE_OPTIONS },
  stateOption(states),
  { type: 'text' as const, key: 'label', label: 'Label' },
  { type: 'switch' as const, key: 'icon', label: 'Show icon' },
  { type: 'select' as const, key: 'iconName', label: 'Icon', options: ICON_OPTIONS },
  { type: 'switch' as const, key: 'iconRight', label: 'Icon on the right' },
]

const SHARED_BUTTON_TOKENS = [
  tok('radius.md', 'Corner radius', 'dimension'),
  tok('text.label.size', 'Label size', 'typography'),
  tok('control.h.md', 'Height at MD', 'dimension'),
  tok('font.body', 'Font family', 'font'),
  ...CONTROL_TOKENS,
]

function buttonDef(id: string, name: string, variant: ButtonVariant, description: string, label: string, tokens: ComponentDef['tokens'], extra: PlayProps = {}): ComponentDef {
  return {
    id,
    name,
    category: 'buttons',
    description,
    tokens: [...tokens, ...SHARED_BUTTON_TOKENS],
    options: buttonOptions(BUTTON_STATES),
    defaults: { variant, size: 'md', state: 'default', label, icon: false, iconName: 'plus', iconRight: false, ...extra },
    variantKey: 'variant',
    sizes: CONTROL_SIZES,
    states: BUTTON_STATES,
    Preview: ButtonPreview,
  }
}

export const BUTTON_DEFS: ComponentDef[] = [
  buttonDef('primary-button', 'Primary button', 'primary', 'The single most important action on a screen; use once per view.', 'Save changes', [
    tok('interactive.primary', 'Fill'),
    tok('interactive.primary-hover', 'Hover fill'),
    tok('interactive.primary-active', 'Pressed fill'),
    tok('text.on-primary', 'Label and icon'),
    tok('shadow.xs', 'Resting shadow', 'shadow'),
  ]),
  buttonDef('secondary-button', 'Secondary button', 'secondary', 'Supporting actions that sit next to a primary action without competing with it.', 'Cancel', [
    tok('surface.default', 'Fill'),
    tok('border.default', 'Border'),
    tok('border.strong', 'Hover border'),
    tok('interactive.neutral', 'Hover fill'),
    tok('interactive.neutral-hover', 'Pressed fill'),
    tok('text.primary', 'Label and icon'),
    tok('shadow.xs', 'Resting shadow', 'shadow'),
  ]),
  buttonDef('tertiary-button', 'Tertiary button', 'tertiary', 'Low-emphasis brand action on tinted fill, for lists and toolbars.', 'View details', [
    tok('interactive.primary-subtle', 'Fill'),
    tok('interactive.primary-subtle-hover', 'Hover and pressed fill'),
    tok('text.link', 'Label and icon'),
  ]),
  buttonDef('destructive-button', 'Destructive button', 'destructive', 'Irreversible or data-removing actions; pair with a confirmation step.', 'Delete project', [
    tok('feedback.error', 'Fill'),
    tok('feedback.error-hover', 'Hover and pressed fill'),
    tok('text.on-error', 'Label and icon'),
    tok('shadow.xs', 'Resting shadow', 'shadow'),
  ], { icon: true, iconName: 'trash' }),
  buttonDef('ghost-button', 'Ghost button', 'ghost', 'Minimal action for dense toolbars and table rows; no fill until hovered.', 'Edit', [
    tok('text.secondary', 'Label and icon'),
    tok('text.primary', 'Hover label'),
    tok('interactive.neutral', 'Hover fill'),
    tok('interactive.neutral-hover', 'Pressed fill'),
  ]),
  {
    id: 'icon-button',
    name: 'Icon button',
    category: 'buttons',
    description: 'Square button with an icon only; always carries an accessible label.',
    tokens: [
      tok('surface.default', 'Secondary fill'),
      tok('border.default', 'Secondary border'),
      tok('interactive.primary', 'Primary fill'),
      tok('text.on-primary', 'Icon on primary'),
      tok('text.secondary', 'Ghost icon'),
      tok('interactive.neutral', 'Hover fill'),
      ...SHARED_BUTTON_TOKENS,
    ],
    options: [
      { type: 'select', key: 'variant', label: 'Variant', options: VARIANT_OPTIONS.filter((v) => v.value !== 'destructive') },
      { type: 'segmented', key: 'size', label: 'Size', options: SIZE_OPTIONS },
      stateOption(BUTTON_STATES),
      { type: 'select', key: 'iconName', label: 'Icon', options: ICON_OPTIONS },
      { type: 'text', key: 'label', label: 'Accessible label' },
    ],
    defaults: { variant: 'secondary', size: 'md', state: 'default', iconName: 'settings', label: 'Open settings' },
    variantKey: 'variant',
    sizes: CONTROL_SIZES,
    states: BUTTON_STATES,
    Preview: IconButtonPreview,
  },
]
