import { Plus, Trash2 } from 'lucide-react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import type { GradientStop, GradientValue } from '../types/component.types'
import { Button, Field, IconButton, Input, Select } from '../../components/common'
import { gradientToCss, resolveTokenValue } from '../engine'
import { TokenField } from './TokenField'

const DEFAULT_GRADIENT: GradientValue = { type: 'linear', angle: 135, stops: [{ color: '{color.interactive.primary}' }, { color: '{color.interactive.primary-active}' }] }
const COLOR_CATEGORIES = ['Colors'] as const

/**
 * Structured gradient editor: type, angle and colour stops. Every stop is a token reference (or a literal the
 * validator flags), so the generated CSS stays `linear-gradient(…, var(--…), var(--…))`. A gradient keeps at least two stops.
 */
export function GradientField({ value, onChange, ds, theme, idPrefix }: { value: GradientValue | undefined; onChange: (v: GradientValue | undefined) => void; ds: DesignSystem; theme: Theme; idPrefix: string }) {
  if (!value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-control border border-dashed border-line-strong px-2.5 py-2">
        <p className="text-[11.5px] text-ink-3">No gradient. The background colour is used.</p>
        <Button size="xs" variant="ghost" icon={<Plus size={12} />} onClick={() => onChange(structuredClone(DEFAULT_GRADIENT))}>Add gradient</Button>
      </div>
    )
  }
  const stops = value.stops
  const setStop = (i: number, patch: Partial<GradientStop>) => onChange({ ...value, stops: stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  const setPosition = (i: number, raw: string) => {
    const next = { ...stops[i] }
    if (raw === '') delete next.position
    else next.position = Math.max(0, Math.min(100, Number(raw)))
    onChange({ ...value, stops: stops.map((s, j) => (j === i ? next : s)) })
  }
  const preview = gradientToCss(value, (v) => resolveTokenValue(ds, theme, v))
  return (
    <fieldset className="flex flex-col gap-2 rounded-control border border-line bg-slate-50 p-2.5">
      <legend className="px-1 text-[11.5px] font-medium text-ink-3">Gradient</legend>
      <div className="h-8 rounded-[6px] border border-line" style={{ backgroundImage: preview || undefined }} role="img" aria-label={`Gradient preview: ${value.type}, ${stops.length} stops`} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Type" htmlFor={`${idPrefix}-grad-type`}><Select id={`${idPrefix}-grad-type`} selectSize="sm" value={value.type} onChange={(e) => onChange({ ...value, type: e.target.value as GradientValue['type'] })} options={[{ value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }]} /></Field>
        <Field label="Angle (degrees)" htmlFor={`${idPrefix}-grad-angle`} hint={value.type === 'radial' ? 'Linear gradients only' : undefined}><Input id={`${idPrefix}-grad-angle`} inputSize="sm" type="number" min={0} max={360} step={5} disabled={value.type === 'radial'} value={value.angle ?? 135} onChange={(e) => onChange({ ...value, angle: Number(e.target.value) })} /></Field>
      </div>
      <ol className="flex flex-col gap-2">
        {stops.map((stop, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_64px_auto] items-end gap-1.5">
            <TokenField label={`Stop ${i + 1} colour`} value={stop.color} onChange={(v) => setStop(i, { color: v ?? '' })} ds={ds} theme={theme} categories={COLOR_CATEGORIES} swatch />
            <div className="flex flex-col gap-1">
              <label htmlFor={`${idPrefix}-grad-pos-${i}`} className="text-[11.5px] font-medium text-ink-3">At %</label>
              <Input id={`${idPrefix}-grad-pos-${i}`} inputSize="sm" type="number" min={0} max={100} placeholder="auto" value={stop.position ?? ''} onChange={(e) => setPosition(i, e.target.value)} />
            </div>
            <IconButton label={stops.length <= 2 ? 'A gradient needs at least two stops' : `Remove stop ${i + 1}`} size="sm" disabled={stops.length <= 2} onClick={() => onChange({ ...value, stops: stops.filter((_, j) => j !== i) })}><Trash2 size={13} /></IconButton>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button size="xs" variant="ghost" icon={<Plus size={12} />} onClick={() => onChange({ ...value, stops: [...stops, { color: stops[stops.length - 1]?.color ?? '{color.interactive.primary}' }] })}>Add stop</Button>
        <Button size="xs" variant="ghost" icon={<Trash2 size={12} />} onClick={() => onChange(undefined)}>Remove gradient</Button>
      </div>
    </fieldset>
  )
}
