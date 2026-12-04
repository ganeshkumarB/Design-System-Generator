import type { RouteId } from '../../hooks/useHashRoute'
import { OverviewHeader } from './OverviewHeader'
import { ColorsCard, ElevationCard, SpacingCard, TypographyCard } from './TokenCards'
import { ComponentsCard, GuidelinesCard, HealthCard, ThemesCard } from './SystemCards'
import { ImportNotes, ImportStats, ImportedComponentsCard } from './ImportedCards'
import { useDesignSystem } from '../../store/designSystemStore'
import { ReimportDialog } from './ReimportDialog'
import { useState } from 'react'

/** Snapshot of the active system. Every card reads from the store, so edits anywhere show here immediately. */
export default function OverviewPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const [reimport, setReimport] = useState(false)
  if (active.origin?.kind === 'codebase') {
    return (
      <div>
        <OverviewHeader onNavigate={onNavigate} onReimport={() => setReimport(true)} />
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
  return (
    <div>
      <OverviewHeader onNavigate={onNavigate} />
      <div className="grid grid-cols-12 gap-4">
        <ColorsCard onNavigate={onNavigate} />
        <TypographyCard onNavigate={onNavigate} />
        <SpacingCard onNavigate={onNavigate} />
        <ElevationCard onNavigate={onNavigate} />
        <ThemesCard onNavigate={onNavigate} />
        <ComponentsCard onNavigate={onNavigate} />
        <HealthCard onNavigate={onNavigate} />
        <GuidelinesCard onNavigate={onNavigate} />
      </div>
    </div>
  )
}
