import type { RouteId } from '../../hooks/useHashRoute'
import { OverviewHeader } from './OverviewHeader'
import { ColorsCard, ElevationCard, SpacingCard, TypographyCard } from './TokenCards'
import { ThemesCard } from './SystemCards'
import { NextAction, StatRow } from './OverviewSummary'
import { ImportNotes, ImportStats, ImportedComponentsCard } from './ImportedCards'
import { useDesignSystem } from '../../store/designSystemStore'
import { ReimportDialog } from './ReimportDialog'
import { useState } from 'react'

/**
 * Snapshot of the active system. It leads with the one thing to do next, then four numbers and the
 * foundations. Every card reads from the store, so edits anywhere show here immediately.
 */
export default function OverviewPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const [reimport, setReimport] = useState(false)
  if (active.origin?.kind === 'codebase') {
    return (
      <div>
        <OverviewHeader onReimport={() => setReimport(true)} />
        <ReimportDialog open={reimport} onClose={() => setReimport(false)} onNavigate={onNavigate} />
        <ImportStats />
        <ImportNotes />
        <div className="grid grid-cols-12 gap-4">
          <ColorsCard onNavigate={onNavigate} />
          <TypographyCard onNavigate={onNavigate} />
          <SpacingCard onNavigate={onNavigate} />
          <ElevationCard onNavigate={onNavigate} />
          <ImportedComponentsCard />
        </div>
      </div>
    )
  }
  const half = 'col-span-12 lg:col-span-6'
  return (
    <div>
      <OverviewHeader />
      <NextAction onNavigate={onNavigate} />
      <StatRow onNavigate={onNavigate} />
      <h2 className="mb-3 text-[13px] font-semibold text-ink-2">Foundations</h2>
      <div className="grid grid-cols-12 gap-4">
        <ColorsCard onNavigate={onNavigate} className={half} />
        <TypographyCard onNavigate={onNavigate} className={half} />
        <SpacingCard onNavigate={onNavigate} className={half} />
        <ThemesCard onNavigate={onNavigate} className={half} />
      </div>
    </div>
  )
}
