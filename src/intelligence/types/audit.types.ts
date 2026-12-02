import type { DesignSystem, ShadeKey } from '../../types/designSystem'
import type { TokenEntry } from '../../engine/tokenModel'

export type Severity = 'critical' | 'warning' | 'suggestion'

export type AuditCategory = 'color' | 'typography' | 'spacing' | 'radius-elevation' | 'components' | 'tokens' | 'accessibility'

export interface AffectedItem {
  kind: 'token' | 'component' | 'theme'
  /** Token path, component id or theme id */
  id: string
  label: string
}

export interface AuditIssue {
  /** Stable: `${ruleId}:${sorted affected ids}` slugged (hashed when long); same input → same id */
  id: string
  ruleId: string
  title: string
  /** What was found, with the actual values (hex, px, ratios) */
  description: string
  category: AuditCategory
  severity: Severity
  affected: AffectedItem[]
  whyItMatters: string
  /** Human text */
  recommendation: string
  expectedImprovement: string
  evidence?: Record<string, string | number>
  themeId?: string
}

export type Fix =
  | { kind: 'set-semantic'; themeId: string; token: string; from: string; to: string }
  | { kind: 'set-shade'; familyId: string; shade: ShadeKey; from: string; to: string }
  | { kind: 'set-type-style'; styleId: string; prop: 'fontSize' | 'lineHeight' | 'fontWeight' | 'letterSpacing'; from: number; to: number }
  | { kind: 'set-spacing'; id: string; from: number; to: number }
  | { kind: 'remove-spacing'; id: string; value: number }
  | { kind: 'set-radius'; id: string; from: number; to: number }
  | { kind: 'set-shadow'; id: string; from: string; to: string }
  | { kind: 'set-component-token'; id: string; from: string; to: string }
  | { kind: 'set-custom-token'; id: string; from: string; to: string }
  | { kind: 'remove-custom-token'; id: string; name: string }

export interface CategoryScore {
  category: 'tokens' | 'colorAccessibility' | 'typography' | 'components' | 'reusability' | 'coverage'
  label: string
  /** 0–100 */
  score: number
  /** How it was computed, with numbers */
  detail: string
}

export interface HealthScores {
  overall: number
  categories: CategoryScore[]
  formula: string
}

export type TokenRowStatus = 'active' | 'unused' | 'duplicate' | 'broken' | 'hardcoded' | 'naming'

export interface TokenAnalysisRow {
  path: string
  category: string
  tier: string
  value: string
  resolved: string
  usageCount: number
  status: TokenRowStatus
  statusDetail?: string
  recommendation?: string
  issueIds: string[]
}

export interface AuditResult {
  id: string
  systemId: string
  systemName: string
  /** ISO */
  at: string
  durationMs: number
  issues: AuditIssue[]
  recommendations: import('./recommendation.types').Recommendation[]
  scores: HealthScores
  counts: { critical: number; warning: number; suggestion: number; total: number; byCategory: Record<AuditCategory, number> }
  tokenStats: { total: number; active: number; unused: number; duplicates: number; brokenReferences: number; hardcodedValues: number; namingInconsistencies: number }
  /** For the token consistency table */
  tokenRows: TokenAnalysisRow[]
}

/* ------------------------------------------------------------------ rules */

export type RuleParamValue = number | string | boolean | string[]

export interface RuleDef {
  id: string
  title: string
  category: AuditCategory
  /** Default severity; an auditor may lower it for a specific finding (never raise it) */
  severity: Severity
  description: string
  whyItMatters: string
  enabled: boolean
  params: Record<string, RuleParamValue>
}

export type RuleOverride = { enabled?: boolean; params?: Record<string, RuleParamValue> }
export type RuleOverrides = Partial<Record<string, RuleOverride>>

export interface AuditOptions {
  rules?: RuleOverrides
  /** Component stylesheet source to scan; defaults to the bundled `preview.css` */
  css?: string
}

/* ------------------------------------------------------------------ internal */

/** An issue as an auditor produces it: the engine moves `fix` into the recommendation */
export interface AuditFinding extends AuditIssue {
  fix?: Fix
}

/** Everything an auditor may read. Built once per run by the engine. */
export interface AuditContext {
  ds: DesignSystem
  /** The rule when it is enabled, otherwise undefined */
  rule: (id: string) => RuleDef | undefined
  /** Token index per theme id */
  indexes: Map<string, TokenEntry[]>
  /** Usage per token path (see utils/tokenUsage) */
  usage: import('../utils/tokenUsage').UsageMap
  css: import('../utils/tokenUsage').CssScan
}
