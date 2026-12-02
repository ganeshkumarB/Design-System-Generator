import { useId } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import type { ComponentDef, PreviewProps } from './types'
import { BODY_FONT_TOKENS, FEEDBACK_TONES, bool, cx, feedbackTokens, num, str, tok } from './shared'
import { DsButton } from './buttons'
import { DsField } from './inputs'

const TONE_ICON = { success: CheckCircle2, warning: AlertTriangle, error: XCircle, info: Info, neutral: Info }
type Tone = keyof typeof TONE_ICON

const TONE_OPTIONS = [
  { value: 'info', label: 'Info' },
  { value: 'success', label: 'Success' },
  { value: 'warning', label: 'Warning' },
  { value: 'error', label: 'Error' },
  { value: 'neutral', label: 'Neutral' },
]

export function DsAlert({ tone = 'info', title, body, dismissible, inline }: { tone?: string; title: string; body: string; dismissible: boolean; inline: boolean }) {
  const Icon = TONE_ICON[(tone in TONE_ICON ? tone : 'info') as Tone]
  return (
    <div role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'} className={cx('ds-alert', `ds-alert--${tone}`, inline && 'ds-alert--inline')} style={{ width: 440, maxWidth: '100%' }}>
      <Icon aria-hidden />
      <div>
        <p className="ds-alert__title">{title}</p>
        {!inline && body && <p className="ds-alert__body">{body}</p>}
      </div>
      {dismissible && <button type="button" className="ds-alert__close" aria-label="Dismiss"><X size={16} aria-hidden /></button>}
    </div>
  )
}

function AlertPreview({ props }: PreviewProps) {
  return <DsAlert tone={str(props, 'tone', 'info')} title={str(props, 'title', 'Scheduled maintenance')} body={str(props, 'body')} dismissible={bool(props, 'dismissible', true)} inline={bool(props, 'inline')} />
}

export function DsToast({ tone = 'success', variant = 'dark', title, body, action }: { tone?: string; variant?: string; title: string; body: string; action: string }) {
  const Icon = TONE_ICON[(tone in TONE_ICON ? tone : 'info') as Tone]
  return (
    <div role="status" className={cx('ds-toast', `ds-toast--${tone}`, variant === 'light' && 'ds-toast--light')}>
      <Icon aria-hidden />
      <div>
        <p className="ds-toast__title">{title}</p>
        {body && <p className="ds-toast__body">{body}</p>}
      </div>
      {action && <button type="button" className="ds-toast__action">{action}</button>}
    </div>
  )
}

function ToastPreview({ props }: PreviewProps) {
  return <DsToast tone={str(props, 'tone', 'success')} variant={str(props, 'variant', 'dark')} title={str(props, 'title', 'Changes saved')} body={str(props, 'body')} action={str(props, 'action')} />
}

/** Inline dialog preview: a static .ds-backdrop box, not a real modal */
export function DsDialog({ modal, title, body, destructive }: { modal: boolean; title: string; body: string; destructive: boolean }) {
  const titleId = useId(), nameId = useId(), emailId = useId()
  return (
    <div className="ds-backdrop" style={{ width: '100%' }}>
      <div className={cx('ds-dialog', modal && 'ds-dialog--modal')} role="dialog" aria-modal="false" aria-labelledby={titleId}>
        <div className="ds-dialog__header"><h2 id={titleId} className="ds-h4">{title}</h2></div>
        <div className="ds-dialog__body">
          <p style={{ margin: 0 }}>{body}</p>
          {modal && (
            <div className="ds-stack" style={{ marginTop: 16, gap: 14 }}>
              <DsField label="Full name" htmlFor={nameId}><input id={nameId} className="ds-input" type="text" defaultValue="Amara Okafor" /></DsField>
              <DsField label="Email" htmlFor={emailId} hint="They will receive an invitation"><input id={emailId} className="ds-input" type="email" placeholder="name@company.com" /></DsField>
            </div>
          )}
        </div>
        <div className="ds-dialog__footer">
          <DsButton variant="secondary" label="Cancel" />
          <DsButton variant={destructive ? 'destructive' : 'primary'} label={destructive ? 'Delete' : modal ? 'Send invitation' : 'Confirm'} />
        </div>
      </div>
    </div>
  )
}

function DialogPreview({ props }: PreviewProps) {
  return <DsDialog modal={false} title={str(props, 'title', 'Delete this project?')} body={str(props, 'body')} destructive={bool(props, 'destructive', true)} />
}
function ModalPreview({ props }: PreviewProps) {
  return <DsDialog modal title={str(props, 'title', 'Invite a member')} body={str(props, 'body')} destructive={false} />
}

export function DsProgress({ value, tone = 'primary', size = 'md', indeterminate, showLabel, label }: { value: number; tone?: string; size?: string; indeterminate: boolean; showLabel: boolean; label: string }) {
  const id = useId()
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className="ds-stack" style={{ width: 320, maxWidth: '100%', gap: 6 }}>
      {showLabel && <div className="ds-row" style={{ justifyContent: 'space-between' }}><span id={id} className="ds-label">{label}</span>{!indeterminate && <span className="ds-caption ds-mono">{v}%</span>}</div>}
      <div className={cx('ds-progress', size !== 'md' && `ds-progress--${size}`, tone !== 'primary' && `ds-progress--${tone}`, indeterminate && 'ds-progress--indeterminate')} role="progressbar" aria-labelledby={showLabel ? id : undefined} aria-label={showLabel ? undefined : label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={indeterminate ? undefined : v}>
        <div className="ds-progress__bar" style={indeterminate ? undefined : { width: `${v}%` }} />
      </div>
    </div>
  )
}

function ProgressPreview({ props }: PreviewProps) {
  return <DsProgress value={num(props, 'value', 64)} tone={str(props, 'tone', 'primary')} size={str(props, 'size', 'md')} indeterminate={bool(props, 'indeterminate')} showLabel={bool(props, 'showLabel', true)} label={str(props, 'label', 'Uploading assets')} />
}

export function DsSkeleton({ lines, avatar, heading }: { lines: number; avatar: boolean; heading: boolean }) {
  const widths = ['100%', '92%', '76%', '88%', '60%', '84%']
  return (
    <div className="ds-row" style={{ alignItems: 'flex-start', width: 360, maxWidth: '100%', gap: 14 }} role="status" aria-label="Loading content" aria-busy="true">
      {avatar && <span className="ds-skeleton ds-skeleton--circle" style={{ width: 40, height: 40, flex: 'none' }} />}
      <div className="ds-stack" style={{ flex: 1, gap: 10 }}>
        {heading && <span className="ds-skeleton" style={{ height: 18, width: '55%' }} />}
        {Array.from({ length: lines }, (_, i) => <span key={i} className="ds-skeleton ds-skeleton--text" style={{ width: widths[i % widths.length] }} />)}
      </div>
    </div>
  )
}

function SkeletonPreview({ props }: PreviewProps) {
  return <DsSkeleton lines={num(props, 'lines', 3)} avatar={bool(props, 'avatar', true)} heading={bool(props, 'heading', true)} />
}

const ALL_FEEDBACK_TOKENS = FEEDBACK_TONES.flatMap((t) => feedbackTokens(t))
const DIALOG_TOKENS = [tok('surface.overlay', 'Dialog fill'), tok('surface.sunken', 'Footer fill'), tok('border.subtle', 'Border and footer rule'), tok('neutral.950', 'Backdrop (45% alpha)'), tok('text.primary', 'Title'), tok('text.secondary', 'Body copy'), tok('radius.xl', 'Corner radius', 'dimension'), tok('shadow.xl', 'Shadow', 'shadow'), tok('spacing.6', 'Horizontal padding', 'dimension'), ...BODY_FONT_TOKENS]

export const FEEDBACK_DEFS: ComponentDef[] = [
  {
    id: 'alert', name: 'Alert', category: 'feedback', description: 'Persistent in-page message about the state of a page or section.',
    tokens: [...ALL_FEEDBACK_TOKENS, tok('surface.default', 'Neutral fill'), tok('border.default', 'Neutral border'), tok('text.primary', 'Title'), tok('text.secondary', 'Body'), tok('text.tertiary', 'Dismiss icon'), tok('radius.md', 'Corner radius', 'dimension'), tok('text.body-sm.size', 'Text size', 'typography')],
    options: [{ type: 'select', key: 'tone', label: 'Tone', options: TONE_OPTIONS }, { type: 'text', key: 'title', label: 'Title' }, { type: 'text', key: 'body', label: 'Body' }, { type: 'switch', key: 'dismissible', label: 'Dismissible' }, { type: 'switch', key: 'inline', label: 'Inline (single line)' }],
    defaults: { tone: 'info', title: 'Scheduled maintenance', body: 'The API will be read-only on Saturday from 02:00 to 04:00 UTC.', dismissible: true, inline: false }, variantKey: 'tone', states: [], Preview: AlertPreview,
  },
  {
    id: 'toast', name: 'Toast', category: 'feedback', description: 'Transient confirmation that appears after an action and leaves on its own.',
    tokens: [tok('background.inverse', 'Dark fill'), tok('text.inverse', 'Dark text'), tok('surface.raised', 'Light fill'), tok('border.default', 'Light border'), tok('feedback.success', 'Success icon'), tok('feedback.error', 'Error icon'), tok('feedback.warning', 'Warning icon'), tok('feedback.info', 'Info icon'), tok('radius.md', 'Corner radius', 'dimension'), tok('shadow.lg', 'Shadow', 'shadow')],
    options: [{ type: 'select', key: 'tone', label: 'Tone', options: TONE_OPTIONS.filter((t) => t.value !== 'neutral') }, { type: 'segmented', key: 'variant', label: 'Variant', options: [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }] }, { type: 'text', key: 'title', label: 'Title' }, { type: 'text', key: 'body', label: 'Body' }, { type: 'text', key: 'action', label: 'Action label' }],
    defaults: { tone: 'success', variant: 'dark', title: 'Changes saved', body: 'Your theme was updated for 3 products.', action: 'Undo' }, variantKey: 'tone', states: [], Preview: ToastPreview,
  },
  {
    id: 'dialog', name: 'Dialog', category: 'feedback', description: 'Small focused decision that blocks the page until answered; rendered inline here.',
    tokens: [...DIALOG_TOKENS, tok('feedback.error', 'Destructive action')],
    options: [{ type: 'text', key: 'title', label: 'Title' }, { type: 'text', key: 'body', label: 'Body' }, { type: 'switch', key: 'destructive', label: 'Destructive action' }],
    defaults: { title: 'Delete this project?', body: 'All 14 dashboards and their history will be removed. This cannot be undone.', destructive: true }, states: [], Preview: DialogPreview,
  },
  {
    id: 'modal', name: 'Modal', category: 'feedback', description: 'Larger dialog that holds a short form or task; rendered inline here.',
    tokens: DIALOG_TOKENS,
    options: [{ type: 'text', key: 'title', label: 'Title' }, { type: 'text', key: 'body', label: 'Intro' }],
    defaults: { title: 'Invite a member', body: 'New members get Viewer access until an admin changes their role.' }, states: [], Preview: ModalPreview,
  },
  {
    id: 'progress-bar', name: 'Progress bar', category: 'feedback', description: 'Shows how far a determinate task has got, or that an indeterminate one is running.',
    tokens: [tok('interactive.primary', 'Fill'), tok('background.muted', 'Track'), tok('feedback.success', 'Success fill'), tok('feedback.warning', 'Warning fill'), tok('feedback.error', 'Error fill'), tok('text.secondary', 'Label'), tok('radius.full', 'Track radius', 'dimension')],
    options: [{ type: 'range', key: 'value', label: 'Value', min: 0, max: 100, unit: '%' }, { type: 'select', key: 'tone', label: 'Tone', options: [{ value: 'primary', label: 'Primary' }, { value: 'success', label: 'Success' }, { value: 'warning', label: 'Warning' }, { value: 'error', label: 'Error' }] }, { type: 'segmented', key: 'size', label: 'Size', options: [{ value: 'sm', label: 'SM' }, { value: 'md', label: 'MD' }, { value: 'lg', label: 'LG' }] }, { type: 'text', key: 'label', label: 'Label' }, { type: 'switch', key: 'showLabel', label: 'Show label and value' }, { type: 'switch', key: 'indeterminate', label: 'Indeterminate' }],
    defaults: { value: 64, tone: 'primary', size: 'md', label: 'Uploading assets', showLabel: true, indeterminate: false }, variantKey: 'tone', sizes: [{ value: 'sm', label: 'SM', metric: () => '4px track' }, { value: 'md', label: 'MD', metric: () => '8px track' }, { value: 'lg', label: 'LG', metric: () => '12px track' }], states: [], Preview: ProgressPreview,
  },
  {
    id: 'skeleton', name: 'Skeleton', category: 'feedback', description: 'Placeholder shapes while content loads; shimmer stops under reduced motion.',
    tokens: [tok('background.muted', 'Shape fill'), tok('surface.default', 'Shimmer highlight (60% alpha)'), tok('radius.sm', 'Shape radius', 'dimension')],
    options: [{ type: 'range', key: 'lines', label: 'Text lines', min: 1, max: 6 }, { type: 'switch', key: 'avatar', label: 'Avatar' }, { type: 'switch', key: 'heading', label: 'Heading' }],
    defaults: { lines: 3, avatar: true, heading: true }, states: [], Preview: SkeletonPreview,
  },
]
