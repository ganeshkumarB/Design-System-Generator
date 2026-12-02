import type { AnalysisEdits, LayoutAnalysis, WebsiteInspection } from '../types/analyzer.types'
import { Badge, Card, Field, NumberInput } from '../../components/common'
import { ConfidenceBadge } from './ConfidenceBadge'

export function LayoutAnalysisPanel({ layout, website, edits, onEdits }: { layout: LayoutAnalysis | null; website: WebsiteInspection | null; edits: AnalysisEdits; onEdits: (next: AnalysisEdits) => void }) {
  const l = layout
  const containerWidth = edits.layout.containerWidth ?? l?.container?.width ?? null
  const columns = edits.layout.columns ?? l?.columns.count ?? null
  const gutter = edits.layout.gutter ?? l?.columns.gutter ?? null
  const margins = edits.layout.margins ?? l?.margins ?? null
  const scale = edits.layout.verticalSpacing?.scale ?? l?.verticalSpacing.scale ?? []
  const setLayout = (patch: Partial<AnalysisEdits['layout']>) => onEdits({ ...edits, layout: { ...edits.layout, ...patch } })

  const viz = l ? (() => {
    const W = 560, H = Math.max(120, Math.min(360, (l.imageHeight / l.imageWidth) * W))
    const sx = W / l.imageWidth, sy = H / l.imageHeight
    const cx0 = (l.container ? l.container.x : 0) * sx
    const cw = (containerWidth ?? l.imageWidth) * sx
    const cols = columns ?? 1
    const g = (gutter ?? 0) * sx
    const colW = cols > 0 ? (cw - g * (cols - 1)) / cols : cw
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-control border border-line bg-slate-50" role="img" aria-label="Layout visualisation: container, columns and detected cards over the screenshot bounds">
        <rect x={cx0} y={0} width={cw} height={H} fill="var(--color-accent-50)" stroke="var(--color-accent-400)" strokeDasharray="4 3" />
        {Array.from({ length: cols }, (_, i) => <rect key={i} x={cx0 + i * (colW + g)} y={8} width={Math.max(2, colW)} height={H - 16} fill="var(--color-accent-100)" opacity={0.6} />)}
        {l.cards.map((c, i) => <rect key={i} x={c.x * sx} y={c.y * sy} width={c.w * sx} height={c.h * sy} fill="none" stroke="var(--color-ink)" strokeWidth={1} rx={2} />)}
        <text x={cx0 + cw / 2} y={H - 6} textAnchor="middle" fontSize={10} fill="var(--color-ink-3)">container {Math.round(containerWidth ?? l.imageWidth)}px</text>
      </svg>
    )
  })() : null

  return (
    <div className="flex flex-col gap-4">
      {l ? (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <Card title="Layout visualisation" description={`${l.imageWidth}×${l.imageHeight}px screenshot. Dashed box is the inferred content container; shaded bands the column grid; outlines are detected cards.`} actions={<ConfidenceBadge c={l.confidence} />}>{viz}</Card>
            <Card title="Measurements" description="Estimated from ink and colour projections. Correct any value; generation uses your numbers.">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Container width" htmlFor="lay-cw"><NumberInput id="lay-cw" value={Math.round(containerWidth ?? 0)} unit="px" min={0} onChange={(v) => setLayout({ containerWidth: v })} /></Field>
                <Field label="Columns" htmlFor="lay-cols"><NumberInput id="lay-cols" value={columns ?? 1} min={1} max={12} onChange={(v) => setLayout({ columns: v })} /></Field>
                <Field label="Gutter" htmlFor="lay-gut"><NumberInput id="lay-gut" value={Math.round(gutter ?? 0)} unit="px" min={0} onChange={(v) => setLayout({ gutter: v })} /></Field>
                <Field label="Left margin" htmlFor="lay-ml"><NumberInput id="lay-ml" value={Math.round(margins?.left ?? 0)} unit="px" min={0} onChange={(v) => setLayout({ margins: { left: v, right: margins?.right ?? 0 } })} /></Field>
                <Field label="Right margin" htmlFor="lay-mr"><NumberInput id="lay-mr" value={Math.round(margins?.right ?? 0)} unit="px" min={0} onChange={(v) => setLayout({ margins: { left: margins?.left ?? 0, right: v } })} /></Field>
              </div>
              <dl className="mt-3 divide-y divide-line text-[12.5px]">
                <div className="flex justify-between py-1.5"><dt className="text-ink-3">Alignment</dt><dd className="text-ink">{l.alignment}</dd></div>
                <div className="flex justify-between py-1.5"><dt className="text-ink-3">Density</dt><dd className="text-ink">{l.density} · {l.regionsPerMegapixel.toFixed(1)} regions/Mpx</dd></div>
                <div className="flex justify-between py-1.5"><dt className="text-ink-3">Cards</dt><dd className="font-mono tabular text-ink">{l.cards.length}</dd></div>
                <div className="flex justify-between py-1.5"><dt className="text-ink-3">Grid confidence</dt><dd className="font-mono tabular text-ink">{Math.round(l.columns.confidence * 100)}%</dd></div>
              </dl>
            </Card>
          </div>
          <Card title="Vertical spacing" description={`${l.verticalSpacing.values.length} gaps measured between text lines and regions, rounded to a ${l.verticalSpacing.base}px grid. Values with at least two occurrences form the scale.`}>
            <div className="flex flex-wrap items-end gap-2">
              {scale.map((v) => <div key={v} className="flex flex-col items-center gap-1"><span className="w-8 rounded-sm bg-accent-500" style={{ height: Math.min(96, v) }} aria-hidden /><Badge>{v}px</Badge></div>)}
              {scale.length === 0 && <p className="text-[12.5px] text-ink-3">No repeated gaps were found.</p>}
            </div>
            {scale.length > 0 && <p className="mt-3 text-[12px] text-ink-3">{scale.length >= 6 ? 'Enough steps to replace the generated spacing scale.' : 'Fewer than 6 steps; the generator keeps its own 4px scale and this is shown for reference.'}</p>}
          </Card>
        </>
      ) : (
        <Card><p className="text-[12.5px] text-ink-3">No screenshot geometry to analyse.{website?.maxWidthsPx.length ? ` The site's CSS declares max-widths of ${website.maxWidthsPx.slice(0, 5).map((m) => `${m.value}px`).join(', ')}.` : ''}</p></Card>
      )}
    </div>
  )
}
