import { useMemo, useState } from 'react'
import type { AnalysisEdits, ComponentAnalysis, ComponentKind, ImageAnalysisResult } from '../types/analyzer.types'
import { Badge, Card, Select } from '../../components/common'
import { effectiveRegions } from '../effective'
import { ConfidenceBadge } from './ConfidenceBadge'
import { cx } from '../../utils/format'

const KINDS: ComponentKind[] = ['button', 'card', 'input', 'navbar', 'sidebar', 'header', 'container', 'table', 'unknown']
const KIND_COLOR: Record<ComponentKind, string> = { button: '#7c3aed', card: '#0ea5e9', input: '#10b981', navbar: '#f59e0b', sidebar: '#ef4444', header: '#ec4899', container: '#64748b', table: '#14b8a6', unknown: '#94a3b8' }

export function ComponentDetectionPanel({ result, thumbnailUrl, edits, onEdits }: { result: ImageAnalysisResult; thumbnailUrl: string | null; edits: AnalysisEdits; onEdits: (next: AnalysisEdits) => void }) {
  const comps: ComponentAnalysis = result.components
  const regions = useMemo(() => effectiveRegions(comps.regions, edits), [comps, edits])
  const [hover, setHover] = useState<string | null>(null)
  const [filter, setFilter] = useState<ComponentKind | 'all'>('all')
  const counts = KINDS.map((k) => [k, regions.filter((r) => r.kind === k).length] as const).filter(([, n]) => n > 0)
  const shown = regions.filter((r) => filter === 'all' || r.kind === filter).filter((r) => r.imageIndex === 0)
  const W = result.imageWidth, H = result.imageHeight

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Detected regions" description="Solid or bordered rectangles found by colour segmentation, classified by size, position and content. Hover a row to locate it. Recognition is heuristic; reclassify freely." actions={<ConfidenceBadge c={comps.confidence} />}>
          <div className="relative w-full overflow-hidden rounded-control border border-line bg-slate-100" style={{ aspectRatio: `${W} / ${H}` }}>
            {thumbnailUrl && <img src={thumbnailUrl} alt="First screenshot" className="absolute inset-0 h-full w-full object-contain" />}
            <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
              {shown.map((r) => <rect key={r.id} x={r.rect.x} y={r.rect.y} width={r.rect.w} height={r.rect.h} fill={KIND_COLOR[r.kind]} fillOpacity={hover === r.id ? 0.35 : 0.08} stroke={KIND_COLOR[r.kind]} strokeWidth={hover === r.id ? Math.max(2, W / 300) : Math.max(1, W / 600)} rx={r.borderRadius ?? 0} />)}
            </svg>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => setFilter('all')} className={cx('rounded-full border px-2.5 py-0.5 text-[12px]', filter === 'all' ? 'border-ink bg-ink text-on-ink' : 'border-line bg-surface text-ink-2')}>All {regions.length}</button>
            {counts.map(([k, n]) => <button key={k} type="button" onClick={() => setFilter(k)} className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px]', filter === k ? 'border-ink bg-ink text-on-ink' : 'border-line bg-surface text-ink-2')}><span className="h-2 w-2 rounded-full" style={{ background: KIND_COLOR[k] }} aria-hidden />{k} {n}</button>)}
          </div>
          {result.components.regions.some((r) => r.imageIndex > 0) && <p className="mt-2 text-[11.5px] text-ink-4">The overlay shows the first screenshot; the list includes regions from every screenshot.</p>}
        </Card>
        <Card title="Repeated patterns" description="Regions sharing width and height within 6%. Repetition is the strongest signal for cards and list rows." padded={false}>
          {comps.repeated.length === 0 ? <p className="px-4 py-5 text-[12.5px] text-ink-3">No repeated sizes found.</p> : (
            <ul>{comps.repeated.slice(0, 8).map((p, i) => <li key={i} className="flex items-center justify-between border-b border-line px-4 py-2 text-[12.5px] last:border-b-0"><span className="text-ink">{p.count} × {Math.round(p.width)}×{Math.round(p.height)}px</span><span className="text-ink-3">{regions.find((r) => r.id === p.regionIds[0])?.kind ?? 'unknown'}</span></li>)}</ul>
          )}
        </Card>
      </div>
      <Card title={`${regions.length} regions`} padded={false}>
        <div className="scrollbar-thin max-h-[480px] overflow-auto">
          <table className="w-full border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-slate-50"><tr className="text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3"><th className="h-9 px-4 font-semibold">Region</th><th className="h-9 px-3 font-semibold">Size</th><th className="h-9 px-3 font-semibold">Fill</th><th className="h-9 px-3 font-semibold">Classification</th><th className="h-9 px-3 font-semibold">Confidence</th><th className="h-9 px-4 font-semibold">Why</th></tr></thead>
            <tbody>
              {regions.filter((r) => filter === 'all' || r.kind === filter).map((r) => (
                <tr key={r.id} onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(r.id)} className={cx('border-b border-line last:border-b-0', hover === r.id && 'bg-accent-50/60')}>
                  <td className="whitespace-nowrap px-4 py-1.5 font-mono text-[11.5px] text-ink-3">{r.id}{r.imageIndex > 0 ? ` · img ${r.imageIndex + 1}` : ''}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11.5px] tabular text-ink">{Math.round(r.rect.w)}×{Math.round(r.rect.h)}{r.borderRadius ? ` r${Math.round(r.borderRadius)}` : ''}{r.hasBorder ? ' · border' : ''}</td>
                  <td className="whitespace-nowrap px-3 py-1.5"><span className="inline-flex items-center gap-1.5 font-mono text-[11.5px]"><span className="h-3.5 w-3.5 rounded-sm border border-black/10" style={{ background: r.fill }} />{r.fill}</span></td>
                  <td className="whitespace-nowrap px-3 py-1.5">
                    <label className="sr-only" htmlFor={`kind-${r.id}`}>Classification for {r.id}</label>
                    <Select id={`kind-${r.id}`} selectSize="sm" value={r.kind} onChange={(e) => onEdits({ ...edits, regionKinds: { ...edits.regionKinds, [r.id]: e.target.value as ComponentKind } })} options={KINDS.map((k) => ({ value: k, label: k }))} className="w-[130px]" />
                    {r.userKind && <Badge tone="accent" className="ml-1">edited</Badge>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5 font-mono tabular text-ink-2">{Math.round(r.confidence * 100)}%</td>
                  <td className="px-4 py-1.5 text-ink-3">{r.reasons.join('; ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
