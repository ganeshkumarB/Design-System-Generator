import { MoreHorizontal } from 'lucide-react'
import type { ComponentDef, PreviewProps, PreviewState } from './types'
import { BODY_FONT_TOKENS, TONE_OPTIONS, bool, cx, num, state, stateClass, stateOption, str, tok } from './shared'
import { DsButton } from './buttons'

export function DsBadge({ tone = 'neutral', style = 'subtle', dot, square, children }: { tone?: string; style?: string; dot?: boolean; square?: boolean; children: string }) {
  return (
    <span className={cx('ds-badge', `ds-badge--${tone}`, style === 'outline' && 'ds-badge--outline', style === 'solid' && 'ds-badge--solid', square && 'ds-badge--square')}>
      {dot && <span className="ds-badge__dot" aria-hidden />}
      {children}
    </span>
  )
}

function BadgePreview({ props }: PreviewProps) {
  return <DsBadge tone={str(props, 'tone', 'neutral')} style={str(props, 'style', 'subtle')} dot={bool(props, 'dot')} square={bool(props, 'square')}>{str(props, 'label', 'Active')}</DsBadge>
}

export function DsAvatar({ initials, size = 'md', variant = 'subtle', square, status }: { initials: string; size?: string; variant?: string; square?: boolean; status?: boolean }) {
  return (
    <span className={cx('ds-avatar', size !== 'md' && `ds-avatar--${size}`, variant !== 'subtle' && `ds-avatar--${variant}`, square && 'ds-avatar--square')} role="img" aria-label={`Avatar ${initials}`}>
      {initials.slice(0, 2).toUpperCase()}
      {status && <span className="ds-avatar__status" aria-label="Online" role="img" />}
    </span>
  )
}

function AvatarPreview({ props }: PreviewProps) {
  const initials = str(props, 'initials', 'GK')
  const size = str(props, 'size', 'md'), variant = str(props, 'variant', 'subtle'), square = bool(props, 'square')
  if (bool(props, 'group')) {
    return (
      <span className="ds-avatar-group">
        {[initials, 'AM', 'JL', '+4'].map((n, i) => <DsAvatar key={n} initials={n} size={size} variant={i === 3 ? 'subtle' : variant} square={square} />)}
      </span>
    )
  }
  return <DsAvatar initials={initials} size={size} variant={variant} square={square} status={bool(props, 'status')} />
}

export function DsCard({ variant = 'default', header, footer, title, state: s = 'default' }: { variant?: string; header: boolean; footer: boolean; title: string; state?: PreviewState }) {
  return (
    <article className={cx('ds-card', variant !== 'default' && `ds-card--${variant}`, variant === 'interactive' && stateClass(s))} style={{ width: 360, maxWidth: '100%' }} tabIndex={variant === 'interactive' ? 0 : undefined}>
      {header && (
        <header className="ds-card__header">
          <div>
            <h3 className="ds-h4">{title}</h3>
            <p className="ds-caption">Updated 2 hours ago</p>
          </div>
          <DsButton variant="ghost" size="sm" label="More actions" icon="settings" iconOnly />
        </header>
      )}
      <div className="ds-card__body">
        {!header && <h3 className="ds-h4" style={{ marginBottom: 8 }}>{title}</h3>}
        <p className="ds-body-sm ds-text-secondary">Monthly active users across all regions, compared with the previous period.</p>
        <p className="ds-h2" style={{ marginTop: 12 }}>48,210 <span className="ds-badge ds-badge--success">+12%</span></p>
      </div>
      {footer && (
        <footer className="ds-card__footer">
          <DsButton variant="ghost" size="sm" label="Dismiss" />
          <DsButton variant="primary" size="sm" label="View report" />
        </footer>
      )}
    </article>
  )
}

function CardPreview({ props }: PreviewProps) {
  return <DsCard variant={str(props, 'variant', 'default')} header={bool(props, 'header', true)} footer={bool(props, 'footer', true)} title={str(props, 'title', 'Active users')} state={state(props)} />
}

const PEOPLE = [
  ['Amara Okafor', 'Owner', 'Active', 1240],
  ['Jonas Lindqvist', 'Editor', 'Active', 865],
  ['Mei Tanaka', 'Editor', 'Invited', 0],
  ['Diego Alvarez', 'Viewer', 'Active', 312],
  ['Priya Raman', 'Admin', 'Suspended', 94],
  ['Lucas Moreau', 'Viewer', 'Active', 158],
  ['Sara Haddad', 'Editor', 'Active', 702],
  ['Tomás Ferreira', 'Viewer', 'Invited', 0],
] as const

const STATUS_TONE: Record<string, string> = { Active: 'success', Invited: 'info', Suspended: 'warning' }

export function DsTable({ rows, variant = 'default', selectedRow }: { rows: number; variant?: string; selectedRow: number }) {
  const data = PEOPLE.slice(0, Math.max(1, Math.min(rows, PEOPLE.length)))
  return (
    <table className={cx('ds-table', variant !== 'default' && `ds-table--${variant}`)}>
      <thead>
        <tr><th scope="col">Member</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col" className="is-num">Events</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
      </thead>
      <tbody>
        {data.map(([name, role, status, events], i) => (
          <tr key={name} className={cx(i + 1 === selectedRow && 'is-selected')} aria-selected={i + 1 === selectedRow || undefined}>
            <td><span className="ds-row" style={{ gap: 10 }}><DsAvatar initials={name.split(' ').map((p) => p[0]).join('')} size="sm" />{name}</span></td>
            <td className="ds-text-secondary">{role}</td>
            <td><DsBadge tone={STATUS_TONE[status]} dot>{status}</DsBadge></td>
            <td className="is-num">{events.toLocaleString()}</td>
            <td style={{ width: 48 }}><button type="button" className="ds-btn ds-btn--ghost ds-btn--sm ds-btn--icon" aria-label={`Actions for ${name}`}><MoreHorizontal size={16} aria-hidden /></button></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function TablePreview({ props }: PreviewProps) {
  return <div style={{ width: '100%', minWidth: 520 }}><DsTable rows={num(props, 'rows', 5)} variant={str(props, 'variant', 'default')} selectedRow={num(props, 'selectedRow', 0)} /></div>
}

export function DsTooltip({ text, variant = 'dark', placement = 'bottom' }: { text: string; variant?: string; placement?: string }) {
  return (
    <div className="ds-stack" style={{ alignItems: 'center', gap: 10, flexDirection: placement === 'top' ? 'column-reverse' : 'column' }}>
      <span role="tooltip" className={cx('ds-tooltip', variant === 'light' && 'ds-tooltip--light', placement === 'top' && 'ds-tooltip--top')}>{text}</span>
      <DsButton variant="secondary" size="sm" label="Hover target" />
    </div>
  )
}

function TooltipPreview({ props }: PreviewProps) {
  return <DsTooltip text={str(props, 'text', 'Copy link to clipboard')} variant={str(props, 'variant', 'dark')} placement={str(props, 'placement', 'bottom')} />
}

export const DATA_DISPLAY_DEFS: ComponentDef[] = [
  {
    id: 'card', name: 'Card', category: 'data-display', description: 'Groups related content and actions on a bounded surface.',
    tokens: [tok('surface.default', 'Fill'), tok('border.default', 'Border'), tok('border.subtle', 'Header and footer dividers'), tok('surface.sunken', 'Footer fill'), tok('border.strong', 'Interactive hover border'), tok('text.primary', 'Title'), tok('text.secondary', 'Body copy'), tok('radius.lg', 'Corner radius', 'dimension'), tok('shadow.sm', 'Resting shadow', 'shadow'), tok('shadow.md', 'Raised and hover shadow', 'shadow'), tok('spacing.5', 'Padding', 'dimension'), ...BODY_FONT_TOKENS],
    options: [{ type: 'select', key: 'variant', label: 'Variant', options: [{ value: 'default', label: 'Default' }, { value: 'flat', label: 'Flat' }, { value: 'raised', label: 'Raised' }, { value: 'interactive', label: 'Interactive' }] }, stateOption(['default', 'hover', 'focus']), { type: 'text', key: 'title', label: 'Title' }, { type: 'switch', key: 'header', label: 'Header' }, { type: 'switch', key: 'footer', label: 'Footer actions' }],
    defaults: { variant: 'default', state: 'default', title: 'Active users', header: true, footer: true }, variantKey: 'variant', states: ['default', 'hover', 'focus'], Preview: CardPreview,
  },
  {
    id: 'badge', name: 'Badge', category: 'data-display', description: 'Compact status or count label; tone always pairs with text, never colour alone.',
    tokens: [tok('background.muted', 'Neutral fill'), tok('interactive.primary-subtle', 'Primary fill'), tok('interactive.primary', 'Solid primary fill'), tok('text.on-primary', 'Solid text'), tok('feedback.success-bg', 'Success fill'), tok('text.success', 'Success text'), tok('feedback.warning-bg', 'Warning fill'), tok('text.warning', 'Warning text'), tok('feedback.error-bg', 'Error fill'), tok('text.error', 'Error text'), tok('feedback.info-bg', 'Info fill'), tok('text.info', 'Info text'), tok('radius.full', 'Pill radius', 'dimension'), tok('radius.sm', 'Square radius', 'dimension'), tok('text.caption.size', 'Text size', 'typography')],
    options: [{ type: 'select', key: 'tone', label: 'Tone', options: TONE_OPTIONS }, { type: 'segmented', key: 'style', label: 'Style', options: [{ value: 'subtle', label: 'Subtle' }, { value: 'outline', label: 'Outline' }, { value: 'solid', label: 'Solid' }] }, { type: 'text', key: 'label', label: 'Label' }, { type: 'switch', key: 'dot', label: 'Status dot' }, { type: 'switch', key: 'square', label: 'Square corners' }],
    defaults: { tone: 'success', style: 'subtle', label: 'Active', dot: true, square: false }, variantKey: 'tone', states: [], Preview: BadgePreview,
  },
  {
    id: 'avatar', name: 'Avatar', category: 'data-display', description: 'Represents a person or team with initials; stacks into a group.',
    tokens: [tok('interactive.primary-subtle', 'Subtle fill'), tok('text.link', 'Subtle initials'), tok('interactive.primary', 'Solid fill'), tok('text.on-primary', 'Solid initials'), tok('interactive.secondary', 'Secondary fill'), tok('feedback.success', 'Status dot'), tok('surface.default', 'Status ring and group border'), tok('radius.full', 'Circle', 'dimension'), tok('radius.md', 'Square radius', 'dimension')],
    options: [{ type: 'select', key: 'variant', label: 'Variant', options: [{ value: 'subtle', label: 'Subtle' }, { value: 'solid', label: 'Solid' }, { value: 'secondary', label: 'Secondary' }] }, { type: 'segmented', key: 'size', label: 'Size', options: [{ value: 'sm', label: 'SM' }, { value: 'md', label: 'MD' }, { value: 'lg', label: 'LG' }] }, { type: 'text', key: 'initials', label: 'Initials' }, { type: 'switch', key: 'square', label: 'Square' }, { type: 'switch', key: 'status', label: 'Online status' }, { type: 'switch', key: 'group', label: 'Show as group' }],
    defaults: { variant: 'subtle', size: 'md', initials: 'GK', square: false, status: true, group: false }, variantKey: 'variant', sizes: [{ value: 'sm', label: 'SM', metric: () => '28px' }, { value: 'md', label: 'MD', metric: () => '36px' }, { value: 'lg', label: 'LG', metric: () => '48px' }], states: [], Preview: AvatarPreview,
  },
  {
    id: 'table', name: 'Table', category: 'data-display', description: 'Dense tabular data with hover rows, selection and numeric alignment.',
    tokens: [tok('surface.default', 'Row fill'), tok('background.subtle', 'Header and striped rows'), tok('background.muted', 'Hover row'), tok('interactive.primary-subtle', 'Selected row'), tok('border.default', 'Outer border and header rule'), tok('border.subtle', 'Row dividers'), tok('text.secondary', 'Header text'), tok('text.primary', 'Cell text'), tok('radius.lg', 'Corner radius', 'dimension'), tok('control.h.md', 'Row height', 'dimension'), tok('text.body-sm.size', 'Cell size', 'typography'), tok('font.mono', 'Numeric cells', 'font')],
    options: [{ type: 'select', key: 'variant', label: 'Variant', options: [{ value: 'default', label: 'Default' }, { value: 'compact', label: 'Compact' }, { value: 'striped', label: 'Striped' }] }, { type: 'range', key: 'rows', label: 'Rows', min: 1, max: 8 }, { type: 'number', key: 'selectedRow', label: 'Selected row (0 = none)', min: 0, max: 8 }],
    defaults: { variant: 'default', rows: 5, selectedRow: 0 }, variantKey: 'variant', states: [], Preview: TablePreview,
  },
  {
    id: 'tooltip', name: 'Tooltip', category: 'data-display', description: 'Short clarifying text on hover or focus; never the only place for essential information.',
    tokens: [tok('background.inverse', 'Dark fill'), tok('text.inverse', 'Dark text'), tok('surface.raised', 'Light fill'), tok('border.default', 'Light border'), tok('text.primary', 'Light text'), tok('radius.sm', 'Corner radius', 'dimension'), tok('shadow.md', 'Shadow', 'shadow'), tok('text.caption.size', 'Text size', 'typography')],
    options: [{ type: 'segmented', key: 'variant', label: 'Variant', options: [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }] }, { type: 'segmented', key: 'placement', label: 'Placement', options: [{ value: 'bottom', label: 'Above target' }, { value: 'top', label: 'Below target' }] }, { type: 'text', key: 'text', label: 'Text' }],
    defaults: { variant: 'dark', placement: 'bottom', text: 'Copy link to clipboard' }, variantKey: 'variant', states: [], Preview: TooltipPreview,
  },
]
