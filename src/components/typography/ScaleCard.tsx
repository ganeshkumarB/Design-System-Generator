import { useState } from 'react'
import type { Typography } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { rescaleTypography, SCALE_RATIOS, sizeForStep, TYPE_STEPS } from '../../engine/typography'
import { Badge, Card, Field, NumberInput, Select } from '../../components/common'

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const isPreset = (ratio: number) => SCALE_RATIOS.some((r) => r.value === ratio)

export function ScaleCard({ typography }: { typography: Typography }) {
  const { updateActive } = useDesignSystem()
  const [custom, setCustom] = useState(() => !isPreset(typography.scaleRatio))
  const rescale = (base: number, ratio: number) => updateActive((ds) => ({ ...ds, typography: rescaleTypography(ds.typography, base, ratio) }))

  return (
    <Card title="Scale" description="Sizes are base × ratio^step. Weight, leading and tracking are untouched when the scale changes.">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Base size" htmlFor="scale-base" hint="12–20 px">
          <NumberInput id="scale-base" value={typography.baseSize} min={12} max={20} step={1} unit="px" onChange={(v) => rescale(clamp(Math.round(v), 12, 20), typography.scaleRatio)} />
        </Field>
        <Field label="Ratio" htmlFor="scale-ratio" hint={custom ? '1.05–1.8' : 'Musical interval'}>
          <Select
            id="scale-ratio"
            value={custom ? 'custom' : String(typography.scaleRatio)}
            onChange={(e) => {
              if (e.target.value === 'custom') { setCustom(true); return }
              setCustom(false)
              rescale(typography.baseSize, Number(e.target.value))
            }}
            options={[...SCALE_RATIOS.map((r) => ({ value: String(r.value), label: r.label })), { value: 'custom', label: 'Custom…' }]}
          />
        </Field>
        {custom && (
          <Field label="Custom ratio" htmlFor="scale-ratio-custom" className="col-span-2">
            <NumberInput id="scale-ratio-custom" value={typography.scaleRatio} min={1.05} max={1.8} step={0.001} onChange={(v) => rescale(typography.baseSize, clamp(Number(v.toFixed(3)), 1.05, 1.8))} />
          </Field>
        )}
      </div>
      <table className="mt-4 w-full text-[12.5px]">
        <caption className="sr-only">Resulting sizes per type style</caption>
        <thead>
          <tr className="text-left text-[11.5px] text-ink-3">
            <th scope="col" className="pb-1.5 font-medium">Style</th>
            <th scope="col" className="pb-1.5 text-right font-medium">Step</th>
            <th scope="col" className="pb-1.5 text-right font-medium">Size</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {typography.styles.map((s) => {
            const step = TYPE_STEPS.find((d) => d.id === s.id)?.step
            const scaled = step === undefined ? s.fontSize : sizeForStep(typography.baseSize, typography.scaleRatio, step)
            const edited = scaled !== s.fontSize
            return (
              <tr key={s.id}>
                <td className="py-1 text-ink">{s.name}</td>
                <td className="tabular py-1 text-right font-mono text-[12px] text-ink-3">{step === undefined ? '—' : step > 0 ? `+${step}` : step}</td>
                <td className="tabular py-1 text-right font-mono text-[12px] text-ink">
                  {edited && <Badge tone="warning" className="mr-2">edited · scale {scaled}px</Badge>}
                  {s.fontSize}px
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Card>
  )
}
