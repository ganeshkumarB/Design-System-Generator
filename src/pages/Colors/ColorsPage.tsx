import { useMemo, useState } from 'react'
import { Info, Plus, SearchX } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { SHADE_KEYS, type ColorFamily, type ShadeKey } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { Button, EmptyState, PageHeader, SearchInput } from '../../components/common'
import { PaletteOverview, type ShadeTarget } from '../../components/color/PaletteOverview'
import { baseShade } from '../../components/color/familyActions'
import { ShadeInspector } from '../../components/color/ShadeInspector'
import { AddColorDialog } from '../../components/color/AddColorDialog'
import { SemanticUsagePreview } from '../../components/color/SemanticUsagePreview'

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

/** Start on the primary family's base, the shade people check first */
function defaultTarget(colors: ColorFamily[]): ShadeTarget | null {
  const family = colors.find((f) => f.role === 'primary') ?? colors[0]
  return family ? { familyId: family.id, shade: baseShade(family) ?? '500' } : null
}

export default function ColorsPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const [query, setQuery] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [picked, setPicked] = useState<ShadeTarget | null>(null)

  const matches = useMemo(() => filterFamilies(active.colors, query), [active.colors, query])
  // A deleted family, or a first visit, falls back to the primary base
  const target = picked && active.colors.some((f) => f.id === picked.familyId) ? picked : defaultTarget(active.colors)
  const family = target ? active.colors.find((f) => f.id === target.familyId) ?? null : null

  return (
    <>
      <PageHeader
        title="Colors"
        description={`${active.colors.length} families · ${active.colors.length * 11} shades. Select a shade to see its contrast and the tokens that use it.`}
        actions={
          <>
            <SearchInput value={query} onChange={setQuery} placeholder="Family, hex or shade" ariaLabel="Filter families and shades" className="w-56" />
            <Button variant="primary" icon={<Plus size={14} />} onClick={() => setAddOpen(true)}>Add custom colour</Button>
          </>
        }
      />
      <p className="-mt-3 mb-5 flex items-center gap-1.5 text-[12px] text-ink-3">
        <Info size={13} aria-hidden />
        Edits update semantic tokens, component previews and exports immediately.
      </p>

      {/* Palette on the left, the selected shade on the right; below lg the inspector follows the palette */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        {matches.length === 0 ? (
          <EmptyState
            icon={<SearchX size={18} />}
            title={`No families or shades match “${query.trim()}”`}
            description="Search by family name (primary, neutral), role, shade number (500) or part of a hex value (4f46)."
            action={<Button size="sm" onClick={() => setQuery('')}>Clear search</Button>}
          />
        ) : (
          target && <PaletteOverview ds={active} rows={matches} selected={target} onSelect={setPicked} />
        )}
        {family && target && (
          <div className="lg:sticky lg:top-2">
            <ShadeInspector family={family} shade={target.shade} />
          </div>
        )}
      </div>

      <div className="mt-6">
        <SemanticUsagePreview ds={active} />
      </div>

      <AddColorDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </>
  )
}
