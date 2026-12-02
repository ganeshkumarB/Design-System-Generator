import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { SHADE_KEYS, type ColorFamily, type DesignSystem, type ShadeKey } from '../../types/designSystem'
import { usagesOfShade } from '../../engine/resolve'
import { ColorSwatch } from '../../components/common'
import { cx } from '../../utils/format'

/** Collapsible list of the semantic tokens the active theme resolves to each shade of a family */
export function UsageFooter({ ds, family }: { ds: DesignSystem; family: ColorFamily }) {
  const [open, setOpen] = useState(false)
  const theme = ds.themes.find((t) => t.id === ds.activeThemeId) ?? ds.themes[0]
  const groups = useMemo(
    () => SHADE_KEYS.map((k) => ({ shade: k as ShadeKey, tokens: usagesOfShade(ds, family.id, k, theme.id) })).filter((g) => g.tokens.length > 0),
    [ds, family.id, theme.id],
  )
  const total = groups.reduce((n, g) => n + g.tokens.length, 0)
  const panelId = `usage-${family.id}`

  return (
    <div className="border-t border-line">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex h-9 w-full items-center justify-between gap-3 px-5 text-left text-[12.5px] text-ink-2 transition-colors hover:bg-slate-50 hover:text-ink"
      >
        <span>
          Used by the {theme.name} theme
          <span className="ml-1.5 tabular text-ink-3">{total === 0 ? '· none' : `· ${total} token${total === 1 ? '' : 's'}`}</span>
        </span>
        <ChevronDown size={14} aria-hidden className={cx('text-ink-3 transition-transform duration-150', open && 'rotate-180')} />
      </button>
      {open && (
        <div id={panelId} className="border-t border-line px-5 py-3">
          {groups.length === 0 ? (
            <p className="text-[12.5px] text-ink-3">Not referenced by semantic tokens.</p>
          ) : (
            <dl className="flex flex-col gap-2">
              {groups.map((g) => (
                <div key={g.shade} className="flex items-start gap-3">
                  <dt className="flex w-16 shrink-0 items-center gap-2 pt-0.5 font-mono text-[12px] text-ink-2">
                    <ColorSwatch color={family.scale[g.shade]} size={14} />
                    {g.shade}
                  </dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {g.tokens.map((t) => (
                      <span key={t} className="inline-flex h-6 items-center rounded-full border border-line bg-slate-50 px-2 font-mono text-[11.5px] text-ink-2">{t}</span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
  )
}
