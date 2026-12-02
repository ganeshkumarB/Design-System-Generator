import { useMemo, useState } from 'react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { Badge, Card, PageHeader, SegmentedControl } from '../../components/common'
import { COMPONENTS } from '../../components/ui-library'
import { useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import { mapComponents } from '../../figma'
import type { ComponentMappingStatus } from '../../figma/types/figma.types'

const TONE: Record<ComponentMappingStatus, 'success' | 'warning' | 'danger'> = { mapped: 'success', inconsistent: 'warning', missing: 'danger' }

export default function ComponentMappingPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const lib = useComponentLibrary()
  const rows = useMemo(() => mapComponents(COMPONENTS, lib.components, active), [lib.components, active])
  const [status, setStatus] = useState<ComponentMappingStatus | 'all'>('all')
  const shown = rows.filter((r) => status === 'all' || r.status === status)
  const counts = { mapped: rows.filter((r) => r.status === 'mapped').length, inconsistent: rows.filter((r) => r.status === 'inconsistent').length, missing: rows.filter((r) => r.status === 'missing').length }
  return (
    <>
      <PageHeader title="Component mapping" description="How studio and custom components map onto Figma component definitions: names, variant properties, sizes, states and the tokens they depend on. This is a specification for designers and the plugin; it does not create Figma components by itself." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SegmentedControl ariaLabel="Status" size="sm" value={status} onChange={setStatus} options={[{ value: 'all', label: `All ${rows.length}` }, { value: 'mapped', label: `Mapped ${counts.mapped}` }, { value: 'inconsistent', label: `Inconsistent ${counts.inconsistent}` }, { value: 'missing', label: `Missing ${counts.missing}` }]} />
        <p className="text-[12.5px] text-ink-3">Variant properties follow Figma's `Property=Value` convention.</p>
      </div>
      <Card padded={false}>
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full border-collapse text-[12.5px]">
            <thead className="bg-slate-50"><tr className="text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3"><th className="h-9 px-4 font-semibold">Component</th><th className="h-9 px-3 font-semibold">Figma name</th><th className="h-9 px-3 font-semibold">Variant properties</th><th className="h-9 px-3 font-semibold">Sizes</th><th className="h-9 px-3 font-semibold">States</th><th className="h-9 px-3 font-semibold">Tokens</th><th className="h-9 px-4 font-semibold">Status</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.componentId + r.origin} className="border-b border-line align-top last:border-b-0">
                  <td className="whitespace-nowrap px-4 py-2"><p className="font-medium text-ink">{r.name}</p><p className="text-[11px] text-ink-4">{r.category} · {r.origin}</p></td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-[12px] text-ink-2">{r.figmaName}</td>
                  <td className="px-3 py-2 text-ink-2">{Object.entries(r.variantProperties).map(([k, vals]) => <p key={k}><span className="font-medium text-ink">{k}</span>: {vals.join(', ')}</p>)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-ink-2">{r.sizes.join(', ') || '—'}</td>
                  <td className="px-3 py-2 text-ink-2">{r.states.join(', ') || '—'}</td>
                  <td className="px-3 py-2"><span className="font-mono text-[11px] text-ink-3">{r.tokenDependencies.slice(0, 4).join(', ')}{r.tokenDependencies.length > 4 ? ` +${r.tokenDependencies.length - 4}` : ''}</span></td>
                  <td className="px-4 py-2"><Badge tone={TONE[r.status]}>{r.status}</Badge>{r.issues.length > 0 && <ul className="mt-1 list-disc pl-4 text-[11.5px] text-ink-3">{r.issues.map((i) => <li key={i}>{i}</li>)}</ul>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
