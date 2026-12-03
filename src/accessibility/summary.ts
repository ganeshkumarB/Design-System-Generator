/** Counting, filtering and grouping of workspace findings. Pure functions; the page memoises their results. */
import { CATEGORIES, OUTCOMES, SOURCES, type CategoryId, type FindingSource, type Outcome, type WcagRef, type WorkspaceFinding } from './types'
import { MANUAL_CHECKS, manualProgress, manualStatusOf, type ManualCategory, type ManualCheck, type ManualProgress, type ManualState } from './manual'
import { compareCriterionIds } from './wcag'

export type Counts = Record<Outcome, number>
const zero = (): Counts => ({ pass: 0, warning: 0, failure: 0, manual: 0 })

export interface WorkspaceSummary {
  /** Automated findings by outcome. `manual` adds the checklist items nobody has reviewed yet to the scanner's manual findings. */
  totals: Counts
  byCategory: Record<CategoryId, Counts>
  /** Automated findings only. The codebase never has passes: its scanner reports problems only. */
  bySource: Record<FindingSource, Counts>
  /** Reviewer-set checklist statuses, kept apart from automated results */
  manualReview: ManualProgress
  /** Checklist items not reviewed yet, per checklist category */
  checklistOpen: Record<ManualCategory, number>
  /** Scanner findings that need a person */
  scannerManual: number
  automatedChecks: number
}

export function summarize(findings: WorkspaceFinding[], manual: ManualState | undefined, checks: ManualCheck[] = MANUAL_CHECKS): WorkspaceSummary {
  const totals = zero()
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c.id, zero()])) as Record<CategoryId, Counts>
  const bySource = Object.fromEntries(SOURCES.map((s) => [s, zero()])) as Record<FindingSource, Counts>
  for (const f of findings) {
    totals[f.outcome]++
    byCategory[f.category][f.outcome]++
    bySource[f.source][f.outcome]++
  }
  const scannerManual = totals.manual
  const checklistOpen = Object.fromEntries([...CATEGORIES.map((c) => c.id), 'general'].map((id) => [id, 0])) as Record<ManualCategory, number>
  for (const c of checks) {
    if (manualStatusOf(manual, c.id) !== 'not-reviewed') continue
    checklistOpen[c.category]++
    totals.manual++
    if (c.category !== 'general') byCategory[c.category].manual++
  }
  return { totals, byCategory, bySource, manualReview: manualProgress(manual, checks), checklistOpen, scannerManual, automatedChecks: findings.length - scannerManual }
}

export type OutcomeFilter = Outcome | 'issues' | 'all'
export interface FindingFilter {
  outcome: OutcomeFilter
  category: CategoryId | 'all'
  /** Criterion id, matched against the primary and the related criteria */
  criterion: string
  themeId: string
  rule: string
  query: string
}
export const DEFAULT_FILTER: FindingFilter = { outcome: 'issues', category: 'all', criterion: 'all', themeId: 'all', rule: 'all', query: '' }

const haystack = (f: WorkspaceFinding) => `${f.title} ${f.affected.label} ${f.affected.componentName ?? ''} ${f.ruleName} ${f.rule} ${f.wcag.id} ${f.wcag.name} ${f.affected.themeName ?? ''}`.toLowerCase()

export function filterFindings(findings: WorkspaceFinding[], filter: FindingFilter): WorkspaceFinding[] {
  const terms = filter.query.toLowerCase().split(/\s+/).filter(Boolean)
  return findings.filter((f) => {
    if (filter.outcome === 'issues' ? f.outcome === 'pass' : filter.outcome !== 'all' && f.outcome !== filter.outcome) return false
    if (filter.category !== 'all' && f.category !== filter.category) return false
    if (filter.criterion !== 'all' && f.wcag.id !== filter.criterion && !f.alsoWcag?.some((c) => c.id === filter.criterion)) return false
    // Findings without a theme (dimension tokens, most component checks) hold in every theme
    if (filter.themeId !== 'all' && f.affected.themeId !== undefined && f.affected.themeId !== filter.themeId) return false
    if (filter.rule !== 'all' && f.rule !== filter.rule) return false
    if (terms.length) { const h = haystack(f); if (!terms.every((t) => h.includes(t))) return false }
    return true
  })
}

const RANK: Record<Outcome, number> = { failure: 0, warning: 1, manual: 2, pass: 3 }

export type GroupBy = 'rule' | 'affected'
export interface FindingGroup { key: string; label: string; detail?: string; findings: WorkspaceFinding[]; counts: Counts }

function affectedKey(f: WorkspaceFinding): { key: string; label: string; detail?: string } {
  const a = f.affected
  if (a.kind === 'component') return { key: `component:${a.componentId ?? a.label}`, label: a.label, detail: a.builtIn ? 'Library component' : 'Custom component' }
  if (a.kind === 'source') return a.componentId ? { key: `code:${a.componentId}`, label: a.componentName ?? a.componentId, detail: a.file } : { key: `file:${a.file ?? a.label}`, label: a.file ?? a.label, detail: 'Outside a component' }
  if (a.kind === 'token-pair') return { key: `token:${a.token ?? a.label}`, label: a.token ?? a.label, detail: 'Token' }
  return { key: `token:${a.label}`, label: a.label, detail: 'Token' }
}

/** Groups ordered worst first, then by size; findings inside a group ordered worst first */
export function groupFindings(findings: WorkspaceFinding[], by: GroupBy): FindingGroup[] {
  const groups = new Map<string, FindingGroup>()
  for (const f of findings) {
    const k = by === 'rule' ? { key: f.rule, label: f.ruleName, detail: `${f.wcag.id} ${f.wcag.name}` } : affectedKey(f)
    let g = groups.get(k.key)
    if (!g) { g = { ...k, findings: [], counts: zero() }; groups.set(k.key, g) }
    g.findings.push(f)
    g.counts[f.outcome]++
  }
  const worst = (g: FindingGroup) => OUTCOMES.find((o) => g.counts[o] > 0) ?? 'pass'
  const list = [...groups.values()]
  for (const g of list) g.findings.sort((a, b) => RANK[a.outcome] - RANK[b.outcome])
  return list.sort((a, b) => RANK[worst(a)] - RANK[worst(b)] || b.findings.length - a.findings.length || a.label.localeCompare(b.label))
}

/** Criteria present in a list of findings (primary and related), in numeric order */
export function criteriaIn(findings: WorkspaceFinding[]): WcagRef[] {
  const map = new Map<string, WcagRef>()
  for (const f of findings) { map.set(f.wcag.id, f.wcag); for (const c of f.alsoWcag ?? []) map.set(c.id, c) }
  return [...map.values()].sort((a, b) => compareCriterionIds(a.id, b.id))
}

/** Rules present in a list of findings, by name */
export function rulesIn(findings: WorkspaceFinding[]): Array<{ rule: string; name: string }> {
  const map = new Map<string, string>()
  for (const f of findings) if (!map.has(f.rule)) map.set(f.rule, f.ruleName)
  return [...map.entries()].map(([rule, name]) => ({ rule, name })).sort((a, b) => a.name.localeCompare(b.name))
}

/** Window of a list for one page; the page is clamped so a shrinking list never shows an empty page */
export function paginate<T>(items: T[], page: number, size: number): { items: T[]; page: number; pages: number; from: number; to: number } {
  const pages = Math.max(1, Math.ceil(items.length / size))
  const p = Math.min(Math.max(1, Math.floor(page) || 1), pages)
  const from = (p - 1) * size
  return { items: items.slice(from, from + size), page: p, pages, from: items.length ? from + 1 : 0, to: Math.min(from + size, items.length) }
}
