import type { FlatToken } from '../../types/designSystem'
import { Badge, ColorSwatch, CopyButton } from '../../components/common'
import { isReference } from '../../engine/resolve'

const TYPE_TONE: Record<FlatToken['type'], 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'> = {
  color: 'accent',
  dimension: 'info',
  fontFamily: 'neutral',
  fontWeight: 'neutral',
  number: 'neutral',
  shadow: 'warning',
  typography: 'neutral',
}

export const TYPE_LABEL: Record<FlatToken['type'], string> = {
  color: 'Color',
  dimension: 'Dimension',
  fontFamily: 'Font family',
  fontWeight: 'Font weight',
  number: 'Number',
  shadow: 'Shadow',
  typography: 'Typography',
}

function Resolved({ token }: { token: FlatToken }) {
  switch (token.type) {
    case 'color':
      return (
        <span className="inline-flex items-center gap-2">
          <ColorSwatch color={token.resolved} size={16} rounded={4} />
          <span className="font-mono text-[12px] text-ink">{token.resolved}</span>
        </span>
      )
    case 'shadow':
      return (
        <span className="inline-flex items-center gap-2.5">
          <span aria-hidden className="inline-block h-5 w-8 shrink-0 rounded-[4px] border border-line bg-surface" style={{ boxShadow: token.resolved }} />
          <span className="max-w-[260px] truncate font-mono text-[11.5px] text-ink-2" title={token.resolved}>{token.resolved}</span>
        </span>
      )
    case 'fontFamily':
      return <span className="max-w-[260px] truncate text-[12.5px] text-ink" style={{ fontFamily: token.resolved }} title={token.resolved}>{token.resolved.split(',')[0].replace(/["']/g, '')}</span>
    default:
      return <span className="font-mono text-[12px] tabular text-ink">{token.resolved}</span>
  }
}

export function TokenTable({ tokens }: { tokens: FlatToken[] }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <div className="scrollbar-thin max-h-[calc(100vh-320px)] min-h-[240px] overflow-auto">
        <table className="w-full border-collapse text-[12.5px]">
          <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_var(--color-line)]">
            <tr className="text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">
              <th scope="col" className="h-9 px-4 font-semibold">Token</th>
              <th scope="col" className="h-9 px-3 font-semibold">CSS variable</th>
              <th scope="col" className="h-9 px-3 font-semibold">Value</th>
              <th scope="col" className="h-9 px-3 font-semibold">Resolved</th>
              <th scope="col" className="h-9 px-3 font-semibold">Type</th>
              <th scope="col" className="h-9 px-4 font-semibold">Group</th>
            </tr>
          </thead>
          <tbody>
            {tokens.map((t) => (
              <tr key={`${t.path}-${t.group}`} className="h-9 border-b border-line last:border-b-0 hover:bg-slate-50/70">
                <td className="whitespace-nowrap px-4 font-mono text-[12px] text-ink">{t.path}</td>
                <td className="whitespace-nowrap px-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="font-mono text-[12px] text-ink-2">{t.cssVar}</span>
                    <CopyButton value={`var(${t.cssVar})`} label={`Copy var(${t.cssVar})`} compact size="xs" />
                  </span>
                </td>
                <td className="whitespace-nowrap px-3">
                  {isReference(t.value) ? (
                    <span className="inline-flex h-5 items-center rounded-full border border-accent-200 bg-accent-50 px-2 font-mono text-[11px] text-accent-700" title="References a colour family shade">{t.value}</span>
                  ) : (
                    <span className="inline-block max-w-[220px] truncate align-middle font-mono text-[12px] text-ink-2" title={t.value}>{t.value}</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3"><Resolved token={t} /></td>
                <td className="whitespace-nowrap px-3"><Badge tone={TYPE_TONE[t.type]}>{TYPE_LABEL[t.type]}</Badge></td>
                <td className="whitespace-nowrap px-4 text-[12px] text-ink-3">{t.group}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
