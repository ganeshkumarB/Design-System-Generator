import type { RouteId } from '../../hooks/useHashRoute'
import { OverviewHeader } from './OverviewHeader'
import { ColorsCard, ElevationCard, SpacingCard, TypographyCard } from './TokenCards'
import { ComponentsCard, GuidelinesCard, HealthCard, ThemesCard } from './SystemCards'

/** Snapshot of the active system. Every card reads from the store, so edits anywhere show here immediately. */
export default function OverviewPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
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
