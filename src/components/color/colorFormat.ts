import { formatHsl, formatOklch, formatRgb } from '../../engine/color'

export type ValueFormat = 'hex' | 'rgb' | 'hsl' | 'oklch'

export const FORMAT_OPTIONS: { value: ValueFormat; label: string; title: string }[] = [
  { value: 'hex', label: 'HEX', title: 'Show values as hex' },
  { value: 'rgb', label: 'RGB', title: 'Show values as rgb()' },
  { value: 'hsl', label: 'HSL', title: 'Show values as hsl()' },
  { value: 'oklch', label: 'OKLCH', title: 'Show values as oklch()' },
]

export function formatValue(hex: string, format: ValueFormat): string {
  switch (format) {
    case 'rgb': return formatRgb(hex)
    case 'hsl': return formatHsl(hex)
    case 'oklch': return formatOklch(hex)
    default: return hex
  }
}
