import { useMemo, useRef, type KeyboardEvent } from 'react'
import type { DesignStyle, GeneratorInput } from '../../types/designSystem'
import { STYLES, derivePalette } from '../../engine/generator'
import { generateRadius } from '../../engine/tokens'
import { cx } from '../../utils/format'

interface StylePreview { primary: string; secondary: string; neutral: string; radius: number }

/** Six style cards as a radio group. The abstract preview reflects the user's own primary colour. */
export function StyleCards({ input, value, onChange, labelId, compact }: { input: GeneratorInput; value: DesignStyle; onChange: (s: DesignStyle) => void; labelId: string; compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)

  const previews = useMemo<Record<DesignStyle, StylePreview>>(() => {
    const out = {} as Record<DesignStyle, StylePreview>
    for (const s of STYLES) {
      const families = derivePalette({ ...input, style: s.id })
      const get = (id: string) => families.find((f) => f.id === id)!.scale
      out[s.id] = {
        primary: get('primary')['500'],
        secondary: get('secondary')['500'],
        neutral: get('neutral')['200'],
        radius: generateRadius(s.id).find((r) => r.id === 'md')?.value ?? 4,
      }
    }
    return out
  }, [input])

  const onKeyDown = (e: KeyboardEvent) => {
    const idx = STYLES.findIndex((s) => s.id === value)
    let next = idx
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % STYLES.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + STYLES.length) % STYLES.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = STYLES.length - 1
    else return
    e.preventDefault()
    onChange(STYLES[next].id)
    ref.current?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus()
  }

  return (
    <div ref={ref} role="radiogroup" aria-labelledby={labelId} onKeyDown={onKeyDown} className={compact ? 'grid grid-cols-3 gap-1.5' : 'grid grid-cols-2 gap-2 @2xl:grid-cols-3'}>
      {STYLES.map((s) => {
        const selected = s.id === value
        const p = previews[s.id]
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(s.id)}
            title={compact ? s.description : undefined}
            className={cx(
              'flex flex-col rounded-card border bg-surface text-left transition-colors',
              compact ? 'gap-1.5 p-1.5' : 'gap-2 p-3',
              selected ? 'border-accent-400 bg-accent-50 ring-2 ring-accent-100' : 'border-line hover:border-line-strong hover:shadow-xs',
            )}
          >
            <span aria-hidden className={cx('flex items-end gap-1.5 rounded-[8px] bg-white ring-1 ring-line', compact ? 'h-7 px-1.5 pb-1' : 'h-9 px-2 pb-1.5')}>
              <span className={compact ? 'h-4 w-5' : 'h-6 w-8'} style={{ background: p.primary, borderRadius: p.radius }} />
              <span className={compact ? 'h-3 w-3.5' : 'h-4 w-6'} style={{ background: p.secondary, borderRadius: p.radius }} />
              <span className={compact ? 'h-2 min-w-0 flex-1' : 'h-3 w-10'} style={{ background: p.neutral, borderRadius: p.radius }} />
            </span>
            <span className="flex flex-col px-0.5">
              <span className={cx('font-medium text-ink', compact ? 'text-[12px]' : 'text-[13px]')}>{s.name}</span>
              {!compact && <span className="text-[11.5px] leading-[1.4] text-ink-3">{s.description}</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}
