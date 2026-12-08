import { useMemo } from 'react'
import type { DesignSystem } from '../../types/designSystem'
import { auditAccessibility } from '../../engine/a11y'
import { countTokens } from '../Export/exportHelpers'
import { cx } from '../../utils/format'

/**
 * What the current settings would create, as one quiet line under the preview. Every number comes from
 * that system. Contrast misses are stated as fixable later, because nothing has been created yet.
 */
export function StudioStatusLine({ ds, className }: { ds: DesignSystem; className?: string }) {
  const s = useMemo(() => {
    const report = auditAccessibility(ds)
    const { pass, warn, fail } = report.counts
    return { tokens: countTokens(ds), styles: ds.typography.styles.length, themes: ds.themes.length, pass, warn, fail, total: pass + warn + fail, target: report.target.toUpperCase() }
  }, [ds])
  const issues = s.fail + s.warn
  const n = (v: number) => <span className="font-semibold tabular text-ink">{v.toLocaleString()}</span>

  return (
    <p className={cx('flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink-3', className)}>
      <span>Creates</span>
      <span>{n(s.tokens)} tokens</span>
      <span>{n(s.styles)} type styles</span>
      <span>{n(s.themes)} themes</span>
      <span className={issues ? 'text-amber-800' : undefined}>
        {issues
          ? <>{n(s.pass)}/{s.total} contrast pairs pass {s.target} · the rest can be fixed in Foundations</>
          : <>All {s.total} contrast pairs pass {s.target}</>}
      </span>
    </p>
  )
}
