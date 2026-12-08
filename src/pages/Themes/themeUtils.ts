import type { DesignSystem, SemanticGroup, Theme } from '../../types/designSystem'
import { SEMANTIC_GROUPS, SEMANTIC_TOKEN_DEFS, generateTheme } from '../../engine/themes'
import { slugify } from '../../utils/id'

/** What the generator would produce for this theme's mode with the current palette */
export function generatedFor(ds: DesignSystem, theme: Theme): Theme {
  return generateTheme(theme.mode, ds.colors, ds.input.accessibility)
}

export function uniqueThemeId(name: string, existing: Theme[]): string {
  const base = slugify(name) || 'theme'
  let id = base
  let n = 2
  while (existing.some((t) => t.id === id)) id = `${base}-${n++}`
  return id
}

export const tokenRowId = (name: string) => `tok-${name.replace(/\./g, '-')}`

export interface GroupedTokens {
  id: SemanticGroup | 'custom'
  name: string
  tokens: { name: string; description: string }[]
}

/** Group names for people, not code: what each group colours */
const GROUP_LABEL: Record<string, string> = {
  text: 'Text', background: 'Page backgrounds', surface: 'Surfaces', border: 'Borders',
  interactive: 'Buttons & links', feedback: 'Status colours', focus: 'Focus', disabled: 'Disabled',
}

const WORD: Record<string, string> = { bg: 'background', fg: 'foreground', on: 'on' }

/** "feedback.success-bg" → "Success background"; the group heading already says what kind it is */
export function tokenLabel(name: string): string {
  const role = name.split('.').slice(1).join(' ') || name
  const words = role.split(/[-\s]+/).map((w) => WORD[w] ?? w)
  // "on-primary" is text drawn on the primary fill
  const text = words[0] === 'on' ? `on ${words.slice(1).join(' ')} fill` : words.join(' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Tokens per group, including custom keys a theme may carry that the generator doesn't know */
export function groupTokens(theme: Theme): GroupedTokens[] {
  const known = new Set(SEMANTIC_TOKEN_DEFS.map((d) => d.name))
  const groups: GroupedTokens[] = SEMANTIC_GROUPS.map((g) => ({
    id: g.id,
    name: GROUP_LABEL[g.id] ?? g.name,
    tokens: SEMANTIC_TOKEN_DEFS.filter((d) => d.group === g.id).map((d) => ({ name: d.name, description: d.description })),
  }))
  const custom: GroupedTokens = { id: 'custom', name: 'Custom', tokens: [] }
  for (const name of Object.keys(theme.semantic)) {
    if (known.has(name)) continue
    const prefix = name.split('.')[0]
    const g = groups.find((x) => x.id === prefix)
    ;(g ?? custom).tokens.push({ name, description: 'Custom token' })
  }
  if (custom.tokens.length) groups.push(custom)
  return groups
}

export { prefersReducedMotion } from '../../utils/motion'
