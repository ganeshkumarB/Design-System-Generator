import type { Density } from '../../types/designSystem'
import { DENSITY_SCALE } from '../../engine/tokens'
import type { PlayProps, PreviewState, SizeDef, TokenKind, TokenUsage } from './types'

export { cx } from '../../utils/format'

export const str = (p: PlayProps, key: string, fallback = ''): string => (typeof p[key] === 'string' ? (p[key] as string) : fallback)
export const num = (p: PlayProps, key: string, fallback = 0): number => (typeof p[key] === 'number' ? (p[key] as number) : fallback)
export const bool = (p: PlayProps, key: string, fallback = false): boolean => (typeof p[key] === 'boolean' ? (p[key] as boolean) : fallback)
export const state = (p: PlayProps): PreviewState => (str(p, 'state', 'default') as PreviewState)

/** Class that forces a visual state so hover/focus/active can be shown without interaction */
export function stateClass(s: PreviewState): string {
  switch (s) {
    case 'hover': return 'is-hover'
    case 'focus': return 'is-focus'
    case 'active': return 'is-active'
    case 'disabled': return 'is-disabled'
    case 'loading': return 'is-loading'
    case 'error': return 'is-error'
    default: return ''
  }
}

export const sizeClass = (base: string, size: string): string => (size === 'md' ? '' : `${base}--${size}`)

export const tok = (token: string, usedFor: string, kind: TokenKind = 'color'): TokenUsage => ({ token, kind, usedFor })

/** Tokens every control shares */
export const CONTROL_TOKENS: TokenUsage[] = [
  tok('focus.ring', 'Keyboard focus ring'),
  tok('focus.ring-offset', 'Gap between ring and control'),
  tok('disabled.bg', 'Disabled fill'),
  tok('disabled.text', 'Disabled text and icons'),
  tok('disabled.border', 'Disabled border'),
]

export const BODY_FONT_TOKENS: TokenUsage[] = [tok('font.body', 'Font family', 'font')]

/** sm/md/lg heights that follow the system density */
export const CONTROL_SIZES: SizeDef[] = (['sm', 'md', 'lg'] as const).map((s) => ({
  value: s,
  label: s.toUpperCase(),
  metric: (d: Density) => `${DENSITY_SCALE[d].controlHeight[s]}px high`,
}))

export const SIZE_OPTIONS = [
  { value: 'sm', label: 'SM' },
  { value: 'md', label: 'MD' },
  { value: 'lg', label: 'LG' },
]

export const stateOption = (states: PreviewState[]) => ({
  type: 'select' as const,
  key: 'state',
  label: 'State',
  options: states.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) })),
})

export const TONE_OPTIONS = [
  { value: 'neutral', label: 'Neutral' },
  { value: 'primary', label: 'Primary' },
  { value: 'success', label: 'Success' },
  { value: 'warning', label: 'Warning' },
  { value: 'error', label: 'Error' },
  { value: 'info', label: 'Info' },
]

export const FEEDBACK_TONES = ['success', 'warning', 'error', 'info'] as const
export type FeedbackTone = (typeof FEEDBACK_TONES)[number]

export function feedbackTokens(tone: FeedbackTone, withBorder = true): TokenUsage[] {
  const out = [tok(`feedback.${tone}`, `${tone} icon`), tok(`feedback.${tone}-bg`, `${tone} background`)]
  if (withBorder) out.push(tok(`feedback.${tone}-border`, `${tone} border`))
  return out
}
