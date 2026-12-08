import { useState } from 'react'
import { BookmarkPlus, Copy, Plus, Trash2 } from 'lucide-react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { Badge, Button, ConfirmDialog, Field, IconButton, Input, SegmentedControl, Select } from '../../components/common'
import { STATE_NAMES, type Breakpoint, type ComponentDefinition, type StateName } from '../types/component.types'
import { stylePresets, useStylePresets } from '../store/stylePresetStore'
import { addSize, addVariant, duplicateVariant, removeSize, removeVariant, renameSize, renameVariant, setSizeStyle, setVariantState, setVariantStyle } from '../engine'
import { StyleFields } from './StyleFields'
import { cx } from '../../utils/format'

const STATE_HINT: Record<StateName, string> = {
  default: 'Resting look of this variant.',
  hover: 'Applied while the pointer is over the component.',
  focus: 'Applied on keyboard focus. Keep a visible ring, border change or outline.',
  active: 'Applied while the component is pressed.',
  disabled: 'Applied when the component cannot be used.',
  loading: 'Applied while a request is in progress.',
}

/**
 * Variants, their responsive layers and state overrides, plus sizes. `state` is shared with the canvas so the
 * state being edited is the state being previewed.
 */
export function VariantEditor({ def, onChange, variantId, onSelectVariant, sizeId, onSelectSize, ds, theme, state: stateProp, onState }: { def: ComponentDefinition; onChange: (d: ComponentDefinition) => void; variantId: string; onSelectVariant: (id: string) => void; sizeId: string; onSelectSize: (id: string) => void; ds: DesignSystem; theme: Theme; state?: StateName; onState?: (s: StateName) => void }) {
  const [layer, setLayer] = useState<Breakpoint>('base')
  const [localState, setLocalState] = useState<StateName>('default')
  const requested = stateProp ?? localState
  const state: StateName = def.states.includes(requested) ? requested : 'default'
  const setState = (s: StateName) => { setLocalState(s); onState?.(s) }
  const [deleting, setDeleting] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [presetId, setPresetId] = useState('')
  const [announce, setAnnounce] = useState('')
  const presets = useStylePresets().filter((p) => p.kind === def.root.kind)
  const variant = def.variants.find((v) => v.id === variantId) ?? def.variants[0]
  const size = def.sizes.find((s) => s.id === sizeId) ?? def.sizes[0]
  const style = state === 'default' ? (variant.style[layer] ?? {}) : (variant.states[state] ?? {})
  const saveAsVariant = () => {
    const next = addVariant(def, newName.trim() || `${variant.name} custom`, variant.id)
    const added = next.variants[next.variants.length - 1]
    onChange(next)
    onSelectVariant(added.id)
    setNewName('')
    setAnnounce(`Saved "${added.name}" as a variant with the look and states of "${variant.name}".`)
  }
  const saveAsPreset = () => {
    const preset = stylePresets.add(newName.trim() || `${def.name} ${variant.name}`, def.root.kind, variant.style, variant.states)
    setPresetId(preset.id)
    setNewName('')
    setAnnounce(`Saved preset "${preset.name}". It can be added to any ${def.root.kind} component.`)
  }
  const applyPreset = () => {
    const preset = presets.find((p) => p.id === presetId)
    if (!preset) return
    const base = addVariant(def, preset.name)
    const added = base.variants[base.variants.length - 1]
    onChange({ ...base, variants: base.variants.map((v) => (v.id === added.id ? { ...v, style: structuredClone(preset.style), states: structuredClone(preset.states) } : v)) })
    onSelectVariant(added.id)
    setAnnounce(`Added preset "${preset.name}" as the variant "${added.name}".`)
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">Variants</h3>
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
        <form className="flex flex-col gap-2 rounded-control border border-line bg-slate-50 p-2.5" onSubmit={(e) => { e.preventDefault(); saveAsVariant() }}>
          <Field label="Save current style as" htmlFor="cg-var-new" hint={`Copies the look and every state of "${variant.name}" under a new name.`}><Input id="cg-var-new" inputSize="sm" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={`${variant.name} custom`} /></Field>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="submit" size="xs" variant="primary" icon={<Plus size={12} />}>Save as variant</Button>
            <Button size="xs" variant="ghost" icon={<BookmarkPlus size={12} />} onClick={saveAsPreset} title="Reusable in other components of the same kind">Save as preset</Button>
          </div>
          {presets.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Select aria-label="Style preset" selectSize="sm" value={presetId} onChange={(e) => setPresetId(e.target.value)} options={[{ value: '', label: 'Add from preset…' }, ...presets.map((p) => ({ value: p.id, label: p.name }))]} className="min-w-0 flex-1" />
              <Button size="xs" disabled={!presetId} onClick={applyPreset}>Add</Button>
              <IconButton label="Delete selected preset" size="sm" disabled={!presetId} onClick={() => { stylePresets.remove(presetId); setPresetId('') }}><Trash2 size={13} /></IconButton>
            </div>
          )}
          <p role="status" aria-live="polite" className="text-[11.5px] text-ink-3 empty:hidden">{announce}</p>
        </form>
        <div className="flex flex-col gap-1.5">
          <p id="cg-var-state-label" className="text-[11.5px] font-medium text-ink-3">Editing state of "{variant.name}"</p>
          <div role="group" aria-labelledby="cg-var-state-label" className="flex flex-wrap gap-1">
            {STATE_NAMES.filter((s) => def.states.includes(s)).map((s) => {
              const customised = s !== 'default' && Object.keys(variant.states[s] ?? {}).length > 0
              return <button key={s} type="button" aria-pressed={state === s} onClick={() => setState(s)} title={customised ? `${s}: has overrides` : undefined} className={cx('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[12px] capitalize', state === s ? 'border-accent-300 bg-accent-50 font-medium text-accent-800' : 'border-line bg-surface text-ink-2 hover:border-line-strong')}>{s}{customised && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />}{customised && <span className="sr-only"> (has overrides)</span>}</button>
            })}
          </div>
          <p className="text-[11.5px] text-ink-4">{STATE_HINT[state]}{state !== 'default' && onState ? ' The canvas is holding this state.' : ''}</p>
        </div>
        {state === 'default' && <SegmentedControl ariaLabel="Responsive layer" size="sm" value={layer} onChange={setLayer} options={[{ value: 'base', label: 'Base' }, { value: 'md', label: 'md' }, { value: 'lg', label: 'lg' }]} />}
        <StyleFields value={style} onChange={(patch) => onChange(state === 'default' ? setVariantStyle(def, variant.id, layer, patch) : setVariantState(def, variant.id, state, patch))} ds={ds} theme={theme} idPrefix={`var-${layer}-${state}`} compact={state !== 'default'} />
      </section>

      <section className="flex flex-col gap-2 border-t border-line pt-4">
        <h3 className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">Sizes <Button size="xs" variant="ghost" icon={<Plus size={12} />} onClick={() => { const next = addSize(def, `Size ${def.sizes.length + 1}`); onChange(next); onSelectSize(next.sizes[next.sizes.length - 1].id) }}>Add</Button></h3>
        <div className="flex flex-wrap gap-1">{def.sizes.map((s) => <button key={s.id} type="button" onClick={() => onSelectSize(s.id)} className={cx('rounded-full border px-2.5 py-0.5 text-[12px]', s.id === size.id ? 'border-ink bg-ink text-on-ink' : 'border-line bg-surface text-ink-2')}>{s.name}</button>)}</div>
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
