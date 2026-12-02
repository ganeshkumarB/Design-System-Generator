/**
 * Turns findings into recommendations. Impact follows severity; effort is low
 * when a deterministic fix exists, high when the change is in component CSS or
 * touches many tokens, medium otherwise.
 */
import type { AuditFinding } from '../types/audit.types'
import type { Recommendation } from '../types/recommendation.types'

const IMPACT: Record<AuditFinding['severity'], Recommendation['impact']> = { critical: 'high', warning: 'medium', suggestion: 'low' }

export function effortFor(f: AuditFinding): Recommendation['effort'] {
  if (f.fix) return 'low'
  if (f.category === 'components') return 'high'
  return f.affected.filter((a) => a.kind === 'token').length > 5 ? 'high' : 'medium'
}

export function recommend(findings: AuditFinding[]): Recommendation[] {
  return findings.map((f) => ({
    id: `rec:${f.id}`,
    issueId: f.id,
    title: f.title,
    summary: f.recommendation,
    rationale: `${f.whyItMatters} Expected: ${f.expectedImprovement}`,
    severity: f.severity,
    category: f.category,
    fix: f.fix,
    impact: IMPACT[f.severity],
    effort: effortFor(f),
  }))
}
