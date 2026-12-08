import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import type { DesignSystem } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { semanticColor } from '../../engine/resolve'
import { Card, ColorSwatch, DsPreview, SegmentedControl } from '../../components/common'

const LEGEND: { element: string; tokens: string[] }[] = [
  { element: 'Canvas', tokens: ['background.canvas'] },
  { element: 'Card', tokens: ['surface.default', 'border.default'] },
  { element: 'Heading', tokens: ['text.primary'] },
  { element: 'Supporting text', tokens: ['text.secondary'] },
  { element: 'Link', tokens: ['text.link'] },
  { element: 'Primary button', tokens: ['interactive.primary', 'text.on-primary'] },
  { element: 'Secondary button', tokens: ['surface.default', 'border.default', 'text.primary'] },
  { element: 'Ghost button', tokens: ['text.secondary'] },
  { element: 'Success alert', tokens: ['feedback.success-bg', 'feedback.success-border', 'feedback.success'] },
  { element: 'Warning alert', tokens: ['feedback.warning-bg', 'feedback.warning-border', 'feedback.warning'] },
  { element: 'Error alert', tokens: ['feedback.error-bg', 'feedback.error-border', 'feedback.error'] },
  { element: 'Info alert', tokens: ['feedback.info-bg', 'feedback.info-border', 'feedback.info'] },
  { element: 'Focus ring', tokens: ['focus.ring', 'focus.ring-offset'] },
]

/** A small composition that exercises the semantic groups, with a legend that names the token behind each element */
export function SemanticUsagePreview({ ds }: { ds: DesignSystem }) {
  const { activeTheme, setActiveTheme } = useDesignSystem()
  return (
    <Card
      padded={false}
      title={`Semantic usage · ${activeTheme.name}`}
      description="How the palette lands once it is mapped through semantic tokens. Tab into the buttons to see the focus ring."
      actions={
        <SegmentedControl
          size="sm"
          ariaLabel="Preview theme"
          value={activeTheme.id}
          onChange={setActiveTheme}
          options={ds.themes.map((t) => ({ value: t.id, label: t.name }))}
        />
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <DsPreview ds={ds} pinned className="p-6 lg:rounded-bl-card">
          <div className="ds-card" style={{ maxWidth: 520 }}>
            <div className="ds-card__header">
              <div>
                <h3 className="ds-h4">Billing settings</h3>
                <p className="ds-body-sm ds-text-secondary" style={{ margin: '4px 0 0' }}>
                  Invoices are sent on the first of each month. <a href="#/colors" className="ds-link" onClick={(e) => e.preventDefault()}>Change the billing contact</a>
                </p>
              </div>
            </div>
            <div className="ds-card__body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="ds-alert ds-alert--success"><CheckCircle2 aria-hidden /><div><div className="ds-alert__title">Payment received</div><div className="ds-alert__body">Invoice #4821 was settled in full.</div></div></div>
              <div className="ds-alert ds-alert--warning"><AlertTriangle aria-hidden /><div><div className="ds-alert__title">Card expires soon</div><div className="ds-alert__body">Update the card ending 4242 before 30 June.</div></div></div>
              <div className="ds-alert ds-alert--error"><XCircle aria-hidden /><div><div className="ds-alert__title">Payment failed</div><div className="ds-alert__body">The bank declined the last attempt.</div></div></div>
              <div className="ds-alert ds-alert--info"><Info aria-hidden /><div><div className="ds-alert__title">Tax ID verified</div><div className="ds-alert__body">VAT will be itemised on future invoices.</div></div></div>
            </div>
            <div className="ds-card__footer">
              <button type="button" className="ds-btn ds-btn--ghost">Cancel</button>
              <button type="button" className="ds-btn ds-btn--secondary">Download invoice</button>
              <button type="button" className="ds-btn ds-btn--primary">Save changes</button>
            </div>
          </div>
        </DsPreview>
        <div className="border-t border-line p-5 lg:border-l lg:border-t-0">
          <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">Legend</h3>
          <dl className="flex flex-col divide-y divide-line">
            {LEGEND.map((row) => (
              <div key={row.element} className="flex items-start justify-between gap-3 py-1.5 text-[12.5px]">
                <dt className="shrink-0 text-ink-2">{row.element}</dt>
                <dd className="flex flex-wrap justify-end gap-x-2 gap-y-1">
                  {row.tokens.map((t) => (
                    <span key={t} className="inline-flex items-center gap-1 font-mono text-[11.5px] text-ink" title={`${t} = ${activeTheme.semantic[t] ?? 'unset'}`}>
                      <ColorSwatch color={semanticColor(ds, t)} size={11} rounded={3} />
                      {t}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Card>
  )
}
