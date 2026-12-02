import { useMemo, useState } from 'react'
import { ArrowLeft, Check, Globe, ImageUp, PenLine, Sparkles, Trash2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useQueryParam } from '../../hooks/useQueryParam'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, KeyValue, PageHeader, Tabs } from '../../components/common'
import { useAnalysis, useThumbnail } from '../../analyzer/useAnalyses'
import { analysisStore } from '../../analyzer/store/analysisStore'
import { byRole, effectiveColors, sourceSummary } from '../../analyzer/effective'
import type { AnalysisEdits, AnalysisRecord } from '../../analyzer/types/analyzer.types'
import { ConfidenceBadge, ConfidenceBar } from '../../analyzer/components/ConfidenceBadge'
import { ColorExtractionPanel } from '../../analyzer/components/ColorExtractionPanel'
import { TypographyAnalysisPanel } from '../../analyzer/components/TypographyAnalysisPanel'
import { LayoutAnalysisPanel } from '../../analyzer/components/LayoutAnalysisPanel'
import { ComponentDetectionPanel } from '../../analyzer/components/ComponentDetectionPanel'
import { GenerateFromAnalysisDialog } from './GenerateFromAnalysisDialog'
import { formatRelative } from '../../utils/format'

const TABS = ['overview', 'colors', 'typography', 'layout', 'components', 'insights'] as const
type Tab = (typeof TABS)[number]
const TAB_LABEL: Record<Tab, string> = { overview: 'Overview', colors: 'Colors', typography: 'Typography', layout: 'Spacing & layout', components: 'Components', insights: 'Insights' }

function readId(): string | null {
  const h = window.location.hash
  const q = h.indexOf('?')
  return q < 0 ? null : new URLSearchParams(h.slice(q + 1)).get('id')
}

export default function AnalysisResultsPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const [id] = useState(readId)
  const { record, save } = useAnalysis(id)
  const [tab, setTab] = useQueryParam<Tab>('analysis', 'tab', 'overview', TABS)
  const thumb = useThumbnail(id)
  const { systems } = useDesignSystem()
  const { toast } = useToast()
  const [generating, setGenerating] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)

  if (record === undefined) return <p className="text-[12.5px] text-ink-3">Loading analysis…</p>
  if (!record) return <EmptyState title="Analysis not found" description="It may have been deleted, or the link is from another browser." action={<Button onClick={() => onNavigate('analyses')}>Open history</Button>} />

  const r: AnalysisRecord = record
  const res = r.result
  const setEdits = (edits: AnalysisEdits) => void save({ ...r, edits })
  const generated = r.generatedSystemId ? systems.find((s) => s.id === r.generatedSystemId) : null
  const Icon = r.sourceType === 'website' ? Globe : r.sourceType === 'manual' ? PenLine : ImageUp

  return (
    <>
      <PageHeader
        eyebrow="Reference analysis"
        title={renaming !== null ? <Input value={renaming} onChange={(e) => setRenaming(e.target.value)} onBlur={() => { if (renaming.trim()) void save({ ...r, name: renaming.trim() }); setRenaming(null) }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRenaming(null) }} autoFocus aria-label="Analysis name" className="max-w-[420px]" /> : <button type="button" onClick={() => setRenaming(r.name)} className="rounded text-left hover:underline" title="Rename">{r.name}</button>}
        description={<span className="inline-flex flex-wrap items-center gap-2"><Badge><Icon size={10} className="mr-1" aria-hidden />{r.sourceType}</Badge>{sourceSummary(r)} · analysed {formatRelative(r.createdAt)}{res && <ConfidenceBadge c={overall(res)} />}</span>}
        actions={
          <>
            <Button variant="ghost" icon={<ArrowLeft size={14} />} onClick={() => onNavigate('analyses')}>History</Button>
            <Button variant="ghost" icon={<Trash2 size={14} />} className="text-red-700 hover:bg-red-50" onClick={() => setDeleting(true)}>Delete</Button>
            {generated ? <Button variant="secondary" icon={<Check size={14} />} onClick={() => onNavigate('extracted')}>Generated: {generated.name}</Button> : null}
            <Button variant="primary" icon={<Sparkles size={14} />} onClick={() => setGenerating(true)}>Generate design system from analysis</Button>
          </>
        }
      />
      <Tabs ariaLabel="Analysis sections" value={tab} onChange={setTab} className="mb-5" items={TABS.map((t) => ({ id: t, label: TAB_LABEL[t] }))} />

      {tab === 'overview' && <OverviewTab r={r} thumb={thumb} />}
      {tab === 'colors' && (res ? <ColorExtractionPanel palette={res.palette} edits={r.edits} onEdits={setEdits} /> : <WebsiteColors r={r} />)}
      {tab === 'typography' && <TypographyAnalysisPanel typography={res?.typography ?? null} website={r.website} edits={r.edits} onEdits={setEdits} />}
      {tab === 'layout' && <LayoutAnalysisPanel layout={res?.layout ?? null} website={r.website} edits={r.edits} onEdits={setEdits} />}
      {tab === 'components' && (res ? <ComponentDetectionPanel result={res} thumbnailUrl={thumb} edits={r.edits} onEdits={setEdits} /> : <Card><p className="text-[12.5px] text-ink-3">Component regions are detected from screenshots only.</p></Card>)}
      {tab === 'insights' && <InsightsTab r={r} />}

      {generating && <GenerateFromAnalysisDialog open onClose={() => setGenerating(false)} record={r} onGenerated={(systemId) => void save({ ...r, generatedSystemId: systemId })} />}
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} tone="danger" title={`Delete "${r.name}"?`} description="The analysis, your corrections and its thumbnail are removed. A generated design system is kept." confirmLabel="Delete analysis" onConfirm={async () => { await analysisStore.remove(r.id); analysisStore.notify(); toast({ title: 'Analysis deleted' }); onNavigate('analyses') }} />
    </>
  )
}

function overall(res: NonNullable<AnalysisRecord['result']>) {
  const parts = [res.palette.confidence.score, res.typography.confidence.score, res.layout.confidence.score, res.components.confidence.score, res.style.confidence.score]
  const score = parts.reduce((a, b) => a + b, 0) / parts.length
  return { score, label: score >= 0.75 ? 'high' as const : score >= 0.45 ? 'medium' as const : 'low' as const, reasons: ['Mean of palette, typography, layout, component and style confidence'] }
}

function OverviewTab({ r, thumb }: { r: AnalysisRecord; thumb: string | null }) {
  const res = r.result
  const colors = useMemo(() => (res ? effectiveColors(res.palette.colors, r.edits) : []), [res, r.edits])
  return (
    <div className="grid grid-cols-12 gap-4">
      <Card className="col-span-12 lg:col-span-5" title="Source reference" description={sourceSummary(r)}>
        {thumb ? <img src={thumb} alt={`Thumbnail of ${r.name}`} className="w-full rounded-control border border-line object-contain" /> : r.website ? <p className="text-[13px] text-ink-2 break-all">{r.website.title ?? r.website.url}<br /><span className="text-ink-3">{r.website.url}</span></p> : r.manual ? <dl className="text-[12.5px]"><KeyValue label="Brand" value={r.manual.brandName} /><KeyValue label="Primary" value={<span className="font-mono">{r.manual.primary}</span>} />{r.manual.headingFont && <KeyValue label="Fonts" value={`${r.manual.headingFont} / ${r.manual.bodyFont ?? ''}`} />}</dl> : null}
        {r.images.length > 0 && <ul className="mt-2 text-[12px] text-ink-3">{r.images.map((i) => <li key={i.name}>{i.name} · {i.width}×{i.height} · {(i.bytes / 1024).toFixed(0)} KB</li>)}</ul>}
      </Card>
      <Card className="col-span-12 lg:col-span-7" title="Analysis summary">
        {res ? (
          <>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-[12.5px] md:grid-cols-3">
              <KeyValue label="Colours" value={`${colors.length} (${colors.filter((c) => c.role !== 'ignore').length} assigned)`} />
              <KeyValue label="Primary candidate" value={byRole(colors, 'primary') ? <span className="font-mono">{byRole(colors, 'primary')!.hex}</span> : 'none'} />
              <KeyValue label="Interface" value={res.palette.isDark ? 'dark' : 'light'} />
              <KeyValue label="Type levels" value={res.typography.levels.length} mono />
              <KeyValue label="Body size" value={res.typography.bodySizePx ? `≈${Math.round(res.typography.bodySizePx)}px` : '—'} />
              <KeyValue label="Appearance" value={res.typography.appearance.family} />
              <KeyValue label="Container" value={res.layout.container ? `${Math.round(res.layout.container.width)}px` : '—'} />
              <KeyValue label="Columns" value={res.layout.columns.count} mono />
              <KeyValue label="Regions" value={res.components.regions.length} mono />
              <KeyValue label="Detected style" value={<span className="capitalize">{res.style.primary}</span>} />
              <KeyValue label="Density" value={res.layout.density} />
              <KeyValue label="Analysis time" value={`${Math.round(res.durationMs)} ms`} />
            </dl>
            <div className="mt-4 border-t border-line pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Confidence overview</p>
              <div className="flex flex-col gap-1.5">
                <ConfidenceBar score={res.palette.confidence.score} label="Palette" />
                <ConfidenceBar score={res.typography.confidence.score} label="Typography" />
                <ConfidenceBar score={res.layout.confidence.score} label="Layout" />
                <ConfidenceBar score={res.components.confidence.score} label="Components" />
                <ConfidenceBar score={res.style.confidence.score} label="Style" />
              </div>
            </div>
          </>
        ) : r.website ? (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-[12.5px]">
            <KeyValue label="Colour literals" value={r.website.colors.length} mono />
            <KeyValue label="Font families" value={r.website.fontFamilies.length} mono />
            <KeyValue label="Stylesheets read" value={`${r.website.stylesheets.fetched} / ${r.website.stylesheets.found}`} mono />
            <KeyValue label="Computed styles" value={r.website.computed ? 'yes' : 'no (declared values only)'} />
          </dl>
        ) : <p className="text-[12.5px] text-ink-3">Entered by hand; nothing was measured.</p>}
      </Card>
      {res && (
        <Card className="col-span-12" title="Detected style" description="Rule-based classification. Each category lists the rules that fired for it.">
          <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {res.style.ranked.slice(0, 3).map((s, i) => (
              <li key={s.category} className={`rounded-control border p-3 ${i === 0 ? 'border-accent-200 bg-accent-50/50' : 'border-line'}`}>
                <p className="flex items-center justify-between text-[13px] font-semibold capitalize text-ink">{s.category}<span className="font-mono text-[12px] tabular text-ink-3">{Math.round(s.score)}</span></p>
                <ul className="mt-1 list-disc pl-4 text-[12px] leading-[1.5] text-ink-2">{s.explanation.map((e) => <li key={e}>{e}</li>)}</ul>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  )
}

function WebsiteColors({ r }: { r: AnalysisRecord }) {
  if (!r.website) return <Card><p className="text-[12.5px] text-ink-3">No colour data.</p></Card>
  return (
    <Card title="Colour literals in readable CSS" description="Declared values only; frequency is the number of declarations, not pixel share.">
      <ul className="flex flex-wrap gap-2">{r.website.colors.map((c) => <li key={c.value + c.source} className="inline-flex items-center gap-2 rounded-control border border-line bg-surface px-2 py-1 font-mono text-[12px]"><span className="h-5 w-5 rounded-[4px] border border-black/10" style={{ background: c.value }} />{c.value}<span className="text-ink-4">×{c.count} · {c.source}</span></li>)}</ul>
    </Card>
  )
}

function InsightsTab({ r }: { r: AnalysisRecord }) {
  const res = r.result
  if (!res) return <Card><p className="text-[12.5px] text-ink-3">Insights are derived from screenshot analysis.</p></Card>
  const groups: Array<[string, string]> = [['characteristic', 'Design characteristics'], ['consistency', 'Consistency observations'], ['improvement', 'Suggested improvements']]
  const m = res.style.metrics
  return (
    <div className="grid grid-cols-12 gap-4">
      {groups.map(([kind, title]) => (
        <Card key={kind} className="col-span-12 lg:col-span-4" title={title} padded={false}>
          <ul>{res.insights.filter((i) => i.kind === kind).map((i) => <li key={i.title} className="border-b border-line px-4 py-2.5 last:border-b-0"><p className="text-[13px] font-medium text-ink">{i.title}</p><p className="text-[12px] leading-[1.5] text-ink-2">{i.detail}</p></li>)}{res.insights.filter((i) => i.kind === kind).length === 0 && <li className="px-4 py-4 text-[12.5px] text-ink-3">Nothing to report.</li>}</ul>
        </Card>
      ))}
      <Card className="col-span-12" title="Style metrics" description="The measurements the classifier used.">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-[12.5px] md:grid-cols-4">
          <KeyValue label="Colour diversity" value={m.colorDiversity} mono />
          <KeyValue label="Whitespace ratio" value={`${Math.round(m.whitespaceRatio * 100)}%`} mono />
          <KeyValue label="Text contrast" value={m.contrast ? `${m.contrast.toFixed(2)}:1` : '—'} mono />
          <KeyValue label="Border usage" value={`${Math.round(m.borderUsage * 100)}%`} mono />
          <KeyValue label="Corner radius" value={m.cornerRadius !== null ? `≈${Math.round(m.cornerRadius)}px` : '—'} mono />
          <KeyValue label="Hierarchy ratio" value={m.typeHierarchyRatio ? m.typeHierarchyRatio.toFixed(2) : '—'} mono />
          <KeyValue label="Regions / Mpx" value={m.regionsPerMegapixel.toFixed(1)} mono />
          <KeyValue label="Accent chroma" value={m.accentChroma.toFixed(3)} mono />
        </dl>
      </Card>
    </div>
  )
}
