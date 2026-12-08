import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react'
import type { DesignStyle, GeneratorInput } from '../../types/designSystem'
import { STYLES, derivePalette } from '../../engine/generator'
import { generateComponentTokens, generateRadius, generateShadows } from '../../engine/tokens'
import { generateTheme } from '../../engine/themes'
import { generateTypography, STYLE_TYPOGRAPHY } from '../../engine/typography'
import { resolveTokenValue } from '../../engine/resolve'
import { preloadFont } from '../../hooks/useFontLoader'
import { cx } from '../../utils/format'
import { resolvedAppearance, usePrefs } from '../../workspace/prefs'

/** What one style's card draws: a tiny screen built from that style's own tokens */
interface StylePreview {
  canvas: string
  surface: string
  border: string
  text: string
  primary: string
  cardRadius: number
  buttonRadius: number
  cardShadow: string
  font: string
  googleQuery?: string
  weight: number
  tracking: string
}

const ALIAS = /^\{(radius|shadow)\.([\w-]+)\}$/

/**
 * Six style cards as a radio group. Each picture is drawn from the tokens that style would generate for this
 * brief (canvas, card edge and shadow, corner shapes, heading font), so the cards differ the way the systems do.
 */
export function StyleCards({ input, value, onChange, labelId, compact }: { input: GeneratorInput; value: DesignStyle; onChange: (s: DesignStyle) => void; labelId: string; compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  // Drawn in the style's light or dark theme to match the app, like every other preview
  const appearance = resolvedAppearance(usePrefs())

  const previews = useMemo<Record<DesignStyle, StylePreview>>(() => {
    const out = {} as Record<DesignStyle, StylePreview>
    // A font picked by hand stays; one that only followed the style follows each card's style
    const followsStyle = input.typography === STYLE_TYPOGRAPHY[input.style]
    for (const s of STYLES) {
      const colors = derivePalette({ ...input, style: s.id })
      const sem = generateTheme(appearance, colors, input.accessibility, s.id).semantic
      const color = (name: string) => resolveTokenValue(sem[name] ?? '', colors)
      const radius = generateRadius(s.id)
      const shadows = generateShadows(colors.find((c) => c.role === 'neutral')!.scale['950'], s.id)
      const comp = generateComponentTokens(s.id)
      const alias = (name: string) => {
        const m = ALIAS.exec(comp.find((t) => t.name === name)?.value ?? '')
        if (!m) return undefined
        return m[1] === 'radius' ? radius.find((r) => r.id === m[2])?.value : shadows.find((x) => x.id === m[2])?.value
      }
      const type = generateTypography(followsStyle ? STYLE_TYPOGRAPHY[s.id] : input.typography, s.id, input.density, input.category)
      const h = type.styles.find((t) => t.id === 'h4') ?? type.styles.find((t) => t.font === 'heading')
      // The picture is smaller than the real thing, so corners shrink with it; a pill stays a pill
      const scaled = (v: unknown, k: number, max: number, fallback: number) => (typeof v !== 'number' ? fallback : v >= 999 ? 999 : Math.min(v * k, max))
      out[s.id] = {
        canvas: color('background.canvas'),
        surface: color('surface.default'),
        border: color('border.default'),
        text: color('text.primary'),
        primary: color('interactive.primary') || colors.find((c) => c.role === 'primary')!.scale['600'],
        cardRadius: scaled(alias('card.radius'), 0.75, 14, 4),
        buttonRadius: scaled(alias('button.radius'), 0.5, 6, 3),
        cardShadow: (alias('card.shadow') as string | undefined) ?? 'none',
        font: type.heading.stack,
        googleQuery: type.heading.googleQuery,
        weight: h?.fontWeight ?? 600,
        tracking: `${h?.letterSpacing ?? 0}em`,
      }
    }
    return out
  }, [input, appearance])

  // Each card shows its heading font, so load the ones not on the page yet
  useEffect(() => { for (const p of Object.values(previews)) preloadFont(p.googleQuery) }, [previews])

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
            <span aria-hidden className={cx('flex items-center overflow-hidden rounded-[8px] ring-1 ring-line', compact ? 'h-12 px-2' : 'h-16 px-3')} style={{ background: p.canvas }}>
              <span
                className={cx('flex min-w-0 flex-1 items-center justify-between gap-1', compact ? 'h-8 px-1.5' : 'h-10 px-2')}
                style={{ background: p.surface, border: `1px solid ${p.border}`, borderRadius: p.cardRadius, boxShadow: p.cardShadow }}
              >
                <span className={cx('truncate leading-none', compact ? 'text-[15px]' : 'text-[18px]')} style={{ fontFamily: p.font, fontWeight: p.weight, letterSpacing: p.tracking, color: p.text }}>Aa</span>
                <span className={cx('shrink-0', compact ? 'h-3 w-6' : 'h-4 w-9')} style={{ background: p.primary, borderRadius: p.buttonRadius }} />
              </span>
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
