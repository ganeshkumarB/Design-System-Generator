import { ChevronDown, RotateCcw, TriangleAlert } from 'lucide-react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { ColorSwatch, IconButton } from '../../components/common'
import { counterpartFor, formatRatio, safeRatio } from '../../components/tokens/contrast'
import { resolveTokenValue, semanticColor } from '../../engine/resolve'
import { cx } from '../../utils/format'

/**
 * The fourteen tokens most theme work starts from, under plain names. Each maps to
 * an existing semantic token, so nothing is defined twice: editing here edits the
 * same value the full list and every component read.
 */
export const THEME_ESSENTIALS: { label: string; token: string }[] = [
  { label: 'Background', token: 'background.canvas' },
  { label: 'Surface', token: 'surface.default' },
  { label: 'Elevated surface', token: 'surface.raised' },
  { label: 'Primary text', token: 'text.primary' },
  { label: 'Secondary text', token: 'text.secondary' },
  { label: 'Muted text', token: 'text.tertiary' },
  { label: 'Border', token: 'border.default' },
  { label: 'Primary action', token: 'interactive.primary' },
  { label: 'Hover action', token: 'interactive.primary-hover' },
  { label: 'Focus ring', token: 'focus.ring' },
  { label: 'Success', token: 'feedback.success' },
  { label: 'Warning', token: 'feedback.warning' },
  { label: 'Error', token: 'feedback.error' },
  { label: 'Information', token: 'feedback.info' },
]

export function ThemeEssentials({ ds, theme, generated, onPick, onReset }: {
  ds: DesignSystem
  theme: Theme
  generated: Theme
  onPick: (token: string) => void
  onReset: (token: string) => void
}) {
  const rows = THEME_ESSENTIALS.filter((e) => e.token in theme.semantic)
  const edited = rows.filter((e) => theme.semantic[e.token] !== generated.semantic[e.token]).length
  return (
    <section aria-labelledby="theme-essentials-title" className="rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-2.5">
        <div className="flex items-baseline gap-2">
          <h2 id="theme-essentials-title" className="text-[13px] font-semibold text-ink">Essentials</h2>
          <span className="text-[12px] text-ink-3">The tokens most components read. The full list is below.</span>
        </div>
        {edited > 0 && <span className="rounded-[6px] bg-accent-50 px-2 py-0.5 text-[11px] font-medium text-accent-700">{edited} edited</span>}
      </div>
      <ul className="grid grid-cols-1 md:grid-cols-2">
        {rows.map((e, i) => {
          const value = theme.semantic[e.token]
          const resolved = resolveTokenValue(value, ds.colors)
          const differs = generated.semantic[e.token] !== undefined && value !== generated.semantic[e.token]
          const cp = counterpartFor(e.token)
          const cpHex = theme.semantic[cp.token] ? semanticColor(ds, cp.token, theme.id) : null
          const ratio = cpHex ? safeRatio(resolved, cpHex) : null
          const fails = ratio !== null && cp.min > 0 && ratio < cp.min
          return (
            <li key={e.token} className={cx('flex items-center gap-2 border-b border-line px-4 py-2 last:border-b-0', i % 2 === 0 && 'md:border-r', rows.length % 2 === 0 && 'md:[&:nth-last-child(2)]:border-b-0')}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-ink">{e.label}</p>
                <p className="truncate font-mono text-[11.5px] text-ink-3" title={e.token}>{e.token}</p>
              </div>
              {fails && (
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-red-700" title={`${formatRatio(ratio)} against ${cp.token}; needs ${cp.min}:1`}>
                  <TriangleAlert size={12} aria-hidden />{formatRatio(ratio)}
                </span>
              )}
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`Change ${e.label} (${e.token}), currently ${value}`}
                onClick={() => onPick(e.token)}
                className="inline-flex h-8 w-[140px] shrink-0 items-center gap-2 rounded-control border border-line bg-surface px-2 text-left shadow-xs transition-colors hover:border-line-strong hover:bg-slate-50"
              >
                <ColorSwatch color={resolved} size={16} rounded={4} />
                <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-ink">{value}</span>
                <ChevronDown size={13} aria-hidden className="shrink-0 text-ink-3" />
              </button>
              <span className="w-7 shrink-0">
                {differs && (
                  <IconButton label={`Reset ${e.label} to generated value ${generated.semantic[e.token]}`} size="sm" onClick={() => onReset(e.token)}>
                    <RotateCcw size={13} />
                  </IconButton>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
