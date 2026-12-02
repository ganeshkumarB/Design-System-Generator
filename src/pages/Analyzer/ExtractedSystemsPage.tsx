import { ExternalLink, Layers } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, EmptyState, PageHeader } from '../../components/common'
import { formatRelative } from '../../utils/format'

export default function ExtractedSystemsPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { systems, active, setActive } = useDesignSystem()
  const { toast } = useToast()
  const extracted = systems.filter((s) => s.source?.kind === 'analysis')
  return (
    <>
      <PageHeader title="Extracted design systems" description="Systems generated from reference analyses. They are ordinary systems: open one to edit tokens, themes and components, and the analysis they came from stays linked." />
      {extracted.length === 0 ? (
        <EmptyState icon={<Layers size={18} />} title="Nothing generated yet" description="Open an analysis and use “Generate design system from analysis”. Accepted systems appear here." action={<Button variant="primary" onClick={() => onNavigate('analyses')}>Open analysis history</Button>} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {extracted.map((s) => (
            <Card key={s.id} title={<span className="inline-flex items-center gap-2">{s.name}{s.id === active.id && <Badge tone="accent">Active</Badge>}</span>} description={`From ${s.source!.reference} · ${formatRelative(s.source!.createdAt)}`} actions={<a href={`#/analysis?id=${s.source!.analysisId}`} className="inline-flex items-center gap-1 text-[12px] text-accent-700 hover:underline">Analysis<ExternalLink size={11} aria-hidden /></a>}>
              <div className="mb-3 flex gap-1">{s.colors.map((c) => <span key={c.id} className="h-8 flex-1 rounded-[4px]" style={{ background: c.scale['500'] }} title={`${c.name} ${c.scale['500']}`} />)}</div>
              <p className="text-[12.5px] text-ink-2" style={{ fontFamily: s.typography.heading.stack }}>{s.typography.heading.family} / <span style={{ fontFamily: s.typography.body.stack }}>{s.typography.body.family}</span> · {s.typography.baseSize}px base · {s.input.density}</p>
              <div className="mt-3 flex gap-2">
                {s.id !== active.id && <Button size="sm" variant="primary" onClick={() => { setActive(s.id); toast({ title: `Opened ${s.name}` }) }}>Make active</Button>}
                <Button size="sm" onClick={() => { setActive(s.id); onNavigate('overview') }}>Overview</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
