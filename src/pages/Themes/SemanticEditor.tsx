import { ChevronDown, RotateCcw, TriangleAlert } from 'lucide-react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { resolveTokenValue, semanticColor } from '../../engine/resolve'
import { Button, ColorSwatch, IconButton } from '../../components/common'
import { counterpartFor, formatRatio, safeRatio } from '../../components/tokens/contrast'
import { cx } from '../../utils/format'
import { groupTokens, tokenLabel, tokenRowId, type GroupedTokens } from './themeUtils'

export interface SemanticEditorProps {
  ds: DesignSystem
  theme: Theme
  generated: Theme
  openGroups: ReadonlySet<string>
  onToggleGroup: (id: string) => void
  onPick: (token: string) => void
  onReset: (token: string) => void
  onResetGroup: (group: GroupedTokens) => void
  highlight: string | null
}

export function SemanticEditor({ ds, theme, generated, openGroups, onToggleGroup, onPick, onReset, onResetGroup, highlight }: SemanticEditorProps) {
  const groups = groupTokens(theme)
  return (
    <div className="flex flex-col gap-3">
      {groups.map((group) => {
        const open = openGroups.has(group.id)
        const changed = group.tokens.filter((t) => theme.semantic[t.name] !== generated.semantic[t.name]).length
        const panelId = `group-panel-${group.id}`
        return (
          <section key={group.id} className="rounded-card border border-line bg-surface shadow-card">
            <div className="flex items-center gap-2 px-3 py-2">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => onToggleGroup(group.id)}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-[6px] px-1 py-1 text-left hover:bg-slate-50"
              >
                <ChevronDown size={15} aria-hidden className={cx('shrink-0 text-ink-3 transition-transform duration-150', !open && '-rotate-90')} />
                <span className="text-[13.5px] font-semibold text-ink">{group.name}</span>
                <span className="text-[12px] tabular text-ink-3">{group.tokens.length}</span>
                {changed > 0 && <span className="rounded-[6px] bg-accent-50 px-1.5 text-[11px] font-medium text-accent-700">{changed} edited</span>}
              </button>
              {changed > 0 && group.id !== 'custom' && (
                <Button size="xs" variant="ghost" icon={<RotateCcw size={12} />} onClick={() => onResetGroup(group)}>Reset group</Button>
              )}
            </div>
            {open && (
              <ul id={panelId} className="border-t border-line">
                {group.tokens.map((t) => (
                  <TokenRow
                    key={t.name}
                    ds={ds}
                    theme={theme}
                    name={t.name}
                    description={t.description}
                    generatedValue={generated.semantic[t.name]}
                    onPick={onPick}
                    onReset={onReset}
                    highlighted={highlight === t.name}
                  />
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

function TokenRow({ ds, theme, name, description, generatedValue, onPick, onReset, highlighted }: {
  ds: DesignSystem
  theme: Theme
  name: string
  description: string
  generatedValue: string | undefined
  onPick: (token: string) => void
  onReset: (token: string) => void
  highlighted: boolean
}) {
  const value = theme.semantic[name] ?? ''
  const resolved = resolveTokenValue(value, ds.colors)
  const differs = generatedValue !== undefined && value !== generatedValue
  const cp = counterpartFor(name)
  const cpHex = theme.semantic[cp.token] ? semanticColor(ds, cp.token, theme.id) : null
  const ratio = cpHex ? safeRatio(resolved, cpHex) : null
  const fails = ratio !== null && cp.min > 0 && ratio < cp.min

  return (
    <li
      id={tokenRowId(name)}
      className={cx('flex items-center gap-3 border-b border-line px-4 py-2 last:border-b-0 motion-safe:transition-colors motion-safe:duration-300', highlighted && 'bg-accent-50')}
    >
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[13px] font-medium text-ink">{tokenLabel(name)}</span>
          <span className="hidden truncate font-mono text-[11px] text-ink-3 sm:inline" title="Token name in code">{name}</span>
        </p>
        <p className="truncate text-[12px] text-ink-3" title={description}>{description}</p>
      </div>
      {fails && (
        <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-medium text-red-700" title={`${formatRatio(ratio)} against ${cp.token}; needs ${cp.min}:1`}>
          <TriangleAlert size={12} aria-hidden />
          {formatRatio(ratio)}
        </span>
      )}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Change ${name}, currently ${value}`}
        onClick={() => onPick(name)}
        className="inline-flex h-8 w-[168px] shrink-0 items-center gap-2 rounded-control border border-line bg-surface px-2 text-left shadow-xs transition-colors hover:border-line-strong hover:bg-slate-50"
      >
        <ColorSwatch color={resolved} size={16} rounded={4} />
        <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink">{value || '—'}</span>
        <ChevronDown size={13} aria-hidden className="shrink-0 text-ink-3" />
      </button>
      <span className="w-7 shrink-0">
        {differs && (
          <IconButton label={`Reset ${name} to generated value ${generatedValue}`} size="sm" onClick={() => onReset(name)}>
            <RotateCcw size={13} />
          </IconButton>
        )}
      </span>
    </li>
  )
}
