import { useId, useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button, Card, DsPreview, Field, Input, Select } from '../../components/common'
import { ThemeToggle } from '../../components/ui-library'
import { generateShadows } from '../../engine/tokens'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import type { DesignStyle } from '../../types/designSystem'

type Intensity = 'subtle' | 'default' | 'strong'

const INTENSITY_OPTIONS = [
  { value: 'subtle', label: 'Subtle' },
  { value: 'default', label: 'Default' },
  { value: 'strong', label: 'Strong' },
]

function isValidShadow(value: string): boolean {
  const v = value.trim()
  if (!v) return false
  return typeof CSS === 'undefined' || !('supports' in CSS) ? true : CSS.supports('box-shadow', v)
}

export function ElevationCard() {
  const { active, updateActive } = useDesignSystem()
  const { toast } = useToast()
  const [intensity, setIntensity] = useState<Intensity>('default')
  const intensityId = useId()

  const shadowColor = useMemo(() => (active.colors.find((c) => c.role === 'neutral') ?? active.colors[0]).scale['950'], [active.colors])

  const regenerate = (level: Intensity) => {
    const style: DesignStyle = level === 'subtle' ? 'minimal' : level === 'strong' ? 'bold' : active.input.style
    updateActive((ds) => ({ ...ds, shadows: generateShadows(shadowColor, style) }))
    toast({ title: level === 'default' ? `Shadows regenerated from the ${active.input.style} style` : `Shadows set to ${level}` })
  }
  const setValue = (id: string, value: string) => updateActive((ds) => ({ ...ds, shadows: ds.shadows.map((s) => (s.id === id ? { id: s.id, name: s.name, value } : s)) }))

  const cols = `repeat(${Math.max(1, active.shadows.length)}, minmax(160px, 1fr))`

  return (
    <Card
      title="Elevation"
      description="Five shadow steps tinted with the darkest neutral so they carry the brand. Edit the raw CSS or regenerate."
      actions={
        <>
          <ThemeToggle />
          <Field label={<span className="sr-only">Intensity preset</span>} htmlFor={intensityId} className="!gap-0">
            <Select id={intensityId} selectSize="sm" value={intensity} options={INTENSITY_OPTIONS} aria-label="Intensity preset" onChange={(e) => { const v = e.target.value as Intensity; setIntensity(v); regenerate(v) }} className="w-[120px]" />
          </Field>
          <Button size="sm" variant="secondary" icon={<RefreshCw size={14} />} onClick={() => { setIntensity('default'); regenerate('default') }}>Regenerate from style</Button>
        </>
      }
      padded={false}
    >
      <div className="scrollbar-thin overflow-x-auto">
        <div className="min-w-max px-5 pt-5">
          {/* Raised surfaces on the page background, the way the system stacks them: in a dark theme the
              surface and subtle background can be the same colour, and a dark shadow alone can't show depth */}
          <DsPreview ds={active} className="grid gap-6 rounded-[10px] px-6 py-7" style={{ gridTemplateColumns: cols, background: 'var(--ds-color-background-canvas)' }}>
            {active.shadows.map((s) => (
              <div key={s.id} className="flex justify-center">
                <div className="h-24 w-40" style={{ background: 'var(--ds-color-surface-raised)', boxShadow: `var(--ds-shadow-${s.id})`, borderRadius: 'var(--ds-radius-lg)', ...(s.generated && active.origin ? { outline: '1.5px dashed var(--ds-color-border-strong)', outlineOffset: 4 } : {}) }} role="img" aria-label={`${s.name} preview${s.generated && active.origin ? ', not found in the code' : ''}`} />
              </div>
            ))}
          </DsPreview>
        </div>
        <div className="grid min-w-max gap-6 px-11 pb-5 pt-3" style={{ gridTemplateColumns: cols }}>
          {active.shadows.map((s) => {
            const invalid = !isValidShadow(s.value)
            return (
              <div key={s.id} className="flex min-w-0 flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor={`shadow-${s.id}`} className="text-[12.5px] font-medium text-ink">{s.name}</label>
                  <code className="font-mono text-[11px] text-ink-3">--shadow-{s.id}</code>
                </div>
                <Input id={`shadow-${s.id}`} mono inputSize="sm" value={s.value} aria-invalid={invalid || undefined} onChange={(e) => setValue(s.id, e.target.value)} title={s.value} />
                {invalid && <p role="alert" className="text-[11.5px] text-red-600">Not a valid box-shadow value</p>}
                {s.generated && active.origin && <p className="text-[11.5px] text-ink-3">Not found in the code; generated to complete the scale. Editing it makes it yours.</p>}
              </div>
            )
          })}
        </div>
      </div>
    </Card>
  )
}
