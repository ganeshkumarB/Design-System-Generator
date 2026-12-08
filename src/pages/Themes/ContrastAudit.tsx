import { useMemo, useState } from 'react'
import { ChevronDown, CircleAlert, CircleCheck } from 'lucide-react'
import type { DesignSystem } from '../../types/designSystem'
import { ColorSwatch } from '../../components/common'
import { auditTheme, formatRatio, ratioLabel } from '../../components/tokens/contrast'
import { cx } from '../../utils/format'

/**
 * Key contrast pairs for the active theme, as one line: whether text stays readable.
 * The pairs open on request, and on their own when one fails. Each pair jumps to the token behind it.
 */
export function ContrastAudit({ ds, themeId, onJump }: { ds: DesignSystem; themeId: string; onJump: (token: string) => void }) {
  const results = useMemo(() => auditTheme(ds, themeId), [ds, themeId])
  const failing = results.filter((r) => !r.passes)
  const [openState, setOpen] = useState(false)
  const open = openState || failing.length > 0
  const Icon = failing.length ? CircleAlert : CircleCheck
  const Summary = failing.length ? 'div' : 'button'

  return (
    <section aria-labelledby="contrast-audit-title" className={cx('rounded-card border bg-surface', failing.length ? 'border-red-200' : 'border-line')}>
      <h2 id="contrast-audit-title" className="sr-only">Contrast</h2>
      {/* With a failure the pairs stay open, so the summary is a plain line rather than a toggle */}
      <Summary
        {...(failing.length ? {} : { type: 'button', 'aria-expanded': open, 'aria-controls': 'contrast-pairs', onClick: () => setOpen((v) => !v) })}
        className={cx('flex w-full items-center gap-2.5 rounded-card px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-500', !failing.length && 'hover:bg-slate-50')}
      >
        <Icon size={17} aria-hidden className={failing.length ? 'text-red-600' : 'text-emerald-600'} />
        <span className="flex-1 text-[13px] font-medium text-ink" aria-live="polite">
          {failing.length === 0 ? 'Text is readable' : `${failing.length} of ${results.length} colour pairs are hard to read`}
          <span className="ml-2 font-normal text-ink-3">{failing.length === 0 ? `All ${results.length} pairs pass contrast` : 'Select one to fix it'}</span>
        </span>
        {failing.length === 0 && <ChevronDown size={15} aria-hidden className={cx('text-ink-3 motion-safe:transition-transform', open && 'rotate-180')} />}
      </Summary>
      {open && (
        <ul id="contrast-pairs" className="flex flex-wrap gap-1.5 border-t border-line px-4 py-3" aria-label="Contrast pairs">
          {(failing.length ? [...failing, ...results.filter((r) => r.passes)] : results).map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onJump(r.a)}
                title={`${r.a} on ${r.b} · ${r.hexA} on ${r.hexB}. Jump to ${r.a}`}
                className={cx(
                  'inline-flex h-7 items-center gap-1.5 rounded-[7px] border pl-1.5 pr-2 text-[12px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-500',
                  r.passes ? 'border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink' : 'border-red-200 bg-red-50 text-red-800 hover:border-red-300',
                )}
              >
                <span className="relative inline-flex h-4 w-6 shrink-0 items-center" aria-hidden>
                  <ColorSwatch color={r.hexB} size={16} rounded={999} className="absolute left-0" />
                  <ColorSwatch color={r.hexA} size={16} rounded={999} className="absolute left-2" />
                </span>
                {r.label}
                <span className="tabular text-ink-3">{formatRatio(r.ratio)}</span>
                <span className={cx('text-[10.5px] font-semibold', r.passes ? 'text-emerald-700' : 'text-red-800')}>{ratioLabel(r.ratio, r.min)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
