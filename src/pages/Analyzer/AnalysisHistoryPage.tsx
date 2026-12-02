import { useState } from 'react'
import { ExternalLink, Globe, History, ImageUp, PenLine, Trash2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, ConfirmDialog, EmptyState, PageHeader } from '../../components/common'
import { useAnalyses, useThumbnail } from '../../analyzer/useAnalyses'
import { analysisStore } from '../../analyzer/store/analysisStore'
import type { AnalysisRecord } from '../../analyzer/types/analyzer.types'
import { sourceSummary } from '../../analyzer/effective'
import { formatRelative } from '../../utils/format'

function Thumb({ id }: { id: string }) {
  const url = useThumbnail(id)
  return url ? <img src={url} alt="" className="h-16 w-24 shrink-0 rounded-[6px] border border-line object-cover" /> : <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-[6px] border border-line bg-slate-100 text-ink-4"><History size={16} aria-hidden /></div>
}

export default function AnalysisHistoryPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { records, error } = useAnalyses()
  const { systems } = useDesignSystem()
  const { toast } = useToast()
  const [deleting, setDeleting] = useState<AnalysisRecord | null>(null)

  const remove = async () => {
    if (!deleting) return
    await analysisStore.remove(deleting.id)
    analysisStore.notify()
    toast({ title: `Deleted "${deleting.name}"` })
    setDeleting(null)
  }

  return (
    <>
      <PageHeader title="Analysis history" description="Every analysis saved in this browser: numeric results, your corrections and a small thumbnail. Full screenshots are never stored." actions={<><Button icon={<Globe size={14} />} onClick={() => onNavigate('analyze-web')}>Analyze website</Button><Button variant="primary" icon={<ImageUp size={14} />} onClick={() => onNavigate('analyze-image')}>Analyze screenshot</Button></>} />
      {error && <p role="alert" className="mb-4 text-[12.5px] text-red-700">{error}</p>}
      {records === null ? <p className="text-[12.5px] text-ink-3">Loading…</p> : records.length === 0 ? (
        <EmptyState icon={<History size={18} />} title="No analyses yet" description="Analyse a screenshot or a website and it will appear here with its extracted colours, type estimates and layout measurements." action={<Button variant="primary" onClick={() => onNavigate('analyze-image')}>Analyze a screenshot</Button>} />
      ) : (
        <Card padded={false}>
          <ul>
            {records.map((r) => {
              const sys = r.generatedSystemId ? systems.find((s) => s.id === r.generatedSystemId) : null
              const Icon = r.sourceType === 'website' ? Globe : r.sourceType === 'manual' ? PenLine : ImageUp
              return (
                <li key={r.id} className="flex items-center gap-4 border-b border-line px-4 py-3 last:border-b-0">
                  <Thumb id={r.id} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2"><a href={`#/analysis?id=${r.id}`} className="truncate text-[13.5px] font-medium text-ink hover:underline">{r.name}</a><Badge><Icon size={10} className="mr-1" aria-hidden />{r.sourceType}</Badge>{sys && <Badge tone="success">system generated</Badge>}</p>
                    <p className="truncate text-[12px] text-ink-3">{sourceSummary(r)} · <time dateTime={r.createdAt} title={new Date(r.createdAt).toLocaleString()}>{formatRelative(r.createdAt)}</time>{r.result ? ` · ${r.result.palette.colors.length} colours · ${r.result.typography.levels.length} type levels · ${r.result.components.regions.length} regions · style ${r.result.style.primary}` : r.website ? ` · ${r.website.colors.length} colour literals · ${r.website.fontFamilies.length} font families` : ''}</p>
                    {r.result && <div className="mt-1.5 flex gap-0.5">{r.result.palette.colors.slice(0, 10).map((c) => <span key={c.id} className="h-3 w-6 first:rounded-l-full last:rounded-r-full" style={{ background: c.hex }} title={c.hex} />)}</div>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {sys && <Button size="xs" variant="ghost" iconRight={<ExternalLink size={11} />} onClick={() => onNavigate('extracted')}>{sys.name}</Button>}
                    <Button size="xs" variant="secondary" onClick={() => { window.location.hash = `#/analysis?id=${r.id}` }}>Open</Button>
                    <Button size="xs" variant="ghost" icon={<Trash2 size={12} />} className="text-red-700 hover:bg-red-50" onClick={() => setDeleting(r)}>Delete</Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} tone="danger" title={`Delete "${deleting?.name}"?`} description="The analysis, your corrections and its thumbnail are removed from this browser. A design system generated from it is kept." confirmLabel="Delete analysis" onConfirm={remove} />
    </>
  )
}
