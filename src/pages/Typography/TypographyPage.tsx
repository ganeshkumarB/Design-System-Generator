import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { PageHeader } from '../../components/common'
import { FamiliesCard } from '../../components/typography/FamiliesCard'
import { ScaleCard } from '../../components/typography/ScaleCard'
import { TypeStylesTable } from '../../components/typography/TypeStylesTable'
import { TypographyPreview } from '../../components/typography/TypographyPreview'

export default function TypographyPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const t = active.typography
  return (
    <>
      <PageHeader
        title="Typography"
        description="Font families per slot, a modular scale and the ten type styles that components and exports read."
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="flex flex-col gap-6 xl:col-span-5">
          <FamiliesCard typography={t} />
          <ScaleCard typography={t} />
        </div>
        <div className="xl:col-span-7">
          <TypographyPreview ds={active} />
        </div>
        {/* Seven editable columns need the full width; above xl they would be cramped in the controls column */}
        <div className="xl:col-span-12">
          <TypeStylesTable typography={t} />
        </div>
      </div>
    </>
  )
}
