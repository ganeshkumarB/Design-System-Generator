/** Overview sections shown only for a system generated from a codebase */
import { useMemo, type ReactNode } from 'react'
import { Info } from 'lucide-react'
import { useDesignSystem } from '../../store/designSystemStore'
import { buildTokenIndex } from '../../engine/tokenModel'
import { auditAccessibility } from '../../engine/a11y'
import { Card } from '../../components/common'
import { ImportedGrid } from '../Components/imported/ImportedGrid'
import { cx } from '../../utils/format'

function Tile({ label, value, detail, tone = 'neutral' }: { label: string; value: ReactNode; detail: ReactNode; tone?: 'neutral' | 'warning' | 'danger' | 'success' }) {
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-card border border-line bg-surface p-4 shadow-card">
      <span className="text-[12.5px] font-medium text-ink-2">{label}</span>
      <span className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-ink tabular">{value}</span>
      <span className={cx('text-[12px]', tone === 'warning' ? 'text-amber-800' : tone === 'danger' ? 'text-red-700' : tone === 'success' ? 'text-lime-800' : 'text-ink-3')}>{detail}</span>
    </li>
  )
}

/** Four facts about the import: colour families, tokens by tier, components by status, contrast */
export function ImportStats() {
  const { active, activeTheme } = useDesignSystem()
  const stats = useMemo(() => {
    const tiers = { primitive: 0, semantic: 0, component: 0, custom: 0 }
    for (const t of buildTokenIndex(active, activeTheme)) tiers[t.tier]++
    const a11y = auditAccessibility(active).counts
    const comps = active.components ?? []
    return {
      tiers, total: Object.values(tiers).reduce((a, b) => a + b, 0),
      ready: comps.filter((c) => c.status === 'ready').length,
      review: comps.filter((c) => c.status === 'review').length,
      replaced: comps.filter((c) => c.status === 'replaced').length,
      comps: comps.length,
      pass: a11y.pass, fail: a11y.fail, checks: a11y.pass + a11y.warn + a11y.fail,
    }
  }, [active, activeTheme])
  return (
    <ul aria-label="Import summary" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile label="Colour families" value={active.colors.length} detail={`${active.themes.length} themes`} />
      <Tile label="Tokens" value={stats.total.toLocaleString()} detail={`${stats.tiers.primitive} primitive · ${stats.tiers.semantic} semantic · ${stats.tiers.component} component`} />
      <Tile label="Components" value={stats.comps} detail={`${stats.ready} ready · ${stats.review} need review${stats.replaced ? ` · ${stats.replaced} replaced` : ''}`} tone={stats.review ? 'warning' : 'success'} />
      <Tile label="Contrast checks" value={`${stats.pass}/${stats.checks}`} detail={stats.fail ? `${stats.fail} failing` : 'All pass'} tone={stats.fail ? 'danger' : 'success'} />
    </ul>
  )
}

/** What the import could not take from the code, so nobody mistakes a generated value for a found one */
export function ImportNotes() {
  const { active } = useDesignSystem()
  const notes = active.origin?.notes ?? []
  if (!notes.length) return null
  return (
    <section aria-labelledby="import-notes" className="mb-4 rounded-card border border-line bg-surface-2 px-4 py-3">
      <h2 id="import-notes" className="flex items-center gap-1.5 text-[13px] font-semibold text-ink"><Info size={14} aria-hidden className="text-ink-3" />Import notes</h2>
      <ul className="mt-1.5 list-disc pl-5 text-[12.5px] leading-[1.55] text-ink-2">
        {notes.map((n) => <li key={n}>{n}</li>)}
      </ul>
    </section>
  )
}

export function ImportedComponentsCard() {
  const { active } = useDesignSystem()
  return (
    <Card title={<span id="imported-components">Components</span>} description="From the scanned code. Previews are approximations: library components drawn with the detected values." className="col-span-12">
      <ImportedGrid ds={active} route="overview" headingId="imported-components" />
    </Card>
  )
}
