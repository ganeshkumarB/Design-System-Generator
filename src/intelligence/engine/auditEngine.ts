/**
 * Orchestrates the auditors over one design system: builds the shared context
 * (token indexes per theme, usage map, stylesheet scan), runs every enabled
 * rule, derives recommendations, scores and the token table. Deterministic for
 * the same input apart from the timestamp and duration.
 */
import type { DesignSystem } from '../../types/designSystem'
import type { AuditCategory, AuditContext, AuditFinding, AuditIssue, AuditOptions, AuditResult, RuleDef, TokenAnalysisRow, TokenRowStatus } from '../types/audit.types'
import { COLOR_RULES } from '../rules/colorRules'
import { TYPOGRAPHY_RULES } from '../rules/typographyRules'
import { SPACING_RULES } from '../rules/spacingRules'
import { COMPONENT_RULES } from '../rules/componentRules'
import { TOKEN_RULES } from '../rules/tokenRules'
import { auditColors } from './colorAuditor'
import { auditTypography } from './typographyAuditor'
import { auditSpacing } from './spacingAuditor'
import { auditComponents } from './componentAuditor'
import { auditTokens } from './tokenAuditor'
import { recommend } from './recommendationEngine'
import { computeScores } from './healthScore'
import { buildIndexes, buildUsageMap, scanPreviewCss } from '../utils/tokenUsage'
import { hashString } from '../utils/issue'

export const ALL_RULES: RuleDef[] = [...COLOR_RULES, ...TYPOGRAPHY_RULES, ...SPACING_RULES, ...COMPONENT_RULES, ...TOKEN_RULES]

const SEVERITY_ORDER = { critical: 0, warning: 1, suggestion: 2 } as const
const CATEGORIES: AuditCategory[] = ['color', 'typography', 'spacing', 'radius-elevation', 'components', 'tokens', 'accessibility']

/** Rules with per-run overrides applied; disabled rules are dropped */
export function effectiveRules(options?: AuditOptions): Map<string, RuleDef> {
  const map = new Map<string, RuleDef>()
  for (const r of ALL_RULES) {
    const o = options?.rules?.[r.id]
    const rule: RuleDef = { ...r, enabled: o?.enabled ?? r.enabled, params: { ...r.params, ...(o?.params ?? {}) } }
    if (rule.enabled) map.set(rule.id, rule)
  }
  return map
}

export function buildContext(ds: DesignSystem, options?: AuditOptions): AuditContext {
  const rules = effectiveRules(options)
  const indexes = buildIndexes(ds)
  const css = scanPreviewCss(options?.css)
  return { ds, rule: (id) => rules.get(id), indexes, usage: buildUsageMap(indexes, css), css }
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

export function runAudit(ds: DesignSystem, options?: AuditOptions): AuditResult {
  const started = now()
  const ctx = buildContext(ds, options)
  const findings: AuditFinding[] = [...auditColors(ctx), ...auditTypography(ctx), ...auditSpacing(ctx), ...auditComponents(ctx), ...auditTokens(ctx)]
  // Deterministic order: severity, then category, then id. Duplicate ids (same rule, same affected set) collapse to the first.
  const unique = new Map<string, AuditFinding>()
  for (const f of findings) if (!unique.has(f.id)) unique.set(f.id, f)
  const sorted = [...unique.values()].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.category.localeCompare(b.category) || a.id.localeCompare(b.id))
  const issues: AuditIssue[] = sorted.map(({ fix: _fix, ...issue }) => issue)
  const recommendations = recommend(sorted)
  const scores = computeScores(ds, issues, ctx.indexes)
  const tokenRows = buildTokenRows(ctx, issues)

  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, issues.filter((i) => i.category === c).length])) as Record<AuditCategory, number>
  const counts = {
    critical: issues.filter((i) => i.severity === 'critical').length,
    warning: issues.filter((i) => i.severity === 'warning').length,
    suggestion: issues.filter((i) => i.severity === 'suggestion').length,
    total: issues.length,
    byCategory,
  }
  const count = (s: TokenRowStatus) => tokenRows.filter((r) => r.status === s).length
  const tokenStats = {
    total: tokenRows.length,
    active: count('active'),
    unused: count('unused'),
    duplicates: count('duplicate'),
    brokenReferences: count('broken'),
    hardcodedValues: count('hardcoded'),
    namingInconsistencies: count('naming'),
  }
  return {
    id: `audit:${ds.id}:${hashString(issues.map((i) => i.id).join('|'))}`,
    systemId: ds.id,
    systemName: ds.name,
    at: new Date().toISOString(),
    durationMs: Math.round((now() - started) * 100) / 100,
    issues,
    recommendations,
    scores,
    counts,
    tokenStats,
    tokenRows,
  }
}

/** Status precedence when a token has several issues: broken > hardcoded > duplicate > naming > unused */
const STATUS_RULES: { status: TokenRowStatus; rules: string[] }[] = [
  { status: 'broken', rules: ['tokens.broken-reference', 'component.broken-token'] },
  { status: 'hardcoded', rules: ['tokens.hardcoded-value'] },
  { status: 'duplicate', rules: ['color.duplicate-shade', 'color.near-duplicate-shade', 'spacing.duplicate', 'radius.duplicate', 'type.duplicate-style', 'tokens.duplicate-text-mapping'] },
  { status: 'naming', rules: ['tokens.naming'] },
  { status: 'unused', rules: ['tokens.unused', 'spacing.unused'] },
]

/** One row per token path (semantic rows use the active theme), with every issue that names the token */
export function buildTokenRows(ctx: AuditContext, issues: AuditIssue[]): TokenAnalysisRow[] {
  const { ds } = ctx
  const theme = ds.themes.find((t) => t.id === ds.activeThemeId) ?? ds.themes[0]
  const index = ctx.indexes.get(theme.id) ?? []
  const byToken = new Map<string, AuditIssue[]>()
  for (const i of issues) for (const a of i.affected) if (a.kind === 'token') byToken.set(a.id, [...(byToken.get(a.id) ?? []), i])
  return index.map((e) => {
    const stylePath = e.path.startsWith('text.') ? `text.${e.path.split('.')[1]}` : null
    const mine = [...(byToken.get(e.path) ?? []), ...(stylePath ? byToken.get(stylePath) ?? [] : [])]
    const familyPath = e.source.kind === 'shade' ? `color.${e.source.familyId}` : null
    if (familyPath) mine.push(...(byToken.get(familyPath) ?? []))
    const unique = [...new Map(mine.map((i) => [i.id, i])).values()]
    let status: TokenRowStatus = 'active'
    let statusIssue: AuditIssue | undefined
    for (const s of STATUS_RULES) {
      statusIssue = unique.find((i) => s.rules.includes(i.ruleId))
      if (statusIssue) { status = s.status; break }
    }
    const usage = ctx.usage.get(e.path)
    return {
      path: e.path,
      category: e.category,
      tier: e.tier,
      value: e.value,
      resolved: e.resolved,
      usageCount: usage?.count ?? 0,
      status,
      statusDetail: statusIssue?.description,
      recommendation: statusIssue?.recommendation,
      issueIds: unique.map((i) => i.id).sort(),
    }
  })
}
