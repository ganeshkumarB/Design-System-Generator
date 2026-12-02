import { useRef, useSyncExternalStore, type KeyboardEvent } from 'react'
import { cx } from '../../utils/format'
import { PANEL_ID, SECTIONS, SECTION_LABELS, tabId, type SectionId } from './sections'

/** Same width as the `min-[900px]` classes below; only used to report the orientation to assistive technology */
const WIDE_QUERY = '(min-width: 900px)'
function subscribeWide(notify: () => void) {
  const mq = window.matchMedia(WIDE_QUERY)
  mq.addEventListener('change', notify)
  return () => mq.removeEventListener('change', notify)
}
const isWide = () => window.matchMedia(WIDE_QUERY).matches

/**
 * Section list: a vertical list beside the content on wide screens, a
 * horizontally scrollable row above it on narrow ones. One tab stop; arrow keys
 * move between sections and select them, Home and End jump to the ends.
 */
export function SectionNav({ value, onChange }: { value: SectionId; onChange: (id: SectionId) => void }) {
  const wide = useSyncExternalStore(subscribeWide, isWide, () => true)
  const ref = useRef<HTMLDivElement>(null)

  const onKeyDown = (e: KeyboardEvent) => {
    const idx = SECTIONS.indexOf(value)
    let next = idx
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (idx + 1) % SECTIONS.length
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (idx - 1 + SECTIONS.length) % SECTIONS.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = SECTIONS.length - 1
    else return
    e.preventDefault()
    onChange(SECTIONS[next])
    ref.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
  }

  return (
    <div
      ref={ref}
      role="tablist"
      aria-label="Settings sections"
      aria-orientation={wide ? 'vertical' : 'horizontal'}
      onKeyDown={onKeyDown}
      className={cx(
        'scrollbar-thin flex overflow-x-auto shadow-[inset_0_-1px_0_var(--color-line)]',
        'min-[900px]:sticky min-[900px]:top-2 min-[900px]:flex-col min-[900px]:self-start min-[900px]:overflow-visible min-[900px]:shadow-[inset_1px_0_0_var(--color-line)]',
      )}
    >
      {SECTIONS.map((id) => {
        const selected = id === value
        return (
          <button
            key={id}
            type="button"
            role="tab"
            id={tabId(id)}
            aria-selected={selected}
            aria-controls={PANEL_ID}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            className={cx(
              'shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-left text-[13px] transition-colors -outline-offset-2',
              'min-[900px]:border-b-0 min-[900px]:border-l-2 min-[900px]:px-3.5 min-[900px]:py-1.5',
              selected ? 'border-accent-600 font-semibold text-ink' : 'border-transparent font-medium text-ink-3 hover:border-line-strong hover:text-ink',
            )}
          >
            {SECTION_LABELS[id]}
          </button>
        )
      })}
    </div>
  )
}
