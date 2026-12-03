/**
 * Component health: counts a design system team watches, each backed by the list of components it
 * counts, so every number on the dashboard can be opened and checked. There is no blended score:
 * the two ratios shown (design consistency and token adoption) are plain shares of judged values.
 */
import type { ScanResult, ScannedComponent } from '../codebase/types'
import { componentValues, sourceHexLiterals } from './collect'
import type { DriftReport } from './drift'
import type { TokenIntelligence } from './tokens'
import { tailwindName } from './values'

export interface DeprecationMark { note: string; at: string }
export type Deprecations = Record<string, DeprecationMark>

export interface HealthReport {
  total: number
  /** Used in two or more product modules */
  shared: string[]
  /** In at least one duplicate group */
  duplicates: string[]
  /** Nothing renders them; `likely` are exported from a package entry or barrel and may be used outside the scan */
  unused: { certain: string[]; likely: string[] }
  /** Variant findings: names or spellings that differ from other components of the same kind */
  inconsistentVariants: string[]
  /** Style values written only as literals: no variables, no theme utilities */
  withoutTokens: string[]
  /** No style information at all in the scan (styles from a UI library or outside the scanned files) */
  noStyleInfo: string[]
  /** `@deprecated` in source, or marked by you */
  deprecated: string[]
  /** Deprecated and still rendered somewhere */
  deprecatedInUse: string[]
  consistency: number | null
  tokenAdoption: number | null
  /** Where confirmed drift is concentrated */
  modules: Array<{ id: string; name: string; components: number; confirmed: number; possible: number }>
  /** Components with the most to fix, weighted by how often they are rendered */
  attention: Array<{ id: string; reasons: string[]; weight: number }>
}

/** How a component's governed values are written */
export function tokenProfile(c: ScannedComponent): { tokenised: number; literal: number } {
  let tokenised = c.tokenRefs.filter((t) => t.kind === 'css-var').reduce((n, t) => n + t.count, 0)
  let literal = sourceHexLiterals(c).reduce((n, h) => n + h.count, 0)
  for (const v of componentValues(c)) {
    const tw = tailwindName(v.value)
    if (v.via || (tw && !tw.name.startsWith('['))) tokenised++
    else if (/^(-?\d|#|rgb|hsl|tw:\[)/i.test(v.value)) literal++
  }
  return { tokenised, literal }
}

export function buildHealth(scan: ScanResult, drift: DriftReport, tokens: TokenIntelligence, marks: Deprecations = {}): HealthReport {
  const components = scan.components
  const inDup = new Set(scan.duplicates.flatMap((d) => d.components))
  const withoutTokens: string[] = []
  const noStyleInfo: string[] = []
  for (const c of components) {
    if (!c.style && !c.tokenRefs.length) { noStyleInfo.push(c.id); continue }
    const p = tokenProfile(c)
    if (p.literal > 0 && p.tokenised === 0) withoutTokens.push(c.id)
  }
  const deprecated = components.filter((c) => c.deprecated || Object.hasOwn(marks, c.id)).map((c) => c.id)
  const byId = new Map(components.map((c) => [c.id, c]))

  const moduleName = new Map(scan.modules.map((m) => [m.id, m.name]))
  const perModule = new Map<string, { confirmed: number; possible: number; components: Set<string> }>()
  for (const f of drift.findings) {
    if (f.subject !== 'component' || !f.componentId) continue
    const c = byId.get(f.componentId)
    if (!c) continue
    const m = perModule.get(c.module) ?? { confirmed: 0, possible: 0, components: new Set<string>() }
    m[f.certainty]++
    m.components.add(c.id)
    perModule.set(c.module, m)
  }

  const reasons = new Map<string, string[]>()
  const note = (id: string, why: string) => { const r = reasons.get(id) ?? []; if (!r.includes(why)) r.push(why); reasons.set(id, r) }
  const confirmedBy = new Map<string, number>()
  for (const f of drift.findings) if (f.subject === 'component' && f.componentId && f.certainty === 'confirmed') confirmedBy.set(f.componentId, (confirmedBy.get(f.componentId) ?? 0) + 1)
  for (const [id, n] of confirmedBy) note(id, `${n} confirmed drift finding${n === 1 ? '' : 's'}`)
  for (const id of inDup) note(id, 'Possible duplicate')
  for (const id of withoutTokens) note(id, 'No token references')
  for (const id of deprecated) if ((byId.get(id)?.usageCount ?? 0) > 0) note(id, 'Deprecated but still used')
  const attention = [...reasons].map(([id, r]) => ({ id, reasons: r, weight: r.length * Math.log2(2 + (byId.get(id)?.usageCount ?? 0)) }))
    .sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id)).slice(0, 25)

  const adoptionBase = tokens.summary.tokenisedValues + tokens.summary.literalValues
  return {
    total: components.length,
    shared: components.filter((c) => c.modules.length >= 2).map((c) => c.id),
    duplicates: components.filter((c) => inDup.has(c.id)).map((c) => c.id),
    unused: { certain: scan.unused.filter((u) => u.confidence !== 'low').map((u) => u.id), likely: scan.unused.filter((u) => u.confidence === 'low').map((u) => u.id) },
    inconsistentVariants: [...new Set(drift.findings.filter((f) => f.category === 'variant' && f.componentId).map((f) => f.componentId!))],
    withoutTokens,
    noStyleInfo,
    deprecated,
    deprecatedInUse: deprecated.filter((id) => (byId.get(id)?.usageCount ?? 0) > 0),
    consistency: drift.summary.consistency,
    tokenAdoption: adoptionBase ? tokens.summary.tokenisedValues / adoptionBase : null,
    modules: [...perModule].map(([id, m]) => ({ id, name: moduleName.get(id) ?? id, components: m.components.size, confirmed: m.confirmed, possible: m.possible }))
      .sort((a, b) => b.confirmed - a.confirmed || b.possible - a.possible || a.name.localeCompare(b.name)),
    attention,
  }
}
