import { RotateCcw, TriangleAlert } from 'lucide-react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { IconButton } from '../../components/common'
import { counterpartFor, formatRatio, safeRatio } from '../../components/tokens/contrast'
import { resolveTokenValue, semanticColor } from '../../engine/resolve'
import { cx } from '../../utils/format'

/**
 * The fourteen tokens most theme work starts from, under plain names and grouped by what they
 * colour. Each maps to an existing semantic token, so nothing is defined twice: editing here edits
 * the same value the full list and every component read.
 */
/** `on`: the token for text drawn on this fill, edited from the same tile */
export const THEME_ROLE_GROUPS: { name: string; roles: { label: string; token: string; on?: string }[] }[] = [
  { name: 'Surfaces', roles: [
    { label: 'Background', token: 'background.canvas' },
    { label: 'Surface', token: 'surface.default' },
    { label: 'Raised', token: 'surface.raised' },
    { label: 'Border', token: 'border.default' },
  ] },
  { name: 'Text', roles: [
    { label: 'Primary', token: 'text.primary' },
    { label: 'Secondary', token: 'text.secondary' },
    { label: 'Muted', token: 'text.tertiary' },
  ] },
  { name: 'Actions', roles: [
    { label: 'Primary', token: 'interactive.primary', on: 'text.on-primary' },
    { label: 'Hover', token: 'interactive.primary-hover' },
    { label: 'Focus ring', token: 'focus.ring' },
  ] },
  { name: 'Status', roles: [
    { label: 'Success', token: 'feedback.success' },
    { label: 'Warning', token: 'feedback.warning' },
    { label: 'Error', token: 'feedback.error', on: 'text.on-error' },
    { label: 'Info', token: 'feedback.info' },
  ] },
]

/** One colour role: the colour itself is the button that changes it */
function RoleTile({ ds, theme, generated, label, token, on, onPick, onReset }: {
  ds: DesignSystem
  theme: Theme
  generated: Theme
  label: string
  token: string
  on?: string
  onPick: (token: string) => void
  onReset: (token: string) => void
}) {
  const value = theme.semantic[token]
  const resolved = resolveTokenValue(value, ds.colors)
  const differs = generated.semantic[token] !== undefined && value !== generated.semantic[token]
  const cp = counterpartFor(token)
  const cpHex = theme.semantic[cp.token] ? semanticColor(ds, cp.token, theme.id) : null
  const ratio = cpHex ? safeRatio(resolved, cpHex) : null
  const fails = ratio !== null && cp.min > 0 && ratio < cp.min
  const onValue = on ? theme.semantic[on] : undefined
  const onHex = onValue ? resolveTokenValue(onValue, ds.colors) : undefined
  const onRatio = onHex ? safeRatio(onHex, resolved) : null
  const onFails = onRatio !== null && onRatio < 4.5
  const onEdited = !!on && generated.semantic[on] !== undefined && onValue !== generated.semantic[on]
  return (
    <li className="group relative min-w-0">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Change ${label} (${token}), currently ${value}${fails ? `, contrast ${formatRatio(ratio)} below ${cp.min}:1` : ''}`}
        title={`${token} · ${value}`}
        onClick={() => onPick(token)}
        className="flex w-full flex-col rounded-[10px] text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2"
      >
        <span aria-hidden className="flex h-12 w-full items-center justify-center rounded-[10px] text-[13px] font-semibold ring-1 ring-inset ring-black/10 transition-transform group-hover:scale-[1.02] motion-reduce:transition-none" style={{ background: resolved, color: onHex }}>
          {onHex ? 'Aa' : null}
        </span>
        <span className="mt-2 flex min-w-0 items-center gap-1 text-[12.5px] font-medium text-ink">
          <span className="truncate">{label}</span>
          {fails && <TriangleAlert size={12} aria-hidden className="shrink-0 text-red-600" />}
          {differs && <span aria-hidden title="Edited" className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-600" />}
        </span>
        <span className={cx('truncate font-mono text-[11px]', fails ? 'text-red-700' : 'text-ink-3')}>{fails ? `${formatRatio(ratio)} contrast` : value}</span>
      </button>
      {on && onValue !== undefined && (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`Change text on ${label} (${on}), currently ${onValue}${onFails ? `, contrast ${formatRatio(onRatio)} below 4.5:1` : ''}`}
          title={`${on} · ${onValue}`}
          onClick={() => onPick(on)}
          className="-ml-1 mt-1 inline-flex h-6 max-w-full items-center gap-1.5 rounded-[6px] px-1 text-[11.5px] text-ink-2 outline-none hover:bg-slate-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500"
        >
          <span aria-hidden className="h-3 w-3 shrink-0 rounded-[3px] ring-1 ring-inset ring-black/15" style={{ background: onHex }} />
          <span className="truncate">Text</span>
          {onFails && <TriangleAlert size={11} aria-hidden className="shrink-0 text-red-600" />}
          {onEdited && <span aria-hidden title="Edited" className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-600" />}
        </button>
      )}
      {differs && (
        <span className="absolute right-1 top-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          <IconButton label={`Reset ${label} to generated value ${generated.semantic[token]}`} size="xs" variant="secondary" onClick={() => onReset(token)}>
            <RotateCcw size={12} />
          </IconButton>
        </span>
      )}
    </li>
  )
}

export function ThemeEssentials({ ds, theme, generated, onPick, onReset }: {
  ds: DesignSystem
  theme: Theme
  generated: Theme
  onPick: (token: string) => void
  onReset: (token: string) => void
}) {
  return (
    <section aria-labelledby="theme-roles-title" className="rounded-card border border-line bg-surface p-5">
      <h2 id="theme-roles-title" className="sr-only">Colour roles</h2>
      <div className="flex flex-col gap-6">
        {THEME_ROLE_GROUPS.map((g) => {
          const roles = g.roles.filter((r) => r.token in theme.semantic)
          if (!roles.length) return null
          return (
            <div key={g.name}>
              <h3 className="mb-2.5 text-[12.5px] font-medium text-ink-3">{g.name}</h3>
              <ul className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
                {roles.map((r) => (
                  <RoleTile key={r.token} ds={ds} theme={theme} generated={generated} label={r.label} token={r.token} on={r.on} onPick={onPick} onReset={onReset} />
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </section>
  )
}
