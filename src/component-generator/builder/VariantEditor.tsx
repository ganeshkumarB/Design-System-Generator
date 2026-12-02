import { useState } from 'react'
import { Copy, Plus, Trash2 } from 'lucide-react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { Badge, Button, ConfirmDialog, Field, IconButton, Input, SegmentedControl, Select } from '../../components/common'
import { STATE_NAMES, type Breakpoint, type ComponentDefinition, type StateName } from '../types/component.types'
import { addSize, addVariant, duplicateVariant, removeSize, removeVariant, renameSize, renameVariant, setSizeStyle, setVariantState, setVariantStyle } from '../engine'
import { StyleFields } from './StyleFields'
import { cx } from '../../utils/format'

export function VariantEditor({ def, onChange, variantId, onSelectVariant, sizeId, onSelectSize, ds, theme }: { def: ComponentDefinition; onChange: (d: ComponentDefinition) => void; variantId: string; onSelectVariant: (id: string) => void; sizeId: string; onSelectSize: (id: string) => void; ds: DesignSystem; theme: Theme }) {
  const [layer, setLayer] = useState<Breakpoint>('base')
  const [state, setState] = useState<StateName>('default')
  const [deleting, setDeleting] = useState<string | null>(null)
  const variant = def.variants.find((v) => v.id === variantId) ?? def.variants[0]
  const size = def.sizes.find((s) => s.id === sizeId) ?? def.sizes[0]
  const style = state === 'default' ? (variant.style[layer] ?? {}) : (variant.states[state] ?? {})

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h3 className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">Variants <Button size="xs" variant="ghost" icon={<Plus size={12} />} onClick={() => { const next = addVariant(def, `Variant ${def.variants.length + 1}`, variant.id); onChange(next); onSelectVariant(next.variants[next.variants.length - 1].id) }}>Add</Button></h3>
        <ul className="flex flex-col gap-1">
          {def.variants.map((v) => (
            <li key={v.id} className={cx('flex items-center gap-1 rounded-control border px-2 py-1', v.id === variant.id ? 'border-accent-300 bg-accent-50' : 'border-line')}>
              <button type="button" className="flex-1 truncate text-left text-[12.5px] text-ink" onClick={() => onSelectVariant(v.id)}>{v.name}{v.id === def.defaultVariantId && <Badge className="ml-1.5">default</Badge>}</button>
              <IconButton label={`Duplicate ${v.name}`} size="xs" onClick={() => onChange(duplicateVariant(def, v.id))}><Copy size={12} /></IconButton>
              <IconButton label={`Delete ${v.name}`} size="xs" onClick={() => setDeleting(v.id)} disabled={def.variants.length === 1}><Trash2 size={12} /></IconButton>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
          <Field label="Variant name" htmlFor="cg-var-name"><Input id="cg-var-name" inputSize="sm" value={variant.name} onChange={(e) => onChange(renameVariant(def, variant.id, e.target.value))} /></Field>
          <Button size="sm" variant="ghost" disabled={variant.id === def.defaultVariantId} onClick={() => onChange({ ...def, defaultVariantId: variant.id })}>Make default</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl ariaLabel="Responsive layer" size="sm" value={layer} onChange={(v) => { setLayer(v); setState('default') }} options={[{ value: 'base', label: 'Base' }, { value: 'md', label: 'md' }, { value: 'lg', label: 'lg' }]} />
          <Select aria-label="State" selectSize="sm" value={state} onChange={(e) => setState(e.target.value as StateName)} options={STATE_NAMES.filter((s) => def.states.includes(s)).map((s) => ({ value: s, label: s === 'default' ? 'Default' : `${s} override` }))} className="w-[150px]" />
        </div>
        <StyleFields value={style} onChange={(patch) => onChange(state === 'default' ? setVariantStyle(def, variant.id, layer, patch) : setVariantState(def, variant.id, state, patch))} ds={ds} theme={theme} idPrefix={`var-${layer}-${state}`} compact={state !== 'default'} />
      </section>

      <section className="flex flex-col gap-2 border-t border-line pt-4">
        <h3 className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">Sizes <Button size="xs" variant="ghost" icon={<Plus size={12} />} onClick={() => { const next = addSize(def, `Size ${def.sizes.length + 1}`); onChange(next); onSelectSize(next.sizes[next.sizes.length - 1].id) }}>Add</Button></h3>
        <div className="flex flex-wrap gap-1">{def.sizes.map((s) => <button key={s.id} type="button" onClick={() => onSelectSize(s.id)} className={cx('rounded-full border px-2.5 py-0.5 text-[12px]', s.id === size.id ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink-2')}>{s.name}</button>)}</div>
        <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2">
          <Field label="Size name" htmlFor="cg-size-name"><Input id="cg-size-name" inputSize="sm" value={size.name} onChange={(e) => onChange(renameSize(def, size.id, e.target.value))} /></Field>
          <Button size="sm" variant="ghost" disabled={size.id === def.defaultSizeId} onClick={() => onChange({ ...def, defaultSizeId: size.id })}>Default</Button>
          <IconButton label={`Delete size ${size.name}`} size="sm" disabled={def.sizes.length === 1} onClick={() => onChange(removeSize(def, size.id))}><Trash2 size={13} /></IconButton>
        </div>
        <StyleFields value={size.style} onChange={(patch) => onChange(setSizeStyle(def, size.id, patch))} ds={ds} theme={theme} idPrefix={`size-${size.id}`} compact />
      </section>

      <section className="flex flex-col gap-2 border-t border-line pt-4">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">States</h3>
        <div className="flex flex-wrap gap-1.5">{STATE_NAMES.map((s) => <button key={s} type="button" disabled={s === 'default'} aria-pressed={def.states.includes(s)} onClick={() => onChange({ ...def, states: def.states.includes(s) ? def.states.filter((x) => x !== s) : [...def.states, s] })} className={cx('rounded-full border px-2.5 py-0.5 text-[12px]', def.states.includes(s) ? 'border-accent-300 bg-accent-50 text-accent-800' : 'border-line bg-surface text-ink-3')}>{s}</button>)}</div>
        <p className="text-[11.5px] text-ink-4">Interactive components should keep hover, focus and disabled; the validator flags missing focus styling.</p>
      </section>

      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} tone="danger" title={`Delete variant “${def.variants.find((v) => v.id === deleting)?.name}”?`} description="Its styles and state overrides are removed. Nodes keep their own styles." confirmLabel="Delete variant" onConfirm={() => { if (deleting) { const next = removeVariant(def, deleting); onChange(next); onSelectVariant(next.defaultVariantId) } setDeleting(null) }} />
    </div>
  )
}
