import { useId } from 'react'
import { Field, Input, NumberInput, SegmentedControl, Select, Switch } from '../../components/common'
import type { ComponentDef, OptionDef, PlayProps, PropValue } from '../../components/ui-library'

export function OptionControl({ opt, value, onChange }: { opt: OptionDef; value: PropValue | undefined; onChange: (v: PropValue) => void }) {
  const id = useId()
  switch (opt.type) {
    case 'select':
      return (
        <Field label={opt.label} htmlFor={id}>
          <Select id={id} selectSize="sm" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} options={opt.options} />
        </Field>
      )
    case 'segmented':
      return (
        <Field label={<span id={id}>{opt.label}</span>}>
          <SegmentedControl ariaLabel={opt.label} size="sm" value={String(value ?? '')} onChange={onChange} options={opt.options} className="w-full justify-stretch [&>button]:flex-1" />
        </Field>
      )
    case 'switch':
      return <Switch id={id} label={opt.label} description={opt.description} checked={Boolean(value)} onChange={onChange} />
    case 'text':
      return (
        <Field label={opt.label} htmlFor={id}>
          <Input id={id} inputSize="sm" value={String(value ?? '')} placeholder={opt.placeholder} onChange={(e) => onChange(e.target.value)} />
        </Field>
      )
    case 'number':
      return (
        <Field label={opt.label} htmlFor={id}>
          <NumberInput id={id} inputSize="sm" value={Number(value ?? opt.min)} min={opt.min} max={opt.max} step={opt.step} unit={opt.unit} onChange={(v) => onChange(Math.min(opt.max, Math.max(opt.min, v)))} />
        </Field>
      )
    case 'range': {
      const n = Number(value ?? opt.min)
      return (
        <Field label={<span className="flex items-center justify-between">{opt.label}<span className="tabular font-mono text-[11.5px] text-ink-3">{n}{opt.unit ?? ''}</span></span>} htmlFor={id}>
          <input id={id} type="range" min={opt.min} max={opt.max} step={opt.step ?? 1} value={n} onChange={(e) => onChange(Number(e.target.value))} className="h-5 w-full accent-accent-600" />
        </Field>
      )
    }
  }
}

/** Every option of a component as a vertical form */
export function OptionsPanel({ def, props, setProp, className }: { def: ComponentDef; props: PlayProps; setProp: (key: string, value: PropValue) => void; className?: string }) {
  return (
    <div className={className} role="group" aria-label={`${def.name} options`}>
      {def.options.map((opt) => (
        <OptionControl key={opt.key} opt={opt} value={props[opt.key]} onChange={(v) => setProp(opt.key, v)} />
      ))}
    </div>
  )
}

/** True when the playground props differ from the component defaults */
export function isDirty(def: ComponentDef, props: PlayProps): boolean {
  const keys = new Set([...Object.keys(def.defaults), ...Object.keys(props)])
  for (const k of keys) if (props[k] !== def.defaults[k]) return true
  return false
}
