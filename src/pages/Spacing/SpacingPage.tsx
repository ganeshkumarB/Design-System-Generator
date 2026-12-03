import type { RouteId } from '../../hooks/useHashRoute'
import { PageHeader } from '../../components/common'
import { SpacingScaleCard } from './SpacingScaleCard'
import { RadiusCard } from './RadiusCard'
import { ElevationCard } from './ElevationCard'
import { BreakpointsCard, GridCard } from './LayoutCards'

export default function SpacingPage(_props: { onNavigate: (id: RouteId) => void }) {
  return (
    <>
      <PageHeader title="Spacing & Layout" description="Spacing scale, radius, shadows and grid." />
      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 xl:col-span-8"><SpacingScaleCard /></div>
        <div className="col-span-12 xl:col-span-4"><RadiusCard /></div>
        <div className="col-span-12"><ElevationCard /></div>
        <div className="col-span-12 lg:col-span-6"><GridCard /></div>
        <div className="col-span-12 lg:col-span-6"><BreakpointsCard /></div>
      </div>
    </>
  )
}
