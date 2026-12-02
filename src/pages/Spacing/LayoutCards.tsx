import { useId, useMemo } from 'react'
import { Card, DsPreview, Field, NumberInput } from '../../components/common'
import { useDesignSystem } from '../../store/designSystemStore'
import type { LayoutConfig } from '../../types/designSystem'
import { SizeListEditor } from './SizeListEditor'

const RULER_MAX = 1600

export function GridCard() {
  const { active, updateActive } = useDesignSystem()
  const layout = active.layout
  const ids = { cols: useId(), gutter: useId(), margin: useId() }
  const patch = (changes: Partial<LayoutConfig>) => updateActive((ds) => ({ ...ds, layout: { ...ds.layout, ...changes } }))
  const columns = useMemo(() => Array.from({ length: layout.gridColumns }, (_, i) => i + 1), [layout.gridColumns])

  return (
    <Card title="Grid & containers" description="Column grid used by page layouts, and the max widths content is clamped to." padded={false}>
      <div className="grid grid-cols-3 gap-3 border-b border-line px-5 py-4" role="group" aria-label="Grid settings">
        <Field label="Columns" htmlFor={ids.cols}><NumberInput id={ids.cols} inputSize="sm" min={1} max={24} step={1} value={layout.gridColumns} onChange={(v) => patch({ gridColumns: Math.min(24, Math.max(1, Math.round(v))) })} /></Field>
        <Field label="Gutter" htmlFor={ids.gutter}><NumberInput id={ids.gutter} inputSize="sm" unit="px" min={0} max={96} step={4} value={layout.gutter} onChange={(v) => patch({ gutter: Math.min(96, Math.max(0, Math.round(v))) })} /></Field>
        <Field label="Margin" htmlFor={ids.margin}><NumberInput id={ids.margin} inputSize="sm" unit="px" min={0} max={160} step={4} value={layout.margin} onChange={(v) => patch({ margin: Math.min(160, Math.max(0, Math.round(v))) })} /></Field>
      </div>
      <div className="px-5 py-4">
        <DsPreview ds={active} bare className="overflow-hidden rounded-[8px] border border-dashed border-line-strong" role="img" aria-label={`${layout.gridColumns} column grid with ${layout.gutter}px gutters and ${layout.margin}px margins`}>
          <div className="flex" style={{ padding: `12px ${layout.margin}px`, gap: layout.gutter }}>
            {columns.map((c) => (
              <div key={c} className="flex h-16 min-w-0 flex-1 items-end justify-center pb-1 text-[10px] font-medium tabular" style={{ background: 'var(--ds-color-interactive-primary-subtle)', color: 'var(--ds-color-text-link)', borderRadius: 'var(--ds-radius-sm)' }}>
                {layout.gridColumns <= 16 ? c : ''}
              </div>
            ))}
          </div>
        </DsPreview>
        <p className="mt-2 text-[11.5px] text-ink-3">Margin {layout.margin}px · gutter {layout.gutter}px · {layout.gridColumns} columns, drawn at true size.</p>
      </div>
      <div className="border-t border-line px-5 py-4">
        <SizeListEditor label="Containers" varPrefix="container" idPrefix="container" addLabel="Add container" items={layout.containers} onChange={(containers) => patch({ containers })} />
      </div>
    </Card>
  )
}

export function BreakpointsCard() {
  const { active, updateActive } = useDesignSystem()
  const breakpoints = active.layout.breakpoints
  const sorted = useMemo(() => [...breakpoints].sort((a, b) => a.value - b.value), [breakpoints])
  const setBreakpoints = (next: typeof breakpoints) => updateActive((ds) => ({ ...ds, layout: { ...ds.layout, breakpoints: next } }))
  const beyond = sorted.filter((b) => b.value > RULER_MAX)

  return (
    <Card title="Breakpoints" description="Viewport widths where layout changes. The ruler runs to 1600px." padded={false}>
      <div className="px-5 pb-2 pt-6">
        <div className="relative h-[72px]" role="img" aria-label={`Breakpoints: ${sorted.map((b) => `${b.name} at ${b.value}px`).join(', ')}`}>
          <div className="absolute inset-x-0 top-[38px] h-px bg-line-strong" />
          {[0, 400, 800, 1200, 1600].map((v) => (
            <div key={v} className="absolute top-[34px] flex flex-col items-center" style={{ left: `${(v / RULER_MAX) * 100}%`, transform: 'translateX(-50%)' }}>
              <span className="h-2 w-px bg-line-strong" />
              <span className="mt-1 text-[10px] tabular text-ink-4">{v}</span>
            </div>
          ))}
          {sorted.map((b, i) => {
            const pct = Math.min(b.value, RULER_MAX) / RULER_MAX * 100
            const above = i % 2 === 0
            return (
              <div key={b.id} className="absolute flex flex-col items-center" style={{ left: `${pct}%`, top: above ? 0 : 38, transform: 'translateX(-50%)' }}>
                {above && <span className="whitespace-nowrap text-[11px] font-medium text-accent-700">{b.name} <span className="font-mono text-[10.5px] text-ink-3">{b.value}</span></span>}
                <span className={above ? 'mt-0.5 h-[22px] w-0.5 rounded-full bg-accent-500' : 'h-[22px] w-0.5 rounded-full bg-accent-500'} />
                {!above && <span className="mt-0.5 whitespace-nowrap text-[11px] font-medium text-accent-700">{b.name} <span className="font-mono text-[10.5px] text-ink-3">{b.value}</span></span>}
              </div>
            )
          })}
        </div>
        {beyond.length > 0 && <p className="mt-1 text-[11.5px] text-ink-3">{beyond.map((b) => b.name).join(', ')} {beyond.length > 1 ? 'sit' : 'sits'} beyond the ruler and {beyond.length > 1 ? 'are' : 'is'} pinned to its end.</p>}
      </div>
      <div className="border-t border-line px-5 py-4">
        <SizeListEditor label="Breakpoints" varPrefix="breakpoint" idPrefix="bp" addLabel="Add breakpoint" sortable items={breakpoints} onChange={setBreakpoints} />
      </div>
    </Card>
  )
}
