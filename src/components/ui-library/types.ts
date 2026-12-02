import type { ComponentType } from 'react'
import type { Density, DesignSystem } from '../../types/designSystem'

export type Category = 'buttons' | 'inputs' | 'navigation' | 'data-display' | 'feedback'

export const CATEGORIES: { id: Category; name: string }[] = [
  { id: 'buttons', name: 'Buttons' },
  { id: 'inputs', name: 'Inputs' },
  { id: 'navigation', name: 'Navigation' },
  { id: 'data-display', name: 'Data display' },
  { id: 'feedback', name: 'Feedback' },
]

/** Forced visual states used by the state matrix and the playground */
export type PreviewState = 'default' | 'hover' | 'focus' | 'active' | 'disabled' | 'loading' | 'error'

export const STATE_LABELS: Record<PreviewState, string> = {
  default: 'Default',
  hover: 'Hover',
  focus: 'Focus',
  active: 'Active',
  disabled: 'Disabled',
  loading: 'Loading',
  error: 'Error',
}

export type PropValue = string | number | boolean
export type PlayProps = Record<string, PropValue>

export type OptionDef =
  | { type: 'select'; key: string; label: string; options: { value: string; label: string }[] }
  | { type: 'segmented'; key: string; label: string; options: { value: string; label: string }[] }
  | { type: 'switch'; key: string; label: string; description?: string }
  | { type: 'text'; key: string; label: string; placeholder?: string }
  | { type: 'range'; key: string; label: string; min: number; max: number; step?: number; unit?: string }
  | { type: 'number'; key: string; label: string; min: number; max: number; step?: number; unit?: string }

export type TokenKind = 'color' | 'dimension' | 'shadow' | 'typography' | 'font'

/**
 * A semantic token the component reads. `token` is the dot path without the
 * `color.` prefix for colours (`interactive.primary`) and the full path for
 * others (`radius.md`, `shadow.xs`, `text.label.size`, `control.h.md`, `font.body`).
 */
export interface TokenUsage {
  token: string
  kind: TokenKind
  usedFor: string
}

export interface PreviewProps {
  props: PlayProps
  /** Interactive previews write back so the playground controls stay in sync */
  set: (key: string, value: PropValue) => void
  ds: DesignSystem
}

export interface SizeDef {
  value: string
  label: string
  /** Human-readable metric for the Sizes card, e.g. "40px" */
  metric: (density: Density) => string
}

export interface ComponentDef {
  id: string
  name: string
  category: Category
  description: string
  tokens: TokenUsage[]
  options: OptionDef[]
  defaults: PlayProps
  /** Option key whose values are rendered side by side in the Variants card and as rows in the state matrix */
  variantKey?: string
  /** When present the component has a `size` option and a Sizes card */
  sizes?: SizeDef[]
  /** Columns of the state matrix; empty hides the card */
  states: PreviewState[]
  Preview: ComponentType<PreviewProps>
}
