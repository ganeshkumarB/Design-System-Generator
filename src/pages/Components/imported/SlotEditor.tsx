/**
 * "Tokens used": one row per visual slot of an imported component. Each slot is a component token;
 * choosing a token or a literal here edits that token, so the preview and every export follow.
 */
import { useMemo, useState } from 'react'
import { Palette, RotateCcw } from 'lucide-react'
import type { ComponentSlot, ComponentSlotKey, DesignSystem, ImportedComponent } from '../../../types/designSystem'
import { Badge, Button, ColorSwatch, Input, Select } from '../../../components/common'
import { TokenValuePicker } from '../../../components/tokens/TokenValuePicker'
import { useDesignSystem } from '../../../store/designSystemStore'
import { resolveValue } from '../../../engine/tokenModel'
import { getTheme } from '../../../engine/resolve'
import { SLOT_LABEL } from '../../../engine/componentDetect'
import { resetToDetected, setSlot, slotValue } from '../../../engine/importedComponents'

const COLOUR = new Set<ComponentSlotKey>(['background', 'text', 'border', 'hover'])

function optionsFor(ds: DesignSystem, key: ComponentSlotKey): Array<{ value: string; label: string }> {
  if (COLOUR.has(key)) return Object.keys(getTheme(ds).semantic).sort().map((n) => ({ value: `{color.${n}}`, label: `color.${n}` }))
  if (key === 'padding') return ds.spacing.map((s) => ({ value: `{spacing.${s.name}}`, label: `spacing.${s.name} · ${s.value}px` }))
  if (key === 'radius') return ds.radius.map((r) => ({ value: `{radius.${r.id}}`, label: `radius.${r.id} · ${r.value >= 999 ? 'full' : `${r.value}px`}` }))
  if (key === 'shadow') return [{ value: 'none', label: 'none' }, ...ds.shadows.map((s) => ({ value: `{shadow.${s.id}}`, label: `shadow.${s.id}${s.generated ? ' · generated' : ''}` }))]
  return ds.typography.styles.map((s) => ({ value: `{text.${s.id}.size}`, label: `${s.name} · ${s.fontSize}px` }))
}

/** `{color.primary.600}` → `primary.600` for the shade picker; anything else is shown as its resolved colour */
const pickerValue = (value: string, resolved: string) => /^\{color\.([a-z0-9-]+)\.(\d+)\}$/.exec(value)?.slice(1).join('.') ?? resolved

function SlotRow({ c, slot }: { c: ImportedComponent; slot: ComponentSlot }) {
  const { active, activeTheme, updateActive } = useDesignSystem()
  const [picking, setPicking] = useState(false)
  const [custom, setCustom] = useState<string | null>(null)
  const value = slotValue(active, slot.token) ?? slot.detected
  const resolved = String(resolveValue(active, activeTheme, value)?.resolved ?? value)
  const options = useMemo(() => optionsFor(active, slot.key), [active, slot.key])
  const isToken = options.some((o) => o.value === value)
  const edited = value !== slot.detected
  const id = `slot-${c.id}-${slot.key}`
  const set = (v: string) => updateActive((ds) => setSlot(ds, c.id, slot.key, v))
  const applyCustom = () => { if (custom !== null && custom.trim()) set(custom.trim()); setCustom(null) }

  return (
    <li className="grid gap-x-4 gap-y-2 py-3 sm:grid-cols-[150px_minmax(0,1fr)]">
      <div className="min-w-0">
        <label htmlFor={id} className="text-[13px] font-medium text-ink">{SLOT_LABEL[slot.key]}</label>
        <p className="truncate font-mono text-[11px] text-ink-3" title={slot.token}>{slot.token}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {COLOUR.has(slot.key) && <ColorSwatch color={resolved} size={22} rounded={5} title={resolved} />}
          <Select
            id={id}
            selectSize="sm"
            className="min-w-0 flex-1 basis-[200px]"
            value={isToken ? value : '__custom'}
            onChange={(e) => { if (e.target.value === '__custom') setCustom(isToken ? '' : value); else set(e.target.value) }}
            options={[...(isToken ? [] : [{ value: '__custom', label: `Literal · ${value}` }]), ...options, ...(isToken ? [{ value: '__custom', label: 'Literal value…' }] : [])]}
          />
          {COLOUR.has(slot.key) && <Button size="xs" variant="ghost" icon={<Palette size={13} aria-hidden />} onClick={() => setPicking(true)}>Shade or hex</Button>}
          <Button size="xs" variant="ghost" icon={<RotateCcw size={12} aria-hidden />} disabled={!edited} onClick={() => updateActive((ds) => resetToDetected(ds, c.id, slot.key))} aria-label={`Reset ${SLOT_LABEL[slot.key].toLowerCase()} to detected`}>Reset</Button>
        </div>
        {custom !== null && (
          <div className="flex items-center gap-2">
            <Input inputSize="sm" mono autoFocus value={custom} aria-label={`Literal ${SLOT_LABEL[slot.key].toLowerCase()}`} placeholder={COLOUR.has(slot.key) ? '#1f2937' : slot.key === 'shadow' ? '0 1px 2px rgba(0,0,0,.1)' : '12px'} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') applyCustom(); if (e.key === 'Escape') setCustom(null) }} className="max-w-[260px]" />
            <Button size="xs" variant="primary" onClick={applyCustom}>Apply</Button>
            <Button size="xs" variant="ghost" onClick={() => setCustom(null)}>Cancel</Button>
          </div>
        )}
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-ink-3">
          <span>Resolves to <span className="font-mono text-ink-2">{resolved}</span></span>
          <span aria-hidden>·</span>
          <span>In code <span className="font-mono text-ink-2">{slot.raw.replace(/^tw:/, '')}</span>{slot.source && <> at <span className="font-mono">{slot.source.file}{slot.source.line ? `:${slot.source.line}` : ''}</span></>}</span>
          {edited && <Badge tone="accent">Edited</Badge>}
        </p>
      </div>
      {COLOUR.has(slot.key) && (
        <TokenValuePicker
          open={picking}
          onClose={() => setPicking(false)}
          tokenName={slot.token}
          description={`${SLOT_LABEL[slot.key]} of ${c.name}`}
          value={pickerValue(value, resolved)}
          colors={active.colors}
          counterpart={null}
          onChange={(v) => set(/^#/.test(v) ? v : `{color.${v}}`)}
        />
      )}
    </li>
  )
}

export function SlotEditor({ c }: { c: ImportedComponent }) {
  const { active, updateActive } = useDesignSystem()
  const anyEdited = c.slots.some((s) => (slotValue(active, s.token) ?? s.detected) !== s.detected)
  if (!c.slots.length) return <p className="text-[13px] text-ink-3">No colours, spacing, radius, shadow or font size were found in this component's styles, so there is nothing to map. Styles from a UI library or global CSS outside the scan are not visible to it.</p>
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12.5px] text-ink-3">Each value is a component token. Changes apply to the preview and the CSS and JSON exports.</p>
        <Button size="xs" variant="ghost" icon={<RotateCcw size={12} aria-hidden />} disabled={!anyEdited} onClick={() => updateActive((ds) => resetToDetected(ds, c.id))}>Reset all to detected</Button>
      </div>
      <ul className="divide-y divide-line">{c.slots.map((s) => <SlotRow key={s.key} c={c} slot={s} />)}</ul>
    </div>
  )
}
