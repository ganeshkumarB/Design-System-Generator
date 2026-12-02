import type { AuditCategory, Fix, Severity } from './audit.types'

export interface Recommendation {
  id: string
  issueId: string
  title: string
  summary: string
  rationale: string
  severity: Severity
  category: AuditCategory
  /** Present only when the engine can apply it safely and deterministically */
  fix?: Fix
  impact: 'high' | 'medium' | 'low'
  effort: 'low' | 'medium' | 'high'
}
