import { useMemo } from 'react'
import type { DesignSystem, TypeStyle } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { buildTokenIndex } from '../../engine/tokenModel'
import { CopyButton, DsPreview } from '../../components/common'
import { textStyleCss } from './typeCss'

/* ---------- In context: a sample page that matches the product type ---------- */

const ARTICLE_TYPES = new Set(['media', 'education'])

export function InContext({ ds }: { ds: DesignSystem }) {
  const by = (id: string) => ds.typography.styles.find((s) => s.id === id)
  const css = (id: string) => { const s = by(id); return s ? textStyleCss(ds, s) : {} }
  const color = (token: 'primary' | 'secondary' | 'tertiary') => ({ color: `var(--ds-color-text-${token})` })
  const article = ARTICLE_TYPES.has(ds.input.category)

  return (
    <DsPreview ds={ds} className="rounded-card border border-line p-5 sm:p-7">
      {article ? (
        <article className="mx-auto flex max-w-[640px] flex-col gap-4">
          <p style={{ ...css('label'), ...color('secondary'), margin: 0 }}>Field notes · 6 min read</p>
          <h1 style={{ ...css('display'), ...color('primary'), margin: 0 }}>How cities learned to listen to their rivers</h1>
          <p style={{ ...css('body-lg'), ...color('secondary'), margin: 0 }}>Flood maps used to be drawn once a decade. Now sensors redraw them every hour, and planners are changing how they build.</p>
          <h2 style={{ ...css('h2'), ...color('primary'), margin: '8px 0 0' }}>The data arrives first</h2>
          <p style={{ ...css('body'), ...color('primary'), margin: 0 }}>A network of low-cost gauges along the river reports water level every five minutes. When a reading jumps, the model reruns and the city's map changes before the water does, which gives crews an hour they never had.</p>
          <h3 style={{ ...css('h3'), ...color('primary'), margin: '4px 0 0' }}>What changed on the ground</h3>
          <p style={{ ...css('body'), ...color('primary'), margin: 0 }}>Three neighbourhoods moved their pumps uphill. Two schools now close on a forecast rather than a phone call.</p>
          <p style={{ ...css('caption'), ...color('tertiary'), margin: 0 }}>Photo: the north embankment after the spring surge.</p>
        </article>
      ) : (
        <div className="@container flex flex-col gap-5">
          <div>
            <p style={{ ...css('caption'), ...color('tertiary'), margin: 0 }}>Workspace · Billing</p>
            <h1 style={{ ...css('h1'), ...color('primary'), margin: '2px 0 0' }}>Invoices</h1>
            <p style={{ ...css('body'), ...color('secondary'), margin: '4px 0 0' }}>Review, approve and export invoices for the current period.</p>
          </div>
          <div className="grid gap-5 @min-[680px]:grid-cols-[minmax(0,1fr)_240px]">
            <div className="overflow-x-auto">
              <table className="ds-table" style={{ fontVariantNumeric: 'tabular-nums' }}>
                <thead><tr>{['Customer', 'Status', 'Due', 'Amount'].map((h) => <th key={h} style={{ ...css('label'), textAlign: h === 'Amount' ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
                <tbody>
                  {[['Northwind Traders', 'Paid', '12 Mar', '$4,280.00'], ['Acme Logistics', 'Overdue', '03 Mar', '$1,915.50'], ['Globex', 'Draft', '28 Mar', '$12,040.00']].map((r) => (
                    <tr key={r[0]}>
                      {r.map((c, i) => <td key={i} style={{ ...css(i === 0 ? 'body' : 'body-sm'), textAlign: i === 3 ? 'right' : 'left' }}>{c}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()} aria-label="Sample form">
              <h2 style={{ ...css('h4'), ...color('primary'), margin: 0 }}>Payment reminder</h2>
              <label className="ds-field">
                <span style={{ ...css('label'), ...color('secondary') }}>Send to</span>
                <input className="ds-input" defaultValue="billing@acme.example" tabIndex={-1} style={css('body')} />
              </label>
              <p style={{ ...css('caption'), ...color('tertiary'), margin: 0 }}>Reminders go out at 9:00 in the customer's time zone.</p>
              <button type="button" className="ds-btn ds-btn--primary" tabIndex={-1} style={{ ...css('label'), alignSelf: 'flex-start' }}>Send reminder</button>
            </form>
          </div>
        </div>
      )}
    </DsPreview>
  )
}

/* ---------- Tokens: the same styles as the tokens engineers use ---------- */

export function TypeTokens({ ds, selected }: { ds: DesignSystem; selected: TypeStyle | null }) {
  const { activeTheme } = useDesignSystem()
  const rows = useMemo(() => buildTokenIndex(ds, activeTheme).filter((e) => e.category === 'Typography'), [ds, activeTheme])
  const shown = selected ? rows.filter((r) => r.path.startsWith(`text.${selected.id}.`)) : rows
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      <table className="w-full text-[12.5px]">
        <caption className="sr-only">Typography tokens{selected ? ` for ${selected.name}` : ''}</caption>
        <thead>
          <tr className="border-b border-line bg-surface-2 text-left text-[11.5px] text-ink-3">
            <th scope="col" className="px-4 py-2 font-medium">Token</th>
            <th scope="col" className="px-4 py-2 font-medium">Value</th>
            <th scope="col" className="w-0 px-4 py-2"><span className="sr-only">Copy</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {shown.map((r) => (
            <tr key={r.path}>
              <td className="px-4 py-1.5 font-mono text-[12px] text-ink">{r.path}</td>
              <td className="max-w-[280px] truncate px-4 py-1.5 font-mono text-[12px] text-ink-2" title={String(r.resolved)}>{String(r.resolved)}</td>
              <td className="px-4 py-1.5"><CopyButton value={`var(${r.cssVar})`} compact label={`Copy ${r.path}`} size="xs" /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
