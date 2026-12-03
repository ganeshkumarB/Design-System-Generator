/**
 * Recommendations gathered from the engines the app already has: governance (drift, token use, duplicates),
 * the design audit, the accessibility audit and Component Intelligence. Nothing is invented here: each
 * recommendation carries the reasoning and the evidence its source engine produced, and where a change can be
 * made deterministically it offers a proposal instead of applying anything.
 */
import type { Intelligence, ReviewDecision } from '../codebase/intelligence'
import type { ScanResult } from '../codebase/types'
import { auditAccessibility } from '../engine/a11y'
import type { Governance } from '../governance/analyze'
import type { DuplicateMappings } from '../governance/duplicates'
import { recommendations as governanceRecommendations } from '../governance/report'
import { runAudit } from '../intelligence'
import type { DesignSystem } from '../types/designSystem'
import { contrastFixOperation, type TokenOperation } from './tokens'

export type RecommendationSource = 'accessibility' | 'design-audit' | 'drift' | 'tokens' | 'duplicates' | 'consistency' | 'mapping' | 'patterns'
export const SOURCE_LABEL: Record<RecommendationSource, string> = {
  accessibility: 'Accessibility audit', 'design-audit': 'Design audit', drift: 'Design drift', tokens: 'Token usage', duplicates: 'Duplicate detection', consistency: 'Component consistency', mapping: 'Component Intelligence', patterns: 'Existing patterns',
}

export interface CopilotRecommendation {
  id: string
  source: RecommendationSource
  priority: 'high' | 'medium' | 'low'
  title: string
  /** Why this matters and why it is ranked where it is */
  reasoning: string
  evidence: string[]
  /** Where to look in the app */
  href?: string
  /** A token change the copilot can prepare as a proposal */
  operation?: TokenOperation
  /** Rough count of components or values it reaches, used for ranking within a priority */
  reach: number
}

export interface RecommendInput {
  ds: DesignSystem
  scan: ScanResult | null
  governance: Governance | null
  mappings: DuplicateMappings
  intelligence: Intelligence | null
  decisions: Record<string, ReviewDecision>
}

const GOV_SOURCE: Record<string, RecommendationSource> = { 'map-literals': 'tokens', 'align-tokens': 'tokens', 'undefined-tokens': 'tokens', 'fix-drift': 'drift', consolidate: 'duplicates', variants: 'consistency', deprecated: 'consistency', unused: 'patterns' }
const GOV_HREF: Partial<Record<RecommendationSource, string>> = { tokens: '#/gv-tokens', drift: '#/gv-drift?c=confirmed', duplicates: '#/gv-duplicates', consistency: '#/gv-health' }

export function buildRecommendations(input: RecommendInput): CopilotRecommendation[] {
  const { ds, scan, governance: g } = input
  const out: CopilotRecommendation[] = []

  // Accessibility of the system's own colour pairs
  const a11y = auditAccessibility(ds)
  const fails = a11y.themes.flatMap((t) => t.checks.filter((c) => c.status === 'fail').map((c) => ({ t, c })))
  if (fails.length) {
    const op = contrastFixOperation(ds)
    out.push({
      id: 'a11y-contrast', source: 'accessibility', priority: 'high', reach: fails.length,
      title: `Fix ${fails.length} failing contrast pair${fails.length === 1 ? '' : 's'} in the system's themes`,
      reasoning: `Every component that uses these token pairs inherits the failure, so fixing the tokens fixes all of them at once. The target is WCAG ${a11y.target.toUpperCase()} (${a11y.textMinimum}:1 for text).${op ? ' The audit has a passing shade for some of them, which can be prepared as a proposal.' : ''}`,
      evidence: fails.slice(0, 8).map(({ t, c }) => `${t.themeName}: ${c.label} is ${c.ratio ?? '—'}:1, needs ${c.required}:1 (${c.fgToken} on ${c.bgToken})`),
      href: '#/accessibility', ...(op ? { operation: op } : {}),
    })
  }

  // Design audit of the system
  const audit = runAudit(ds).recommendations
  const rank = { critical: 0, warning: 1, suggestion: 2 }
  // One entry per kind of finding, and none for contrast when the grouped contrast entry above covers it
  const hasContrast = out.some((r) => r.id === 'a11y-contrast')
  const groups = new Map<string, typeof audit>()
  for (const r of audit.filter((x) => x.severity !== 'suggestion' && !(hasContrast && /contrast/i.test(x.title)))) groups.set(r.title, [...(groups.get(r.title) ?? []), r])
  for (const [title, rs] of [...groups].sort((a, b) => rank[a[1][0].severity] - rank[b[1][0].severity] || b[1].length - a[1].length).slice(0, 5)) {
    const r = rs[0]
    out.push({ id: `audit-${r.id}`, source: 'design-audit', priority: rs.some((x) => x.severity === 'critical') ? 'high' : 'medium', reach: rs.length, title: rs.length > 1 ? `${title} (${rs.length})` : title, reasoning: r.rationale || r.summary, evidence: rs.map((x) => x.summary), href: '#/intelligence' })
  }

  // Governance: drift, token use, duplicates, consistency
  if (g && scan && g.drift) {
    for (const r of governanceRecommendations(g, scan, input.mappings)) {
      const source = GOV_SOURCE[r.id] ?? 'consistency'
      out.push({ id: `gov-${r.id}`, source, priority: r.id === 'unused' ? 'medium' : source === 'drift' || r.reach >= 25 ? 'high' : 'medium', reach: r.reach, title: r.title, reasoning: r.why, evidence: r.evidence, href: GOV_HREF[source] ?? '#/gv-reports' })
    }
  }

  // Component Intelligence: heavily used components with no design system equivalent
  const intel = input.intelligence
  if (intel) {
    const none = intel.recommendations.filter((r) => r.action === 'no-equivalent' && input.decisions[r.id] !== 'accepted' && r.usageCount >= 5).sort((a, b) => b.usageCount - a.usageCount)
    if (none.length) out.push({
      id: 'intel-no-equivalent', source: 'mapping', priority: none[0].usageCount >= 20 ? 'high' : 'medium', reach: none.reduce((n, r) => n + r.usageCount, 0),
      title: `Add design system components for ${none.length} heavily used product component${none.length === 1 ? '' : 's'} with no equivalent`,
      reasoning: 'A pattern used this often in the product without a system counterpart is where new inconsistency comes from: every team rebuilds it. A system component gives them one to adopt.',
      evidence: none.slice(0, 6).map((r) => `${r.name} (${r.usageCount} uses, ${r.file})${r.role ? `, plays the ${r.role.role} role` : ''}`),
      href: '#/cb-intelligence',
    })
    const consolidations = intel.consolidations.filter((c) => c.components.length >= 3).sort((a, b) => b.totalUsages - a.totalUsages)
    if (consolidations.length) out.push({
      id: 'intel-consolidate', source: 'patterns', priority: 'medium', reach: consolidations.reduce((n, c) => n + c.components.length, 0),
      title: `Consolidate ${consolidations.length} role${consolidations.length === 1 ? '' : 's'} that several product components play`,
      reasoning: 'Several components doing the same job means the same fix has to land in several places. The existing pattern with the most usages is the natural one to keep.',
      evidence: consolidations.slice(0, 6).map((c) => `${c.role}: ${c.components.length} components, ${c.totalUsages} usages${c.target ? ` → ${c.target.name}` : ''} (${c.reason})`),
      href: '#/cb-intelligence',
    })
  }

  // Code accessibility: the most frequent failing rule
  if (scan?.a11y.length) {
    const failing = scan.a11y.filter((f) => f.severity === 'fail')
    if (failing.length) {
      const byRule = new Map<string, number>()
      for (const f of failing) byRule.set(f.rule, (byRule.get(f.rule) ?? 0) + 1)
      const [rule, n] = [...byRule].sort((a, b) => b[1] - a[1])[0]
      out.push({ id: 'code-a11y', source: 'accessibility', priority: 'high', reach: failing.length, title: `Fix ${failing.length} accessibility failure${failing.length === 1 ? '' : 's'} found in the product code`, reasoning: `These are static failures (for example a control with no accessible name), so they are certain rather than suspected. ${rule} is the most frequent (${n}).`, evidence: failing.slice(0, 6).map((f) => `${f.rule} (WCAG ${f.wcag}): ${f.message} · ${f.file}:${f.line}`), href: '#/accessibility' })
    }
  }

  // Within a priority, what users feel comes first: accessibility, then visual consistency, then structure and cleanup
  const p = { high: 0, medium: 1, low: 2 }
  const weight: Record<RecommendationSource, number> = { accessibility: 0, 'design-audit': 1, drift: 2, tokens: 3, consistency: 4, duplicates: 5, mapping: 6, patterns: 7 }
  return out.sort((a, b) => p[a.priority] - p[b.priority] || weight[a.source] - weight[b.source] || b.reach - a.reach)
}
