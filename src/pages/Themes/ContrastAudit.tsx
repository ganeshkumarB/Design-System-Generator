import { useMemo } from 'react'
import { CircleAlert, CircleCheck } from 'lucide-react'
import type { DesignSystem } from '../../types/designSystem'
import { ColorSwatch } from '../../components/common'
import { auditTheme, formatRatio, ratioLabel } from '../../components/tokens/contrast'
import { cx } from '../../utils/format'

/**
 * Key contrast pairs for the active theme. Chips are buttons: activating one
 * jumps to the token row that drives the pair.
 */
export function ContrastAudit({ ds, themeId, onJump }: { ds: DesignSystem; themeId: string; onJump: (token: string) => void }) {
  const results = useMemo(() => auditTheme(ds, themeId), [ds, themeId])
  const failing = results.filter((r) => !r.passes).length

  return (
    <section aria-labelledby="contrast-audit-title" className="rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-2.5">
        <div className="flex items-baseline gap-2">
          <h2 id="contrast-audit-title" className="text-[13px] font-semibold text-ink">Contrast audit</h2>
          <span className="text-[12px] text-ink-3">Computed from the current mapping.</span>
        </div>
        <p className={cx('text-[12px] font-medium tabular', failing ? 'text-red-700' : 'text-emerald-700')} aria-live="polite">
          {failing === 0 ? `All ${results.length} pairs pass` : `${failing} of ${results.length} pairs below target`}
        </p>
      </div>
      <ul className="flex flex-wrap gap-1.5 px-4 py-3" aria-label="Contrast pairs">
        {results.map((r) => {
          const Icon = r.passes ? CircleCheck : CircleAlert
          return (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onJump(r.a)}
                title={`${r.a} on ${r.b} · ${r.hexA} on ${r.hexB}. Jump to ${r.a}`}
                className={cx(
                  'group inline-flex h-7 items-center gap-1.5 rounded-full border pl-1.5 pr-2.5 text-[12px] transition-colors',
                  r.passes ? 'border-line bg-surface text-ink hover:border-line-strong hover:bg-slate-50' : 'border-red-200 bg-red-50 text-red-800 hover:border-red-300',
                )}
              >
                <span className="relative inline-flex h-4 w-6 shrink-0 items-center" aria-hidden>
                  <ColorSwatch color={r.hexB} size={16} rounded={999} className="absolute left-0" />
                  <ColorSwatch color={r.hexA} size={16} rounded={999} className="absolute left-2" />
                </span>
                <span className="font-medium">{r.label}</span>
                <span className="tabular text-ink-3 group-hover:text-ink-2">{formatRatio(r.ratio)}</span>
                <span className={cx('inline-flex items-center gap-0.5 rounded-full px-1.5 text-[10.5px] font-semibold uppercase tracking-wide', r.passes ? 'bg-emerald-50 text-emerald-700' : 'bg-red-100 text-red-800')}>
                  <Icon size={11} aria-hidden />
                  {ratioLabel(r.ratio, r.min)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
