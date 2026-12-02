import { useMemo, useState } from 'react'
import { Info, Plus, SearchX } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { SHADE_KEYS, type ColorFamily, type ShadeKey } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { Button, EmptyState, PageHeader, SearchInput, SegmentedControl } from '../../components/common'
import { FamilyCard } from '../../components/color/FamilyCard'
import { ShadeEditor, type ShadeTarget } from '../../components/color/ShadeEditor'
import { AddColorDialog } from '../../components/color/AddColorDialog'
import { SemanticUsagePreview } from '../../components/color/SemanticUsagePreview'
import { FORMAT_OPTIONS, type ValueFormat } from '../../components/color/colorFormat'

interface Match { family: ColorFamily; highlight: Set<ShadeKey> | null }

/** Families whose name, id or role matches stay whole; a hex or shade-number match dims the other shades */
function filterFamilies(colors: ColorFamily[], query: string): Match[] {
  const q = query.trim().toLowerCase()
  if (!q) return colors.map((family) => ({ family, highlight: null }))
  const hexQ = q.replace(/^#/, '')
  const out: Match[] = []
  for (const family of colors) {
    if (family.name.toLowerCase().includes(q) || family.id.includes(q) || family.role.includes(q)) { out.push({ family, highlight: null }); continue }
    const shades = SHADE_KEYS.filter((k) => k === q || (hexQ.length >= 2 && family.scale[k].slice(1).includes(hexQ)))
    if (shades.length) out.push({ family, highlight: new Set(shades) })
  }
  return out
}

export default function ColorsPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const [query, setQuery] = useState('')
  const [format, setFormat] = useState<ValueFormat>('hex')
  const [addOpen, setAddOpen] = useState(false)
  const [target, setTarget] = useState<ShadeTarget | null>(null)

  const matches = useMemo(() => filterFamilies(active.colors, query), [active.colors, query])
  const editingFamily = target ? active.colors.find((f) => f.id === target.familyId) ?? null : null

  return (
    <>
      <PageHeader
        title="Colors"
        description="Palette families, shades 50–950 and where the active theme uses them."
        actions={
          <>
            <SearchInput value={query} onChange={setQuery} placeholder="Family, hex or shade" ariaLabel="Filter families and shades" className="w-56" />
            <SegmentedControl size="sm" ariaLabel="Value format" value={format} onChange={setFormat} options={FORMAT_OPTIONS} />
            <Button variant="primary" icon={<Plus size={14} />} onClick={() => setAddOpen(true)}>Add custom colour</Button>
          </>
        }
      />
      <p className="-mt-3 mb-5 flex items-center gap-1.5 text-[12px] text-ink-3">
        <Info size={13} aria-hidden />
        Edits update semantic tokens, component previews and exports immediately.
      </p>

      {matches.length === 0 ? (
        <EmptyState
          icon={<SearchX size={18} />}
          title={`No families or shades match “${query.trim()}”`}
          description="Search by family name (primary, neutral), role, shade number (500) or part of a hex value (4f46)."
          action={<Button size="sm" onClick={() => setQuery('')}>Clear search</Button>}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {matches.map(({ family, highlight }) => (
            <FamilyCard key={family.id} ds={active} family={family} format={format} highlight={highlight} onSelectShade={(shade) => setTarget({ familyId: family.id, shade })} />
          ))}
        </div>
      )}

      <div className="mt-6">
        <SemanticUsagePreview ds={active} />
      </div>

      <ShadeEditor family={editingFamily} shade={target?.shade ?? null} onClose={() => setTarget(null)} />
      <AddColorDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </>
  )
}
