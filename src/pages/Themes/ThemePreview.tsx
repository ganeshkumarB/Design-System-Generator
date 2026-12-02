import { CircleAlert, CircleCheck, Copy, LayoutDashboard, Pencil, Settings, Trash2, Users } from 'lucide-react'
import type { DesignSystem } from '../../types/designSystem'
import { DsPreview } from '../../components/common'
import { getTheme } from '../../engine/resolve'

/**
 * A mini app screen that exercises most semantic tokens. Everything inside reads
 * `var(--ds-*)` through the preview classes; nothing here names a colour.
 * Rendered as a static picture (role="img") so its demo controls don't enter the tab order.
 */
export function ThemePreview({ ds, themeId, className }: { ds: DesignSystem; themeId: string; className?: string }) {
  const theme = getTheme(ds, themeId)
  const gap = 'var(--ds-gap)'
  return (
    <DsPreview
      ds={ds}
      themeId={themeId}
      role="img"
      aria-label={`Preview of the ${theme.name} theme`}
      className={className}
      style={{ padding: 'var(--ds-spacing-4, 16px)', borderRadius: 'var(--ds-radius-lg)', border: '1px solid var(--ds-color-border-default)' }}
    >
      <div className="grid" style={{ gridTemplateColumns: '128px minmax(0, 1fr)', gap: 'var(--ds-spacing-4, 16px)' }}>
        <nav className="ds-sidenav" style={{ width: 'auto' }} aria-hidden>
          <div className="ds-sidenav__group">Workspace</div>
          <span className="ds-sidenav__item is-active"><LayoutDashboard /> Overview</span>
          <span className="ds-sidenav__item"><Users /> Customers</span>
          <span className="ds-sidenav__item"><Settings /> Settings <span className="ds-badge ds-badge--primary ds-sidenav__badge">3</span></span>
        </nav>

        <div className="flex min-w-0 flex-col" style={{ gap: 'var(--ds-spacing-4, 16px)' }} aria-hidden>
          <header className="flex flex-wrap items-start justify-between" style={{ gap }}>
            <div className="min-w-0">
              <h3 className="ds-h3">Invoices</h3>
              <p className="ds-text-secondary ds-body-sm" style={{ margin: 0 }}>Review and send this month's invoices.</p>
            </div>
            <span className="ds-btn ds-btn--primary ds-btn--sm">New invoice</span>
          </header>

          <div className="ds-card" style={{ overflowX: 'auto' }}>
            <table className="ds-table ds-table--compact" style={{ border: 0, borderRadius: 0 }}>
              <thead>
                <tr><th>Customer</th><th>Status</th><th className="is-num">Amount</th></tr>
              </thead>
              <tbody>
                <tr><td>Northwind</td><td><span className="ds-badge ds-badge--success">Paid</span></td><td className="is-num">1,240.00</td></tr>
                <tr className="is-selected"><td>Acme Ltd</td><td><span className="ds-badge ds-badge--warning">Due</span></td><td className="is-num">860.50</td></tr>
                <tr><td>Globex</td><td><span className="ds-badge ds-badge--error">Overdue</span></td><td className="is-num">312.00</td></tr>
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center" style={{ gap }}>
            <span className="ds-btn ds-btn--primary ds-btn--sm">Primary</span>
            <span className="ds-btn ds-btn--secondary ds-btn--sm">Secondary</span>
            <span className="ds-btn ds-btn--ghost ds-btn--sm">Ghost</span>
            <span className="ds-btn ds-btn--destructive ds-btn--sm">Delete</span>
            <span className="ds-btn ds-btn--secondary ds-btn--sm is-disabled">Disabled</span>
          </div>

          <div className="grid grid-cols-2" style={{ gap }}>
            <div className="ds-field">
              <span className="ds-label">Email</span>
              <input className="ds-input ds-input--sm" defaultValue="ana@northwind.co" readOnly tabIndex={-1} />
              <span className="ds-field__hint">We never share this.</span>
            </div>
            <div className="ds-field">
              <span className="ds-label">Amount</span>
              <input className="ds-input ds-input--sm is-error" defaultValue="-20" readOnly tabIndex={-1} aria-invalid="true" />
              <span className="ds-field__error">Must be greater than zero.</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center" style={{ gap }}>
            <span className="ds-badge ds-badge--neutral">Draft</span>
            <span className="ds-badge ds-badge--primary">Selected</span>
            <span className="ds-badge ds-badge--info">Synced</span>
            <span className="ds-badge ds-badge--success">Paid</span>
            <span className="ds-badge ds-badge--warning">Due</span>
            <span className="ds-badge ds-badge--error">Overdue</span>
          </div>

          <div className="flex flex-col" style={{ gap }}>
            <div className="ds-alert ds-alert--success ds-alert--inline"><CircleCheck /><span className="ds-alert__body"><span className="ds-alert__title">Sent.</span> 12 invoices were delivered.</span></div>
            <div className="ds-alert ds-alert--error ds-alert--inline"><CircleAlert /><span className="ds-alert__body"><span className="ds-alert__title">Payment failed.</span> Card declined; try another method.</span></div>
          </div>

          <div>
            <div className="flex items-center justify-between ds-caption" style={{ marginBottom: 6 }}><span>Month-end close</span><span>62%</span></div>
            <div className="ds-progress ds-progress--sm"><div className="ds-progress__bar" style={{ width: '62%' }} /></div>
          </div>

          <div className="ds-backdrop" style={{ padding: 16 }}>
            <div className="ds-dialog" style={{ width: '100%' }}>
              <div className="ds-dialog__header" style={{ paddingTop: 14 }}><p className="ds-h4">Send 12 invoices?</p></div>
              <div className="ds-dialog__body" style={{ paddingBottom: 12 }}>Customers are emailed immediately. You can void an invoice afterwards.</div>
              <div className="ds-dialog__footer" style={{ paddingTop: 10, paddingBottom: 10 }}>
                <span className="ds-btn ds-btn--secondary ds-btn--sm">Cancel</span>
                <span className="ds-btn ds-btn--primary ds-btn--sm">Send</span>
              </div>
            </div>
          </div>

          <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto', gap, alignItems: 'start' }}>
            <div className="ds-toast ds-toast--success" style={{ width: '100%' }}>
              <CircleCheck />
              <span><span className="ds-toast__title">Saved</span><br /><span className="ds-toast__body">Theme changes are stored locally.</span></span>
              <span className="ds-toast__action">Undo</span>
            </div>
            <div className="ds-menu" style={{ width: 156 }}>
              <span className="ds-menu__item"><Pencil /> Rename</span>
              <span className="ds-menu__item is-hover"><Copy /> Duplicate</span>
              <span className="ds-menu__separator" />
              <span className="ds-menu__item ds-menu__item--danger"><Trash2 /> Delete</span>
            </div>
          </div>
        </div>
      </div>
    </DsPreview>
  )
}
