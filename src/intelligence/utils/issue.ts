import type { AffectedItem, AuditFinding, Fix, RuleDef, Severity } from '../types/audit.types'

/** djb2 over a string, hex encoded; stable across runs and platforms */
export function hashString(input: string): string {
  let h = 5381
  for (let i = 0; i < input.length; i++) h = ((h << 5) + h + input.charCodeAt(i)) | 0
  return (h >>> 0).toString(16).padStart(8, '0')
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9.+_-]+/g, '-')

/**
 * Deterministic issue id: rule id plus the sorted affected ids. Long lists are
 * hashed so ids stay short while remaining stable for the same input.
 */
export function issueId(ruleId: string, affected: AffectedItem[]): string {
  const ids = [...new Set(affected.map((a) => `${a.kind[0]}:${a.id}`))].sort().join('+')
  const s = slug(ids)
  return s.length <= 96 ? `${ruleId}:${s}` : `${ruleId}:${hashString(ids)}`
}

export const token = (path: string, label = path): AffectedItem => ({ kind: 'token', id: path, label })
export const component = (id: string, label = id): AffectedItem => ({ kind: 'component', id, label })
export const theme = (id: string, label = id): AffectedItem => ({ kind: 'theme', id, label })

export interface FindingInput {
  affected: AffectedItem[]
  description: string
  recommendation: string
  expectedImprovement: string
  evidence?: Record<string, string | number>
  themeId?: string
  /** Lower than the rule default when a specific finding is less serious */
  severity?: Severity
  title?: string
  fix?: Fix
}

const RANK: Record<Severity, number> = { critical: 3, warning: 2, suggestion: 1 }

/** Build a finding from its rule; severity can only be lowered relative to the rule default */
export function finding(rule: RuleDef, input: FindingInput): AuditFinding {
  const severity = input.severity && RANK[input.severity] < RANK[rule.severity] ? input.severity : rule.severity
  return {
    id: issueId(rule.id, input.affected),
    ruleId: rule.id,
    title: input.title ?? rule.title,
    description: input.description,
    category: rule.category,
    severity,
    affected: input.affected,
    whyItMatters: rule.whyItMatters,
    recommendation: input.recommendation,
    expectedImprovement: input.expectedImprovement,
    evidence: input.evidence,
    themeId: input.themeId,
    fix: input.fix,
  }
}

export const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
export const list = (v: unknown, fallback: string[]): string[] => (Array.isArray(v) ? v.map(String) : fallback)
export const px = (n: number) => `${n}px`
