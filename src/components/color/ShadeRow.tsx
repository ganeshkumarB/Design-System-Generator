import { SHADE_KEYS, type ColorFamily, type ShadeKey } from '../../types/designSystem'
import { contrastLevel, contrastRatio, readableOn } from '../../engine/color'
import { cx } from '../../utils/format'
import { formatValue, type ValueFormat } from './colorFormat'

interface Props {
  family: ColorFamily
  format: ValueFormat
  onSelect: (shade: ShadeKey) => void
  /** When a search matched by value, only these shades stay at full opacity */
  highlight?: Set<ShadeKey> | null
}

function ContrastMark({ bg, against, label }: { bg: string; against: string; label: string }) {
  const ratio = contrastRatio(bg, against)
  const level = contrastLevel(ratio)
  return (
    <span className="flex items-center gap-1 whitespace-nowrap" title={`On ${label}: ${ratio.toFixed(2)}:1, ${level}`}>
      <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-[2px] border border-black/20" style={{ background: against }} />
      <span className="sr-only">On {label}:</span>
      {ratio.toFixed(1)} <span className={cx(level === 'Fail' && 'text-red-600')}>{level}</span>
    </span>
  )
}

/** The eleven shades of a family as buttons, each with its contrast against white and black. */
export function ShadeRow({ family, format, onSelect, highlight }: Props) {
  return (
    <div role="group" aria-label={`${family.name} shades`} className="flex gap-1">
      {SHADE_KEYS.map((k) => {
        const hex = family.scale[k]
        const fg = readableOn(hex)
        const isBase = hex.toLowerCase() === family.base.toLowerCase()
        const dimmed = !!highlight && !highlight.has(k)
        return (
          <div key={k} className={cx('flex min-w-0 flex-1 flex-col gap-1.5 transition-opacity', dimmed && 'opacity-30')}>
            <button
              type="button"
              onClick={() => onSelect(k)}
              aria-label={`Edit ${family.name} ${k}, ${hex}${isBase ? ', base shade' : ''}`}
              style={{ background: hex, color: fg }}
              className={cx(
                'relative flex min-h-[56px] w-full flex-col items-start justify-between rounded-[6px] border border-black/10 px-2 py-1.5 text-left',
                'transition-transform duration-[120ms] hover:scale-[1.02] focus-visible:scale-[1.02]',
                isBase && 'ring-2 ring-ink ring-offset-2 ring-offset-surface',
              )}
            >
              <span className="flex w-full items-center justify-between gap-1 text-[11px] font-semibold leading-none">
                {k}
                {isBase && (
                  <span
                    className="rounded-[3px] px-1 py-px text-[9px] font-semibold uppercase tracking-[0.06em]"
                    style={{ background: fg === '#ffffff' ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.12)' }}
                  >
                    base
                  </span>
                )}
              </span>
              <span className="w-full break-all font-mono text-[10px] leading-[1.25]">{formatValue(hex, format)}</span>
            </button>
            <div className="tabular font-mono text-[10.5px] leading-[1.35] text-ink-3" aria-label={`${family.name} ${k} contrast`}>
              <ContrastMark bg={hex} against="#ffffff" label="white" />
              <ContrastMark bg={hex} against="#000000" label="black" />
            </div>
          </div>
        )
      })}
    </div>
  )
}
