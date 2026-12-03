import { useCallback, useMemo, useState } from 'react'
import { ChevronDown, ExternalLink, RotateCcw, TriangleAlert } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { Button, Card, ColorSwatch, IconButton } from '../../components/common'
import type { ComponentDef } from '../../components/ui-library'
import { TokenValuePicker, type PickerCounterpart } from '../../components/tokens/TokenValuePicker'
import { counterpartFor, formatRatio, safeRatio } from '../../components/tokens/contrast'
import { isReference, resolveTokenValue, semanticColor } from '../../engine/resolve'
import { SEMANTIC_TOKEN_DEFS } from '../../engine/themes'
import { useDesignSystem } from '../../store/designSystemStore'
import { generatedFor } from '../Themes/themeUtils'
import { cx } from '../../utils/format'

interface Row { token: string; usedFor: string[] }

/**
 * The semantic colour tokens one component reads, editable in place. Edits go to
 * the active theme through the store, so every component that shares the token follows.
 */
export function ColorTokensPanel({ def, onNavigate }: { def: ComponentDef; onNavigate: (id: RouteId) => void }) {
  const { active, activeTheme, updateActive } = useDesignSystem()
  const [picking, setPicking] = useState<string | null>(null)
  const generated = useMemo(() => generatedFor(active, activeTheme), [active, activeTheme])

  const rows = useMemo<Row[]>(() => {
    const map = new Map<string, Row>()
    for (const u of def.tokens) {
      if (u.kind !== 'color' || isReference(u.token)) continue
      if (!(u.token in activeTheme.semantic)) continue
      const row = map.get(u.token) ?? { token: u.token, usedFor: [] }
      row.usedFor.push(u.usedFor)
      map.set(u.token, row)
    }
    return [...map.values()]
  }, [def, activeTheme.semantic])

  const edited = rows.filter((r) => activeTheme.semantic[r.token] !== generated.semantic[r.token]).length

  const setToken = useCallback((name: string, value: string) => {
    updateActive((ds) => ({ ...ds, themes: ds.themes.map((t) => (t.id === ds.activeThemeId ? { ...t, semantic: { ...t.semantic, [name]: value } } : t)) }))
  }, [updateActive])

  const resetToken = useCallback((name: string) => {
    updateActive((ds) => {
      const theme = ds.themes.find((t) => t.id === ds.activeThemeId) ?? ds.themes[0]
      const gen = generatedFor(ds, theme).semantic[name]
      if (gen === undefined) return ds
      return { ...ds, themes: ds.themes.map((t) => (t.id === theme.id ? { ...t, semantic: { ...t.semantic, [name]: gen } } : t)) }
    })
  }, [updateActive])

  const pickerDef = picking ? SEMANTIC_TOKEN_DEFS.find((d) => d.name === picking) : undefined
  const counterpart: PickerCounterpart | null = useMemo(() => {
    if (!picking) return null
    const cp = counterpartFor(picking)
    if (activeTheme.semantic[cp.token] === undefined) return null
    return { token: cp.token, hex: semanticColor(active, cp.token, activeTheme.id), min: cp.min }
  }, [picking, active, activeTheme])

  return (
    <Card
      title="Colours"
      description={<>Semantic tokens this component reads in the <span className="font-medium text-ink-2">{activeTheme.name}</span> theme. A change here updates every component that shares the token.</>}
      actions={edited > 0 ? <span className="rounded-[6px] bg-accent-50 px-2 py-0.5 text-[11.5px] font-medium text-accent-700">{edited} edited</span> : undefined}
      padded={false}
    >
      {rows.length === 0 ? (
        <p className="px-4 py-5 text-[12.5px] text-ink-3">This component reads no semantic colours of its own.</p>
      ) : (
        <ul>
          {rows.map((r) => {
            const value = activeTheme.semantic[r.token]
            const resolved = resolveTokenValue(value, active.colors)
            const differs = generated.semantic[r.token] !== undefined && value !== generated.semantic[r.token]
            const cp = counterpartFor(r.token)
            const cpHex = activeTheme.semantic[cp.token] ? semanticColor(active, cp.token, activeTheme.id) : null
            const ratio = cpHex ? safeRatio(resolved, cpHex) : null
            const fails = ratio !== null && cp.min > 0 && ratio < cp.min
            return (
              <li key={r.token} className="flex flex-col gap-1.5 border-b border-line px-4 py-2.5 last:border-b-0">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium text-ink" title={r.usedFor.join(', ')}>{r.usedFor.join(', ')}</p>
                    <p className="truncate font-mono text-[11.5px] text-ink-3">{r.token}</p>
                  </div>
                  {fails && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-red-700" title={`${formatRatio(ratio)} against ${cp.token}; needs ${cp.min}:1`}>
                      <TriangleAlert size={12} aria-hidden />{formatRatio(ratio)}
                    </span>
                  )}
                  {differs && (
                    <IconButton label={`Reset ${r.token} to generated value ${generated.semantic[r.token]}`} size="sm" onClick={() => resetToken(r.token)}>
                      <RotateCcw size={13} />
                    </IconButton>
                  )}
                </div>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={`Change ${r.token}, currently ${value}`}
                  onClick={() => setPicking(r.token)}
                  className={cx('inline-flex h-8 w-full items-center gap-2 rounded-control border border-line bg-surface px-2 text-left shadow-xs transition-colors hover:border-line-strong hover:bg-slate-50')}
                >
                  <ColorSwatch color={resolved} size={16} rounded={4} />
                  <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-ink">{value}</span>
                  <span className="shrink-0 font-mono text-[11px] uppercase text-ink-4">{resolved}</span>
                  <ChevronDown size={13} aria-hidden className="shrink-0 text-ink-3" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="border-t border-line px-4 py-2.5">
        <Button size="xs" variant="ghost" iconRight={<ExternalLink size={12} />} onClick={() => onNavigate('themes')}>All tokens in Theme Builder</Button>
      </div>

      {picking && (
        <TokenValuePicker
          open
          onClose={() => setPicking(null)}
          tokenName={picking}
          description={pickerDef?.description}
          value={activeTheme.semantic[picking] ?? ''}
          colors={active.colors}
          counterpart={counterpart}
          onChange={(v) => setToken(picking, v)}
        />
      )}
    </Card>
  )
}
