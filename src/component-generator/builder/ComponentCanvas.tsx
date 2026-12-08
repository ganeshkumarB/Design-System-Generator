import { useMemo, useState } from 'react'
import { Columns3, Minus, Moon, Plus, Sun } from 'lucide-react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { DsPreview, IconButton, SegmentedControl, Select } from '../../components/common'
import { STATE_NAMES, VIEWPORTS, type ComponentDefinition, type RenderContext, type StateName } from '../types/component.types'
import { ComponentRenderer } from '../render/ComponentRenderer'
import { cx } from '../../utils/format'

export interface CanvasState { variantId: string; sizeId: string; state: StateName; viewport: 'desktop' | 'tablet' | 'mobile'; zoom: number; background: 'canvas' | 'surface' | 'checker' | 'mesh'; themeId: string; compare: boolean }

/** `interactive` turns the canvas into a live preview: clicks run interactions and nothing is selected */
export function ComponentCanvas({ def, ds, canvas, onCanvas, library, selectedNodeId, onSelectNode, interactive }: { def: ComponentDefinition; ds: DesignSystem; canvas: CanvasState; onCanvas: (patch: Partial<CanvasState>) => void; library: Record<string, ComponentDefinition>; selectedNodeId: string | null; onSelectNode: (id: string) => void; interactive?: boolean }) {
  const theme: Theme = ds.themes.find((t) => t.id === canvas.themeId) ?? ds.themes[0]
  const width = VIEWPORTS.find((v) => v.id === canvas.viewport)?.width ?? 1280
  const [fit, setFit] = useState(true)
  const ctx = useMemo<RenderContext>(() => ({ variantId: canvas.variantId, sizeId: canvas.sizeId, state: canvas.state, viewportWidth: width, library }), [canvas.variantId, canvas.sizeId, canvas.state, width, library])
  const bg = canvas.background === 'surface' ? { background: 'var(--ds-color-surface-default)' } : canvas.background === 'checker' ? { backgroundImage: 'linear-gradient(45deg, rgba(0,0,0,.06) 25%, transparent 25%, transparent 75%, rgba(0,0,0,.06) 75%), linear-gradient(45deg, rgba(0,0,0,.06) 25%, transparent 25%, transparent 75%, rgba(0,0,0,.06) 75%)', backgroundSize: '16px 16px', backgroundPosition: '0 0, 8px 8px' } : undefined

  return (
    <section className="flex h-full min-h-0 flex-col rounded-card border border-line bg-surface" aria-label="Canvas">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <Select aria-label="Variant" selectSize="sm" value={canvas.variantId} onChange={(e) => onCanvas({ variantId: e.target.value })} options={def.variants.map((v) => ({ value: v.id, label: v.name }))} className="w-[130px]" />
        <Select aria-label="Size" selectSize="sm" value={canvas.sizeId} onChange={(e) => onCanvas({ sizeId: e.target.value })} options={def.sizes.map((s) => ({ value: s.id, label: s.name }))} className="w-[90px]" />
        <Select aria-label="State" selectSize="sm" value={canvas.state} onChange={(e) => onCanvas({ state: e.target.value as StateName })} options={STATE_NAMES.filter((s) => def.states.includes(s)).map((s) => ({ value: s, label: s }))} className="w-[110px]" />
        <SegmentedControl ariaLabel="Viewport" size="sm" value={canvas.viewport} onChange={(v) => onCanvas({ viewport: v })} options={VIEWPORTS.map((v) => ({ value: v.id, label: `${v.name} ${v.width}` }))} />
        <div className="ml-auto flex max-w-full flex-wrap items-center gap-2">
          <IconButton label="Compare variants" size="sm" variant={canvas.compare ? 'primary' : 'ghost'} onClick={() => onCanvas({ compare: !canvas.compare })}><Columns3 size={14} /></IconButton>
          <SegmentedControl ariaLabel="Theme" size="sm" value={canvas.themeId} onChange={(v) => onCanvas({ themeId: v })} options={ds.themes.map((t) => ({ value: t.id, label: <>{t.mode === 'dark' ? <Moon size={11} aria-hidden /> : <Sun size={11} aria-hidden />}{t.name}</> }))} />
          <SegmentedControl ariaLabel="Background" size="sm" value={canvas.background} onChange={(v) => onCanvas({ background: v })} options={[{ value: 'canvas', label: 'Canvas' }, { value: 'surface', label: 'Surface' }, { value: 'checker', label: 'Grid' }, { value: 'mesh', label: 'Backdrop', title: 'Coloured backdrop from the system, for glass and translucent styles' }]} />
          <span className="inline-flex items-center gap-0.5 rounded-full border border-line bg-slate-100 p-0.5">
            <IconButton label="Zoom out" size="xs" onClick={() => { setFit(false); onCanvas({ zoom: Math.max(0.25, Math.round((canvas.zoom - 0.25) * 4) / 4) }) }}><Minus size={12} /></IconButton>
            <button type="button" className="min-w-[44px] text-center font-mono text-[11px] tabular text-ink" onClick={() => { setFit((f) => !f); onCanvas({ zoom: 1 }) }} title="Toggle fit">{fit ? 'Fit' : `${Math.round(canvas.zoom * 100)}%`}</button>
            <IconButton label="Zoom in" size="xs" onClick={() => { setFit(false); onCanvas({ zoom: Math.min(3, Math.round((canvas.zoom + 0.25) * 4) / 4) }) }}><Plus size={12} /></IconButton>
          </span>
        </div>
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-auto p-6" onClick={interactive ? undefined : () => onSelectNode(def.root.id)}>
        <div className="mx-auto" style={{ width: fit ? '100%' : undefined, maxWidth: width }}>
          <p className="mb-2 text-center font-mono text-[11px] text-ink-4">{width}px · {theme.name} · {canvas.state === 'default' ? 'default state, hover and focus are live' : `${canvas.state} state forced`}</p>
          <DsPreview ds={ds} theme={theme} pinned className={cx('rounded-control border border-line p-8', canvas.background === 'mesh' && 'cg-backdrop-mesh', canvas.compare && 'flex flex-wrap items-start gap-8')} style={{ width, maxWidth: '100%', ...bg, transform: fit ? undefined : `scale(${canvas.zoom})`, transformOrigin: 'top left' }}>
            {canvas.compare
              ? def.variants.map((v) => <div key={v.id} className="flex flex-col gap-2"><span className="text-[11px] font-medium" style={{ color: 'var(--ds-color-text-tertiary)' }}>{v.name}</span><ComponentRenderer def={def} ds={ds} theme={theme} ctx={{ ...ctx, variantId: v.id }} /></div>)
              : interactive ? <ComponentRenderer def={def} ds={ds} theme={theme} ctx={ctx} /> : <ComponentRenderer def={def} ds={ds} theme={theme} ctx={ctx} selectedNodeId={selectedNodeId} onSelectNode={onSelectNode} />}
          </DsPreview>
          <p className="mt-2 text-center text-[11px] text-ink-4">{interactive ? 'Live preview: clicks, hover and keyboard focus behave as they will in the generated component.' : 'Click a node to edit it. Alt+click a button to run its interactions. Use the State menu to hold hover, focus, active or disabled.'}</p>
        </div>
      </div>
    </section>
  )
}
