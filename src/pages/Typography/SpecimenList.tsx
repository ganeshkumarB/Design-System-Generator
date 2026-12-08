import { useRef, type KeyboardEvent } from 'react'
import { AlertTriangle } from 'lucide-react'
import type { DesignSystem } from '../../types/designSystem'
import type { TypeIssue } from '../../engine/typeScale'
import { isOverridden, lineHeightPx, mobileSize } from '../../engine/typeScale'
import { Badge, DsPreview } from '../../components/common'
import { textStyleCss } from './typeCss'
import { cx } from '../../utils/format'

const SAMPLE: Record<string, string> = {
  display: 'Revenue up 18% this quarter',
  h1: 'Quarterly revenue by region',
  h2: 'Pipeline health',
  h3: 'Open opportunities',
  h4: 'Filters applied',
  'body-lg': 'The dashboard refreshes every fifteen minutes and highlights accounts that changed stage.',
  body: 'Forecast totals combine weighted pipeline with closed revenue. Hover a bar to compare it with last year.',
  'body-sm': 'Figures in USD, converted at the monthly average rate.',
  caption: 'Last updated 4 minutes ago · 212 accounts',
  label: 'Account owner',
}


/**
 * The specimen is the editor: each row is the style drawn at its real size, and selecting one opens it in the inspector.
 * A listbox, so arrow keys move between styles and Escape goes back to the system settings.
 */
export function SpecimenList({ ds, selected, onSelect, issues }: {
  ds: DesignSystem
  selected: string | null
  onSelect: (id: string | null) => void
  issues: TypeIssue[]
}) {
  const t = ds.typography
  const refs = useRef<Record<string, HTMLLIElement | null>>({})
  const focusable = selected ?? t.styles[0]?.id

  const move = (id: string) => { onSelect(id); refs.current[id]?.focus() }
  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const i = t.styles.findIndex((s) => s.id === (selected ?? (document.activeElement as HTMLElement)?.dataset.style))
    if (e.key === 'ArrowDown') { e.preventDefault(); move(t.styles[Math.min(t.styles.length - 1, i + 1)].id) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(t.styles[Math.max(0, i - 1)].id) }
    else if (e.key === 'Home') { e.preventDefault(); move(t.styles[0].id) }
    else if (e.key === 'End') { e.preventDefault(); move(t.styles[t.styles.length - 1].id) }
    else if (e.key === 'Escape' && selected) { e.preventDefault(); onSelect(null) }
  }

  return (
    <DsPreview ds={ds} bare className="overflow-hidden rounded-card border border-line bg-surface">
      <ul role="listbox" aria-label="Type styles" onKeyDown={onKeyDown} className="divide-y divide-line">
        {t.styles.map((s) => {
          const own = issues.filter((i) => i.styleId === s.id)
          const overridden = isOverridden(s, 'fontSize') || isOverridden(s, 'lineHeight')
          const mobile = mobileSize(t, s)
          const isSel = selected === s.id
          return (
            <li
              key={s.id}
              ref={(el) => { refs.current[s.id] = el }}
              role="option"
              aria-selected={isSel}
              data-style={s.id}
              tabIndex={s.id === focusable ? 0 : -1}
              aria-label={`${s.name}, ${s.fontSize} on ${lineHeightPx(s)} pixels, weight ${s.fontWeight}${overridden ? ', overridden' : ''}${own.length ? `, ${own.length} issue${own.length === 1 ? '' : 's'}` : ''}`}
              onClick={() => onSelect(isSel ? null : s.id)}
              className={cx(
                'grid cursor-pointer grid-cols-1 gap-x-5 gap-y-1.5 px-4 py-3.5 outline-none transition-colors @min-[560px]:grid-cols-[150px_minmax(0,1fr)]',
                'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-500',
                isSel ? 'bg-slate-50 shadow-[inset_3px_0_0_var(--color-accent-600)]' : 'hover:bg-slate-50/60',
              )}
            >
              <div className="flex min-w-0 flex-col gap-1 font-sans">
                <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
                  {s.name}
                  {own.length > 0 && <AlertTriangle size={13} aria-hidden className="shrink-0 text-amber-600" />}
                </span>
                <span className="tabular text-[11.5px] text-ink-3">
                  {s.fontSize}/{lineHeightPx(s)} · {s.fontWeight}{mobile ? ` · ${mobile} mobile` : ''}
                </span>
                {overridden && <Badge tone="warning" className="w-fit">Override</Badge>}
              </div>
              <p className="m-0 min-w-0 truncate" style={{ ...textStyleCss(ds, s), color: 'var(--ds-color-text-primary)' }}>{SAMPLE[s.id] ?? s.name}</p>
            </li>
          )
        })}
      </ul>
    </DsPreview>
  )
}
