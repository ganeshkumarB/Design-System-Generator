import { RotateCcw } from 'lucide-react'
import type { FontSlot, TypeStyle, Typography } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { FONT_WEIGHTS, rescaleTypography } from '../../engine/typography'
import { Button, Card, NumberInput, Select } from '../../components/common'

const FAMILY_OPTIONS: { value: FontSlot; label: string }[] = [
  { value: 'heading', label: 'Heading' },
  { value: 'body', label: 'Body' },
  { value: 'mono', label: 'Mono' },
]
const WEIGHT_OPTIONS = FONT_WEIGHTS.map((w) => ({ value: String(w), label: String(w) }))
const TRANSFORM_OPTIONS = [{ value: 'none', label: 'None' }, { value: 'uppercase', label: 'Uppercase' }]

const th = 'px-2 pb-2 text-left text-[11.5px] font-medium text-ink-3 first:pl-0 last:pr-0'
const td = 'px-1.5 py-1 first:pl-0 last:pr-0'

export function TypeStylesTable({ typography }: { typography: Typography }) {
  const { updateActive } = useDesignSystem()
  const { toast } = useToast()

  const update = (index: number, patch: Partial<TypeStyle>) =>
    updateActive((ds) => ({ ...ds, typography: { ...ds.typography, styles: ds.typography.styles.map((s, i) => (i === index ? { ...s, ...patch } : s)) } }))

  const resetSizes = () => {
    updateActive((ds) => ({ ...ds, typography: rescaleTypography(ds.typography, ds.typography.baseSize, ds.typography.scaleRatio) }))
    toast({ title: 'Sizes reset to the scale', description: `${typography.baseSize}px × ${typography.scaleRatio}` })
  }

  return (
    <Card
      padded={false}
      title="Type styles"
      description="Each row is a named text style exported as text.{id}.* tokens."
      actions={<Button size="xs" icon={<RotateCcw size={13} />} onClick={resetSizes}>Reset sizes to scale</Button>}
    >
      <div className="overflow-x-auto px-5 py-4">
        <table className="w-full min-w-[720px] border-separate border-spacing-0">
          <caption className="sr-only">Type styles: edit family, size, weight, line height, letter spacing and transform</caption>
          <thead>
            <tr>
              <th scope="col" className={th}>Name</th>
              <th scope="col" className={th}>Family</th>
              <th scope="col" className={th}>Size</th>
              <th scope="col" className={th}>Weight</th>
              <th scope="col" className={th}><abbr title="Line height, unitless" className="no-underline">Leading</abbr></th>
              <th scope="col" className={th}><abbr title="Letter spacing in em" className="no-underline">Tracking</abbr></th>
              <th scope="col" className={th}>Case</th>
            </tr>
          </thead>
          <tbody>
            {typography.styles.map((s, i) => (
              <tr key={s.id}>
                <th scope="row" className={`${td} whitespace-nowrap text-left text-[12.5px] font-medium text-ink`}>
                  {s.name}
                  <span className="block font-mono text-[10.5px] font-normal text-ink-4">{s.id}</span>
                </th>
                <td className={td}>
                  <Select selectSize="sm" aria-label={`${s.name} font family`} value={s.font} options={FAMILY_OPTIONS} onChange={(e) => update(i, { font: e.target.value as FontSlot })} className="w-[120px]" />
                </td>
                <td className={td}>
                  <NumberInput inputSize="sm" aria-label={`${s.name} size in pixels`} value={s.fontSize} min={8} max={160} step={1} unit="px" onChange={(v) => update(i, { fontSize: Math.max(8, Math.round(v)) })} className="w-[88px]" />
                </td>
                <td className={td}>
                  <Select selectSize="sm" aria-label={`${s.name} weight`} value={String(s.fontWeight)} options={WEIGHT_OPTIONS} onChange={(e) => update(i, { fontWeight: Number(e.target.value) })} className="w-[88px]" />
                </td>
                <td className={td}>
                  <NumberInput inputSize="sm" aria-label={`${s.name} line height`} value={s.lineHeight} min={0.8} max={2.5} step={0.05} onChange={(v) => update(i, { lineHeight: Number(v.toFixed(2)) })} className="w-[80px]" />
                </td>
                <td className={td}>
                  <NumberInput inputSize="sm" aria-label={`${s.name} letter spacing in em`} value={s.letterSpacing} min={-0.1} max={0.3} step={0.005} unit="em" onChange={(v) => update(i, { letterSpacing: Number(v.toFixed(3)) })} className="w-[116px]" />
                </td>
                <td className={td}>
                  <Select selectSize="sm" aria-label={`${s.name} text transform`} value={s.textTransform ?? 'none'} options={TRANSFORM_OPTIONS} onChange={(e) => update(i, { textTransform: e.target.value as TypeStyle['textTransform'] })} className="w-[120px]" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
