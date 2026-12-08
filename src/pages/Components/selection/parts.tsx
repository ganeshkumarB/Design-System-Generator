import type { CSSProperties } from 'react'
import { Check } from 'lucide-react'
import type { CatalogEntry } from '../../../studio/catalog'
import { describe } from '../../../studio/catalog'
import { CatalogPreview } from '../../../studio/CatalogPreview'
import { cx } from '../../../utils/format'

/** One component the user can include. The whole card is the checkbox's label; the badge shows its state. */
export function CatalogCard({ entry, selected, onToggle, dsStyle }: { entry: CatalogEntry; selected: boolean; onToggle: () => void; dsStyle: CSSProperties }) {
  return (
    <label
      title={describe(entry)}
      className={cx(
        'group relative flex cursor-pointer flex-col rounded-[12px] border bg-surface p-1.5 transition-[border-color,box-shadow] duration-150',
        'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-500 has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-canvas',
        selected ? 'border-accent-500 shadow-[0_0_0_1px_var(--color-accent-500)]' : 'border-line hover:border-line-strong hover:shadow-card',
      )}
    >
      <input type="checkbox" checked={selected} onChange={onToggle} className="sr-only" />
      <div style={dsStyle} className="pointer-events-none flex h-[76px] items-center justify-center overflow-hidden rounded-[8px] bg-surface-2 sm:h-[92px]">
        <CatalogPreview id={entry.id} />
      </div>
      <span className="flex items-center gap-2 px-1.5 pb-1 pt-2.5">
        <span className={cx('min-w-0 flex-1 truncate text-[13px]', selected ? 'font-semibold text-ink' : 'font-medium text-ink-2 group-hover:text-ink')}>{entry.name}</span>
        <span aria-hidden className={cx('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full motion-safe:transition-colors', selected ? 'bg-accent-600 text-white' : 'border border-line-strong bg-surface text-transparent group-hover:border-ink-4')}>
          <Check size={11} strokeWidth={3} />
        </span>
      </span>
    </label>
  )
}
