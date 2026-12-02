import { useEffect, useMemo, useState } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, ColorSwatch, Input, PageHeader, SearchInput, SegmentedControl, Select } from '../../components/common'
import { moveToCollection, planVariables, renameVariable, setStatus } from '../../figma'
import type { FigmaVariableType, MappingStatus, NamingConvention, VariableMappingPlan } from '../../figma/types/figma.types'
import { downloadText } from '../../utils/download'

const STATUS_TONE: Record<MappingStatus, 'success' | 'accent' | 'danger' | 'warning' | 'info'> = { mapped: 'success', alias: 'accent', unsupported: 'danger', 'needs-review': 'warning', manual: 'info' }

export default function VariableMappingPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const { toast } = useToast()
  const [convention, setConvention] = useState<NamingConvention>('slash')
  const [plan, setPlan] = useState<VariableMappingPlan>(() => planVariables(active, 'slash'))
  const [query, setQuery] = useState('')
  const [collection, setCollection] = useState('all')
  const [type, setType] = useState<FigmaVariableType | 'all'>('all')
  useEffect(() => { setPlan(planVariables(active, convention)) }, [active, convention])
  const rows = useMemo(() => plan.variables.filter((v) => (collection === 'all' || v.collection === collection) && (type === 'all' || v.type === type) && (!query || v.sourcePath.includes(query.toLowerCase()) || v.figmaName.toLowerCase().includes(query.toLowerCase()))), [plan, collection, type, query])

  return (
    <>
      <PageHeader title="Variable mapping" description="How tokens become Figma variables: collections, modes per theme, types and alias suggestions. Edit names, collections and statuses, then export the plan for the plugin." actions={<><Button variant="ghost" icon={<RotateCcw size={14} />} onClick={() => setPlan(planVariables(active, convention))}>Reset to proposal</Button><Button variant="primary" icon={<Download size={14} />} onClick={() => { downloadText(`${active.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-figma-variables.json`, JSON.stringify({ $format: 'dsg-figma-variables', $formatVersion: 1, system: active.name, plan }, null, 2), 'application/json'); toast({ title: 'Downloaded variable plan', description: 'Load it with the Figma plugin to create variables.' }) }}>Download plan</Button></>} />
      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
        {plan.collections.map((c) => <button key={c.id} type="button" onClick={() => setCollection(collection === c.name ? 'all' : c.name)} aria-pressed={collection === c.name} className={`rounded-control border px-3 py-2 text-left ${collection === c.name ? 'border-ink bg-slate-50' : 'border-line bg-surface'}`}><p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">{c.name}</p><p className="text-[18px] font-semibold tabular text-ink">{c.variableIds.length}</p><p className="truncate text-[11px] text-ink-4">modes: {c.modes.join(', ')}</p></button>)}
        {(['COLOR', 'FLOAT', 'STRING', 'BOOLEAN'] as FigmaVariableType[]).map((t) => <button key={t} type="button" onClick={() => setType(type === t ? 'all' : t)} aria-pressed={type === t} className={`rounded-control border px-3 py-2 text-left ${type === t ? 'border-ink bg-slate-50' : 'border-line bg-surface'}`}><p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">{t}</p><p className="text-[18px] font-semibold tabular text-ink">{plan.counts[t]}</p></button>)}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Search token or variable" ariaLabel="Search variables" className="w-[280px]" />
        <span className="text-[12px] text-ink-3">Naming</span>
        <SegmentedControl ariaLabel="Naming convention" size="sm" value={convention} onChange={setConvention} options={[{ value: 'slash', label: 'color/primary/500' }, { value: 'dot', label: 'color.primary.500' }, { value: 'kebab', label: 'color-primary-500' }]} />
        <span className="ml-auto text-[12.5px] text-ink-3">{rows.length} of {plan.variables.length}</span>
      </div>
      <Card padded={false}>
        <div className="scrollbar-thin max-h-[560px] overflow-auto">
          <table className="w-full border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-slate-50"><tr className="text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3"><th className="h-9 px-4 font-semibold">Source token</th><th className="h-9 px-3 font-semibold">Figma variable</th><th className="h-9 px-3 font-semibold">Type</th><th className="h-9 px-3 font-semibold">Collection</th><th className="h-9 px-3 font-semibold">Modes</th><th className="h-9 px-3 font-semibold">Status</th></tr></thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.id} className="border-b border-line last:border-b-0">
                  <td className="whitespace-nowrap px-4 py-1.5 font-mono text-[12px] text-ink">{v.sourcePath}</td>
                  <td className="px-3 py-1.5"><Input aria-label={`Figma name for ${v.sourcePath}`} inputSize="sm" mono value={v.figmaName} onChange={(e) => setPlan(renameVariable(plan, v.id, e.target.value))} className="min-w-[220px]" /></td>
                  <td className="whitespace-nowrap px-3 py-1.5"><Badge>{v.type}</Badge></td>
                  <td className="px-3 py-1.5"><Select aria-label="Collection" selectSize="sm" value={v.collection} onChange={(e) => setPlan(moveToCollection(plan, v.id, e.target.value))} options={plan.collections.map((c) => ({ value: c.name, label: c.name }))} className="w-[130px]" /></td>
                  <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11.5px] text-ink-2">{v.aliasOf ? <span className="text-accent-700">→ {v.aliasOf}</span> : Object.entries(v.modes).map(([m, val]) => <span key={m} className="mr-2 inline-flex items-center gap-1">{typeof val === 'string' && /^#/.test(val) && <ColorSwatch color={val} size={12} rounded={999} />}{m}: {String(val)}</span>)}</td>
                  <td className="px-3 py-1.5"><Select aria-label="Status" selectSize="sm" value={v.status} onChange={(e) => setPlan(setStatus(plan, v.id, e.target.value as MappingStatus))} options={(['mapped', 'alias', 'needs-review', 'manual', 'unsupported'] as MappingStatus[]).map((s) => ({ value: s, label: s }))} className="w-[130px]" />{v.note && <p className="mt-0.5 text-[11px] text-ink-4">{v.note}</p>}<span className="sr-only"><Badge tone={STATUS_TONE[v.status]}>{v.status}</Badge></span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {plan.unsupported.length > 0 && <Card className="mt-4" title={`${plan.unsupported.length} tokens without a Figma variable type`} padded><ul className="list-disc pl-4 text-[12.5px] text-ink-2">{plan.unsupported.map((u) => <li key={u.path}><span className="font-mono">{u.path}</span>: {u.reason}</li>)}</ul></Card>}
    </>
  )
}
