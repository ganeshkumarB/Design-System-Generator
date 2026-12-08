import { ChevronDown } from 'lucide-react'
import type { FontChoice } from '../../types/designSystem'
import { FONT_LIBRARY } from '../../engine/typography'
import { inputClass } from '../../components/common/Field'
import { cx } from '../../utils/format'

const CATEGORIES: { id: FontChoice['category']; label: string }[] = [
  { id: 'sans-serif', label: 'Sans-serif' },
  { id: 'serif', label: 'Serif' },
  { id: 'monospace', label: 'Monospace' },
  { id: 'display', label: 'Display' },
]

/**
 * Native select grouped by font category. The shared `Select` takes a flat
 * option list, so this one renders `<optgroup>`s with the same input styling.
 */
export function FontSelect({ id, value, onChange, ariaLabel, className, fonts: allowed }: {
  id?: string
  value: string
  onChange: (choice: FontChoice) => void
  ariaLabel?: string
  className?: string
  /** Families that suit the slot; the current one is kept in the list even when it does not */
  fonts?: FontChoice[]
}) {
  const offered = allowed ? FONT_LIBRARY.filter((f) => allowed.includes(f) || f.family === value) : FONT_LIBRARY
  return (
    <div className={cx('relative', className)}>
      <select
        id={id}
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => { const c = FONT_LIBRARY.find((f) => f.family === e.target.value); if (c) onChange(c) }}
        className={cx(inputClass, 'appearance-none pr-8')}
      >
        {CATEGORIES.map((cat) => {
          const fonts = offered.filter((f) => f.category === cat.id)
          if (fonts.length === 0) return null
          return (
            <optgroup key={cat.id} label={cat.label}>
              {fonts.map((f) => <option key={f.family} value={f.family}>{f.family}{f.googleQuery ? '' : ' (system)'}</option>)}
            </optgroup>
          )
        })}
      </select>
      <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
    </div>
  )
}
