/**
 * Health scores. Penalty categories start at 100 and lose 15 per critical,
 * 6 per warning and 2 per suggestion (floored at 0). Ratio categories divide
 * passes by checks. Overall is a weighted mean; the formula is in the result.
 */
import { SEMANTIC_TOKEN_DEFS } from '../../engine/themes'
import { COMPONENTS, type ComponentDef } from '../../components/ui-library/registry'
import { counterpartFor } from '../../components/tokens/contrast'
import { resolveTokenValue } from '../../engine/resolve'
import type { DesignSystem } from '../../types/designSystem'
import type { AuditCategory, AuditIssue, CategoryScore, HealthScores, Severity } from '../types/audit.types'
import { ratio } from '../utils/colorContrast'
import { parseBraceReference, type TokenEntry } from '../../engine/tokenModel'
import { isReference } from '../../engine/resolve'

export const PENALTY: Record<Severity, number> = { critical: 15, warning: 6, suggestion: 2 }
export const WEIGHTS: Record<CategoryScore['category'], number> = { colorAccessibility: 0.3, tokens: 0.2, components: 0.2, typography: 0.15, reusability: 0.1, coverage: 0.05 }

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)))

function penaltyScore(issues: AuditIssue[], categories: AuditCategory[]): { score: number; detail: string } {
  const mine = issues.filter((i) => categories.includes(i.category))
  const c = mine.filter((i) => i.severity === 'critical').length
  const w = mine.filter((i) => i.severity === 'warning').length
  const s = mine.filter((i) => i.severity === 'suggestion').length
  const penalty = c * PENALTY.critical + w * PENALTY.warning + s * PENALTY.suggestion
  return { score: clamp(100 - penalty), detail: `100 − (${c} critical × ${PENALTY.critical} + ${w} warning × ${PENALTY.warning} + ${s} suggestion × ${PENALTY.suggestion}) = ${clamp(100 - penalty)} across ${categories.join(', ')} issues` }
}

/** Contrast pass ratio over every judged semantic pair in every theme */
export function contrastCoverage(ds: DesignSystem): { passed: number; checked: number } {
  let passed = 0, checked = 0
  for (const theme of ds.themes) {
    const seen = new Set<string>()
    for (const def of SEMANTIC_TOKEN_DEFS) {
      const cp = counterpartFor(def.name)
      if (cp.min <= 0) continue
      const key = [def.name, cp.token].sort().join('|') + `@${cp.min}`
      if (seen.has(key)) continue
      seen.add(key)
      const a = theme.semantic[def.name], b = theme.semantic[cp.token]
      if (a === undefined || b === undefined) continue
      const r = ratio(resolveTokenValue(a, ds.colors), resolveTokenValue(b, ds.colors))
      if (r === null) continue
      checked++
      if (r >= cp.min) passed++
    }
  }
  return { passed, checked }
}

/** Share of semantic and component tokens that are references rather than literals, across all themes */
export function reusability(indexes: Map<string, TokenEntry[]>): { refs: number; total: number } {
  let refs = 0, total = 0
  const seenComponent = new Set<string>()
  for (const idx of indexes.values()) {
    for (const e of idx) {
      if (e.tier === 'semantic') { total++; if (isReference(e.value)) refs++ }
      else if (e.tier === 'component' && !seenComponent.has(e.path)) { seenComponent.add(e.path); total++; if (parseBraceReference(e.value)) refs++ }
    }
  }
  return { refs, total }
}

export function interactiveStateCoverage(defs: ComponentDef[] = COMPONENTS, exempt: string[] = ['breadcrumb']): { full: number; interactive: number } {
  const interactive = defs.filter((d) => ['buttons', 'inputs', 'navigation'].includes(d.category))
  const full = interactive.filter((d) => d.states.includes('focus') && (d.states.includes('disabled') || exempt.includes(d.id)))
  return { full: full.length, interactive: interactive.length }
}

export function computeScores(ds: DesignSystem, issues: AuditIssue[], indexes: Map<string, TokenEntry[]>, defs: ComponentDef[] = COMPONENTS): HealthScores {
  const tokens = penaltyScore(issues, ['tokens', 'color', 'spacing', 'radius-elevation'])
  const typography = penaltyScore(issues, ['typography'])
  const components = penaltyScore(issues, ['components'])
  const contrast = contrastCoverage(ds)
  const a11yScore = contrast.checked ? clamp((contrast.passed / contrast.checked) * 100) : 100
  const reuse = reusability(indexes)
  const reuseScore = reuse.total ? clamp((reuse.refs / reuse.total) * 100) : 100
  const definedCount = SEMANTIC_TOKEN_DEFS.filter((d) => ds.themes.every((t) => t.semantic[d.name] !== undefined)).length
  const states = interactiveStateCoverage(defs)
  const semanticRatio = SEMANTIC_TOKEN_DEFS.length ? definedCount / SEMANTIC_TOKEN_DEFS.length : 1
  const stateRatio = states.interactive ? states.full / states.interactive : 1
  const coverageScore = clamp(((semanticRatio + stateRatio) / 2) * 100)

  const categories: CategoryScore[] = [
    { category: 'colorAccessibility', label: 'Colour accessibility', score: a11yScore, detail: `${contrast.passed} of ${contrast.checked} judged semantic pairs meet their WCAG floor across ${ds.themes.length} theme${ds.themes.length === 1 ? '' : 's'} (${a11yScore}%)` },
    { category: 'tokens', label: 'Token consistency', score: tokens.score, detail: tokens.detail },
    { category: 'components', label: 'Component quality', score: components.score, detail: components.detail },
    { category: 'typography', label: 'Typography', score: typography.score, detail: typography.detail },
    { category: 'reusability', label: 'Reusability', score: reuseScore, detail: `${reuse.refs} of ${reuse.total} semantic and component tokens are references rather than literals (${reuseScore}%)` },
    { category: 'coverage', label: 'Coverage', score: coverageScore, detail: `(${definedCount}/${SEMANTIC_TOKEN_DEFS.length} contract tokens defined in every theme + ${states.full}/${states.interactive} interactive components with focus and disabled states) ÷ 2 = ${coverageScore}%` },
  ]
  const overall = clamp(categories.reduce((sum, c) => sum + c.score * WEIGHTS[c.category], 0))
  const formula = `overall = 0.30 × accessibility + 0.20 × tokens + 0.20 × components + 0.15 × typography + 0.10 × reusability + 0.05 × coverage. Penalty categories: 100 − (critical × ${PENALTY.critical} + warning × ${PENALTY.warning} + suggestion × ${PENALTY.suggestion}), floored at 0. Accessibility = passed ÷ checked contrast pairs. Reusability = references ÷ (semantic + component tokens). Coverage = (contract tokens defined ÷ contract size + components with full state coverage ÷ interactive components) ÷ 2.`
  return { overall, categories, formula }
}
