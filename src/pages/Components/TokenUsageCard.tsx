import { useMemo } from 'react'
import { Card, ColorSwatch, CopyButton, DsPreview, useDsStyle } from '../../components/common'
import type { ComponentDef, TokenUsage } from '../../components/ui-library'
import { isReference, resolveTokenValue, semanticColor } from '../../engine/resolve'
import { useDesignSystem } from '../../store/designSystemStore'
import type { DesignSystem } from '../../types/designSystem'

interface Row { usage: TokenUsage; cssVar: string; value: string }

function resolveUsage(usage: TokenUsage, ds: DesignSystem, vars: Record<string, string>): Row {
  const slug = usage.token.replace(/\./g, '-')
  if (usage.kind === 'color') {
    const value = isReference(usage.token) ? resolveTokenValue(usage.token, ds.colors) : semanticColor(ds, usage.token)
    return { usage, cssVar: `--color-${slug}`, value }
  }
  return { usage, cssVar: `--${slug}`, value: vars[`--ds-${slug}`] ?? '' }
}

function ValueCell({ row }: { row: Row }) {
  const { usage, value } = row
  if (!value) return <span className="text-[12px] text-red-600">Not defined in this system</span>
  if (usage.kind === 'color') return <span className="flex items-center gap-2"><ColorSwatch color={value} size={16} /><span className="font-mono text-[12px] uppercase text-ink">{value}</span></span>
  if (usage.kind === 'shadow') return <span className="flex items-center gap-2.5"><span aria-hidden className="inline-block h-5 w-7 shrink-0 rounded-[4px]" style={{ background: 'var(--ds-color-surface-default)', boxShadow: value }} /><span className="truncate font-mono text-[12px] text-ink" title={value}>{value}</span></span>
  if (usage.kind === 'font') return <span className="truncate text-[13px] text-ink" style={{ fontFamily: value }} title={value}>{value.split(',')[0].replace(/"/g, '')}</span>
  return <span className="font-mono text-[12px] text-ink">{value}</span>
}

export function TokenUsageCard({ def }: { def: ComponentDef }) {
  const { active, activeTheme } = useDesignSystem()
  const vars = useDsStyle(active) as Record<string, string>
  const rows = useMemo(() => def.tokens.map((u) => resolveUsage(u, active, vars)), [def, active, vars])

  return (
    <Card title="Token usage" description={`Semantic tokens this component reads, resolved for the ${activeTheme.name} theme.`} padded={false}>
      <DsPreview ds={active} bare className="!bg-transparent">
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-[12.5px]">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">
                <th scope="col" className="border-b border-line px-5 py-2.5 font-semibold">Token</th>
                <th scope="col" className="border-b border-line px-3 py-2.5 font-semibold">Used for</th>
                <th scope="col" className="border-b border-line px-3 py-2.5 font-semibold">Value</th>
                <th scope="col" className="border-b border-line px-3 py-2.5 pr-5 font-semibold">CSS variable</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.usage.token + row.usage.usedFor} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap border-b border-line px-5 py-2 font-mono text-[12px] text-ink">{row.usage.token}</td>
                  <td className="w-full border-b border-line px-3 py-2 text-ink-2">{row.usage.usedFor}</td>
                  <td className="max-w-[260px] border-b border-line px-3 py-2"><ValueCell row={row} /></td>
                  <td className="whitespace-nowrap border-b border-line px-3 py-2 pr-5">
                    <span className="flex items-center justify-between gap-2">
                      <code className="font-mono text-[12px] text-ink-2">{row.cssVar}</code>
                      <CopyButton compact size="xs" value={`var(${row.cssVar})`} label={`Copy var(${row.cssVar})`} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DsPreview>
    </Card>
  )
}
