import { useMemo, useState } from 'react'
import { ArrowLeft, Check, Code2, Download, Eye, Save, ShieldCheck, TriangleAlert } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Tabs } from '../../components/common'
import { ComponentLibrary } from '../../component-generator/builder/ComponentLibrary'
import { ComponentCanvas } from '../../component-generator/builder/ComponentCanvas'
import { PropertyEditor } from '../../component-generator/builder/PropertyEditor'
import { VariantEditor } from '../../component-generator/builder/VariantEditor'
import { CompositionBuilder } from '../../component-generator/builder/CompositionBuilder'
import { applyFix, createComponent, generateDocs, validateComponent } from '../../component-generator/engine'
import { galleryItemById } from '../../component-generator/gallery'
import { useBuilder } from './useBuilder'
import { DocsEditor } from './DocsEditor'
import { cx } from '../../utils/format'

type Panel = 'properties' | 'variants' | 'tree' | 'docs' | 'validation'

export default function ComponentBuilderPage({ onNavigate, composition }: { onNavigate: (id: RouteId) => void; composition?: boolean }) {
  const b = useBuilder({ composition })
  const { toast } = useToast()
  const [panel, setPanel] = useState<Panel>(composition ? 'tree' : 'properties')
  const theme = b.ds.themes.find((t) => t.id === b.canvas.themeId) ?? b.ds.themes[0]
  const validation = useMemo(() => validateComponent(b.def, b.ds, b.library), [b.def, b.ds, b.library])

  const [previewing, setPreviewing] = useState(false)
  const origin = b.def.galleryId ? galleryItemById(b.def.galleryId) : undefined
  const galleryHref = origin ? `#/cg-gallery?cat=${origin.category}` : '#/cg-gallery'
  const saved = b.isSaved && !b.dirty
  const step = saved ? 4 : previewing ? 3 : 2

  const save = () => { const next = b.save(); toast({ title: `Saved "${next.name}"`, description: `${next.variants.length} variants · ${next.sizes.length} sizes` }) }

  return (
    <div className="flex h-[calc(100vh-7rem)] min-h-[560px] flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-accent-700">{composition ? 'Composition builder' : 'Component builder'}</p>
          <h1 className="flex items-center gap-2 text-[22px] font-semibold leading-7 tracking-[-0.02em] text-ink">{b.def.name || 'Untitled component'}{b.isSaved ? <Badge tone={b.dirty ? 'warning' : 'success'}>{b.dirty ? 'unsaved changes' : 'saved'}</Badge> : <Badge>draft</Badge>}{validation.errors > 0 && <Badge tone="danger"><TriangleAlert size={10} className="mr-1" aria-hidden />{validation.errors} error{validation.errors === 1 ? '' : 's'}</Badge>}</h1>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" icon={<ShieldCheck size={13} />} onClick={() => setPanel('validation')}>Validate</Button>
          <Button size="sm" variant="secondary" icon={<Code2 size={13} />} onClick={() => { const next = b.save(); window.location.hash = `#/cg-export?id=${next.id}` }}>Export code</Button>
          <Button size="sm" variant="primary" icon={<Save size={13} />} onClick={save} disabled={b.isSaved && !b.dirty}>{b.isSaved ? 'Save' : 'Save to My Components'}</Button>
        </div>
      </div>

      {!composition && (
        <nav aria-label="Steps from gallery to saved component">
          <ol className="flex flex-wrap items-center gap-x-1 gap-y-1 text-[12.5px]">
            <FlowStep n={1} label={origin ? `Style: ${origin.name}` : 'Choose a style'} status="done"><a href={galleryHref} className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-ink-2 underline decoration-line-strong underline-offset-2 hover:text-ink"><ArrowLeft size={11} aria-hidden />{origin ? 'Back to gallery' : 'Browse gallery'}</a></FlowStep>
            <FlowStep n={2} label="Customize" status={step === 2 ? 'current' : 'done'}>{previewing && <button type="button" className="rounded-[6px] px-1.5 py-0.5 text-ink-2 underline decoration-line-strong underline-offset-2 hover:text-ink" onClick={() => setPreviewing(false)}>Edit again</button>}</FlowStep>
            <FlowStep n={3} label="Preview" status={step === 3 ? 'current' : step > 3 ? 'done' : 'todo'}>{!previewing && <button type="button" className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-ink-2 underline decoration-line-strong underline-offset-2 hover:text-ink" onClick={() => setPreviewing(true)}><Eye size={11} aria-hidden />Open live preview</button>}</FlowStep>
            <FlowStep n={4} label={saved ? 'Saved to My Components' : 'Save'} status={saved ? 'done' : 'todo'} last />
          </ol>
        </nav>
      )}

      <div className={cx('grid min-h-0 flex-1 grid-cols-1 gap-3', previewing ? 'grid-rows-[auto_minmax(0,1fr)]' : 'lg:grid-cols-[232px_minmax(0,1fr)_340px]')}>
        {previewing && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface px-3 py-2">
            <p className="text-[12.5px] text-ink-2">Live preview. Switch variant, size, state, viewport and theme in the canvas bar; nothing is selected or edited here.</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="ghost" icon={<ArrowLeft size={13} />} onClick={() => setPreviewing(false)}>Back to customize</Button>
              <Button size="sm" variant="primary" icon={<Save size={13} />} onClick={save} disabled={saved}>{saved ? 'Saved' : b.isSaved ? 'Save' : 'Save to My Components'}</Button>
            </div>
          </div>
        )}
        {!previewing && <div className="hidden min-h-0 rounded-card border border-line bg-surface p-2.5 lg:block">
          <ComponentLibrary saved={b.saved} currentId={b.isSaved ? b.def.id : null} onTemplate={(t) => { b.load(t.build()); toast({ title: `Loaded template "${t.name}"`, description: 'Save it to keep your changes.' }) }} onSaved={(c) => b.load(c)} onScratch={() => b.load(createComponent({ name: 'New component', category: 'custom', kind: 'stack' }))} />
        </div>}
        <ComponentCanvas def={b.def} ds={b.ds} canvas={b.canvas} onCanvas={b.setCanvas} library={b.library} selectedNodeId={b.selectedNodeId} onSelectNode={b.setSelectedNodeId} interactive={previewing} />
        {!previewing && <aside className="flex min-h-0 flex-col rounded-card border border-line bg-surface" aria-label="Property editor">
          <div className="border-b border-line px-2 pt-2">
            <Tabs ariaLabel="Editor panels" value={panel} onChange={setPanel} items={[{ id: 'properties', label: 'Props' }, { id: 'variants', label: 'Variants' }, { id: 'tree', label: 'Tree' }, { id: 'docs', label: 'Docs' }, { id: 'validation', label: 'Checks', count: validation.issues.length || undefined }]} />
          </div>
          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-3">
            {panel === 'properties' && <PropertyEditor def={b.def} onChange={b.setDef} nodeId={b.selectedNodeId} ds={b.ds} theme={theme} />}
            {panel === 'variants' && <VariantEditor def={b.def} onChange={b.setDef} variantId={b.canvas.variantId} onSelectVariant={(id) => b.setCanvas({ variantId: id })} sizeId={b.canvas.sizeId} onSelectSize={(id) => b.setCanvas({ sizeId: id })} ds={b.ds} theme={theme} state={b.canvas.state} onState={(s) => b.setCanvas({ state: s })} />}
            {panel === 'tree' && <CompositionBuilder def={b.def} onChange={b.setDef} selectedId={b.selectedNodeId} onSelect={b.setSelectedNodeId} library={b.saved} />}
            {panel === 'docs' && <DocsEditor def={b.def} onChange={b.setDef} onRegenerate={() => b.setDef({ ...b.def, docs: generateDocs(b.def, b.ds) })} />}
            {panel === 'validation' && (
              <div className="flex flex-col gap-2">
                <p className={cx('text-[12.5px]', validation.valid ? 'text-emerald-700' : 'text-ink-2')}>{validation.valid ? <span className="inline-flex items-center gap-1"><Check size={13} aria-hidden />Every check passes.</span> : `${validation.errors} error${validation.errors === 1 ? '' : 's'} · ${validation.warnings} warning${validation.warnings === 1 ? '' : 's'}`}</p>
                <ul className="flex flex-col gap-1.5">
                  {validation.issues.map((i) => (
                    <li key={i.id} className={cx('rounded-control border px-2.5 py-2 text-[12.5px]', i.severity === 'error' ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50')}>
                      <p className="text-ink">{i.message}</p>
                      <p className="mt-0.5 font-mono text-[10.5px] text-ink-4">{i.path}</p>
                      {i.fix && <Button size="xs" variant="subtle" className="mt-1.5" onClick={() => { b.setDef(applyFix(b.def, i, b.ds)); toast({ title: i.fix!.label }) }}>{i.fix.label}</Button>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>}
      </div>
      <p className="text-[11.5px] text-ink-4"><Download size={11} className="mr-1 inline" aria-hidden />Drafts autosave in this browser; Save adds the component to My Components. Nothing you build here is overwritten without saving. <button type="button" className="underline" onClick={() => onNavigate('cg-library')}>Open My Components</button></p>
    </div>
  )
}

/** One step of the gallery to save flow; the status is in the text as well as the styling */
function FlowStep({ n, label, status, last, children }: { n: number; label: string; status: 'done' | 'current' | 'todo'; last?: boolean; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-1" aria-current={status === 'current' ? 'step' : undefined}>
      <span className={cx('inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular', status === 'current' ? 'bg-accent-100 text-accent-800' : status === 'done' ? 'bg-slate-100 text-ink-2' : 'border border-line text-ink-3')}>{status === 'done' ? <Check size={11} aria-hidden /> : n}</span>
      <span className={cx(status === 'current' ? 'font-medium text-ink' : status === 'done' ? 'text-ink-2' : 'text-ink-3')}>{label}<span className="sr-only">{status === 'done' ? ' (done)' : status === 'current' ? ' (current step)' : ' (not started)'}</span></span>
      {children}
      {!last && <span aria-hidden className="mx-1 text-ink-4">/</span>}
    </li>
  )
}
