import type { DesignSystem } from '../types/designSystem'
import { auditAccessibility } from './a11y'
import { buildTokenIndex, type TokenTier } from './tokenModel'
import { normaliseSelection } from '../studio/catalog'

/**
 * The numbers every screen shows about a system: header, sidebar, Overview, Handoff, Home and the
 * export pages all read them from here, so no two screens can disagree.
 *
 * Tokens are counted once each. A theme is a mode of the same tokens (as in Figma variables), so a
 * second theme adds no tokens unless it maps a purpose name the first theme does not have.
 */
export interface SystemStats {
  tokens: { total: number } & Record<TokenTier, number>
  /** Components chosen in Build Components */
  components: number
  contrast: { pass: number; warn: number; fail: number; total: number; target: string }
  /** Open issues: contrast checks that fail. Warnings are reported but are not issues. */
  issues: number
}

export function tokenStats(ds: DesignSystem): SystemStats['tokens'] {
  const t: Record<TokenTier, number> = { primitive: 0, semantic: 0, component: 0, custom: 0 }
  const [first, ...rest] = ds.themes
  if (!first) return { total: 0, ...t }
  for (const e of buildTokenIndex(ds, first)) t[e.tier]++
  const known = new Set(Object.keys(first.semantic))
  for (const theme of rest) for (const name of Object.keys(theme.semantic)) if (!known.has(name)) { known.add(name); t.semantic++ }
  return { total: t.primitive + t.semantic + t.component + t.custom, ...t }
}

/** Computing stats walks the whole system, so the result is kept until the system changes */
const cache = new WeakMap<DesignSystem, SystemStats>()

export function systemStats(ds: DesignSystem): SystemStats {
  const hit = cache.get(ds)
  if (hit) return hit
  const { counts, target } = auditAccessibility(ds)
  const stats: SystemStats = {
    tokens: tokenStats(ds),
    components: normaliseSelection(ds.componentSelection).length,
    contrast: { ...counts, total: counts.pass + counts.warn + counts.fail, target: target.toUpperCase() },
    issues: counts.fail,
  }
  cache.set(ds, stats)
  return stats
}
