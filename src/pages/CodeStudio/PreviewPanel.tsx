import { useEffect, useMemo, useRef, useState } from 'react'
import { Maximize2, Minimize2 } from 'lucide-react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import type { ComponentDefinition, StateName } from '../../component-generator/types/component.types'
import { STATE_NAMES, VIEWPORTS } from '../../component-generator/types/component.types'
import { ComponentRenderer } from '../../component-generator/render/ComponentRenderer'
import { DsPreview, ErrorBoundary, IconButton, SegmentedControl, Select } from '../../components/common'
import type { ComponentOutput } from '../../codestudio/generate'
import { pickMarkup, previewDocument, tailwindMarkup, type PreviewPick } from '../../codestudio/preview'
import { cx } from '../../utils/format'

export type ViewportId = 'desktop' | 'tablet' | 'mobile'
export type PreviewMode = 'live' | 'output'

export interface PreviewProps {
  def: ComponentDefinition
  ds: DesignSystem
  theme: Theme
  library: Record<string, ComponentDefinition>
  out: ComponentOutput | null
  pick: PreviewPick
  onPick: (p: PreviewPick) => void
  viewport: ViewportId
  mode: PreviewMode
  onMode: (m: PreviewMode) => void
  /** Token CSS for the static document */
  tokenCss: string
  /** Compiled Tailwind CSS, when Tailwind output is shown */
  tailwindCss: string | null
  tailwindState: 'idle' | 'loading' | 'ready' | 'error'
  fullscreen: boolean
  onFullscreen: (v: boolean) => void
}

/** Width the panel has, so a wider viewport can be scaled down to fit instead of cropped */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** While the preview covers the page, Tab and Shift+Tab cycle through its own controls only */
function keepFocusInside(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== 'Tab') return
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button, select, input, iframe, [tabindex]:not([tabindex="-1"])')).filter((el) => !el.hasAttribute('disabled'))
  if (!items.length) return
  const first = items[0], last = items[items.length - 1]
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
}

export function PreviewPanel(p: PreviewProps) {
  const { def, ds, theme, out, pick, viewport, mode } = p
  const width = VIEWPORTS.find((v) => v.id === viewport)?.width ?? 1280
  const [boxRef, boxWidth] = useWidth<HTMLDivElement>()
  const scale = boxWidth ? Math.min(1, (boxWidth - 2) / width) : 1
  const [frameHeight, setFrameHeight] = useState(160)

  const doc = useMemo(() => {
    if (!out || mode !== 'output') return null
    const picked = pickMarkup(def, out.preview.raw, pick)
    const tw = out.tailwind
    if (tw && !p.tailwindCss) return null
    const body = tw ? tailwindMarkup(picked, tw.map) : picked
    return previewDocument({ ds, themeId: theme.id, body, styles: [p.tokenCss, tw ? p.tailwindCss ?? '' : out.preview.css] })
  }, [out, mode, def, pick, ds, theme.id, p.tokenCss, p.tailwindCss])

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
      <SegmentedControl ariaLabel="Preview source" size="sm" value={mode} onChange={p.onMode} options={[{ value: 'live', label: 'Live' }, { value: 'output', label: 'Generated output' }]} />
      <Select aria-label="Variant" selectSize="sm" value={pick.variantId} onChange={(e) => p.onPick({ ...pick, variantId: e.target.value })} options={def.variants.map((v) => ({ value: v.id, label: v.name }))} className="w-[130px]" />
      {def.sizes.length > 1 && <Select aria-label="Size" selectSize="sm" value={pick.sizeId} onChange={(e) => p.onPick({ ...pick, sizeId: e.target.value })} options={def.sizes.map((s) => ({ value: s.id, label: s.name }))} className="w-[84px]" />}
      <Select aria-label="State" selectSize="sm" value={pick.state} onChange={(e) => p.onPick({ ...pick, state: e.target.value })} options={STATE_NAMES.filter((s) => def.states.includes(s)).map((s) => ({ value: s, label: s === 'default' ? 'Default state' : s }))} className="w-[124px]" />
      <IconButton className="ml-auto" label={p.fullscreen ? 'Exit full screen' : 'Full screen preview'} size="sm" onClick={() => p.onFullscreen(!p.fullscreen)}>{p.fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</IconButton>
    </div>
  )

  let body: React.ReactNode
  if (mode === 'live') {
    body = (
      <ErrorBoundary label="The preview">
        <DsPreview ds={ds} theme={theme} pinned className="rounded-control border border-line p-6" style={{ width, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: 'top left' }}>
          <ComponentRenderer def={def} ds={ds} theme={theme} ctx={{ variantId: pick.variantId, sizeId: pick.sizeId, state: pick.state as StateName, viewportWidth: width, library: p.library }} />
        </DsPreview>
      </ErrorBoundary>
    )
  } else if (out?.tailwind && p.tailwindState !== 'ready') {
    body = <p role="status" className="rounded-control border border-dashed border-line p-6 text-center text-[12.5px] text-ink-3">{p.tailwindState === 'error' ? 'The Tailwind compiler could not load, so the Tailwind output cannot be previewed. The live preview still works.' : 'Compiling the Tailwind utilities…'}</p>
  } else if (!doc) {
    body = <p role="status" className="rounded-control border border-dashed border-line p-6 text-center text-[12.5px] text-ink-3">These settings produce no output for this component; see Checks.</p>
  } else {
    body = (
      <>
      {!out?.supported && <p role="note" className="mb-2 text-[12px] text-amber-800">This is what these settings export, and it differs from the component; the reason is shown with the code.</p>}
      <div style={{ width, height: frameHeight * scale }}>
        <iframe
          title={`${def.name}: generated output`}
          sandbox="allow-same-origin"
          srcDoc={doc}
          onLoad={(e) => { const h = e.currentTarget.contentDocument?.documentElement.scrollHeight; if (h) setFrameHeight(Math.min(2000, h)) }}
          className="block rounded-control border border-line bg-white"
          style={{ width, height: frameHeight, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: 'top left' }}
        />
      </div>
      </>
    )
  }

  return (
    <section
      aria-label="Preview"
      {...(p.fullscreen ? { role: 'dialog', 'aria-modal': true } : {})}
      onKeyDown={p.fullscreen ? keepFocusInside : undefined}
      className={cx('flex min-h-0 flex-col bg-surface', p.fullscreen ? 'fixed inset-0 z-50' : 'h-full rounded-card border border-line')}
    >
      {toolbar}
      <div ref={boxRef} className="scrollbar-thin min-h-0 flex-1 overflow-auto p-4">
        <p className="mb-2 font-mono text-[11px] text-ink-4">{width}px{scale < 1 ? ` shown at ${Math.round(scale * 100)}%` : ''} · {theme.name} · {mode === 'live' ? `rendered from the definition · ${pick.state === 'default' ? 'hover, focus and clicks are live' : `${pick.state} held`}` : 'the exported markup and styles in a sandboxed frame, no script'}</p>
        {body}
      </div>
    </section>
  )
}
