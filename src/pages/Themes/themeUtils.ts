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

/** Tokens per group, including custom keys a theme may carry that the generator doesn't know */
export function groupTokens(theme: Theme): GroupedTokens[] {
  const known = new Set(SEMANTIC_TOKEN_DEFS.map((d) => d.name))
  const groups: GroupedTokens[] = SEMANTIC_GROUPS.map((g) => ({
    id: g.id,
    name: g.name,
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

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
