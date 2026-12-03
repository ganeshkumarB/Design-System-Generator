/**
 * Design drift: the product implementation compared with the approved design system.
 *
 * Confirmed violations are literal values read from a component's own source, or from a stylesheet it
 * imports, that are on no approved list and close to nothing that is. Possible deviations are values
 * close to an approved one, values whose meaning depends on configuration the scan cannot read
 * (Tailwind's palette, a Tailwind config), and values attributed to a component by class name only.
 * Values written through a variable are judged where the variable is defined, once.
 */
import type { ScanResult, ScannedComponent, StyleState } from '../codebase/types'
import type { Classification } from '../codebase/classify'
import { variantKey } from '../codebase/intelligence'
import { componentValues, modulesOf, sourceHexLiterals, type ValueFamily } from './collect'
import { namingIsHeuristic, namingProblem, type RuleId, type Severity } from './rules'
import { approvedOf, familyEnabled, familySeverity, judge, TW_CONFIGURED, TW_DEFAULT, type Standards, type Verdict } from './standards'
import { normaliseValue, tokenFamily, type TokenIntelligence } from './tokens'
import { hasUnresolvedVar } from './values'

export type DriftCategory = 'color' | 'spacing' | 'typography' | 'radius' | 'shadow' | 'button' | 'variant' | 'naming'
export type Certainty = 'confirmed' | 'possible'

export const DRIFT_LABEL: Record<DriftCategory, string> = {
  color: 'Colours', spacing: 'Spacing', typography: 'Typography', radius: 'Radius', shadow: 'Shadows', button: 'Button variants', variant: 'Inconsistent variants', naming: 'Naming',
}

export interface DriftLocation { file: string; line?: number }

export interface DriftFinding {
  /** Stable across scans while the component, property family and value stay the same */
  id: string
  category: DriftCategory
  rule: RuleId | 'variants'
  certainty: Certainty
  severity: Severity
  subject: 'component' | 'token'
  /** Component or token name */
  name: string
  componentId?: string
  family?: ValueFamily
  properties: string[]
  states: StyleState[]
  /** The value as found */
  original: string
  /** The approved value it should be, or the nearest one */
  approved?: string
  /** Design token holding the approved value */
  approvedToken?: string
  locations: DriftLocation[]
  modules: string[]
  /** Components affected: the component itself, or every user of a token */
  components: string[]
  /** Times the affected components are rendered */
  usageCount: number
  detail: string
  assumption?: string
  /** The component is a button: findings here are non-standard button styles */
  button?: boolean
}

export interface DriftSummary {
  /** Governed values judged (keywords and values defined outside the scan are not) */
  checked: number
  approved: number
  tokenised: number
  confirmed: number
  possible: number
  skipped: number
  byCategory: Record<DriftCategory, { confirmed: number; possible: number }>
  /** Share of judged values that follow the approved system, 0–1; null when nothing could be judged */
  consistency: number | null
}

export interface DriftReport { findings: DriftFinding[]; summary: DriftSummary }

const CATEGORY_OF: Record<ValueFamily, DriftCategory> = { color: 'color', spacing: 'spacing', radius: 'radius', 'font-size': 'typography', 'font-weight': 'typography', 'font-family': 'typography', shadow: 'shadow' }
const RULE_OF: Record<ValueFamily, RuleId> = { color: 'colors', spacing: 'spacing', radius: 'radius', 'font-size': 'typography', 'font-weight': 'typography', 'font-family': 'typography', shadow: 'shadows' }

/** Props that pick a component's look; `type` is left out because on buttons it is submit or reset */
export const STYLE_VARIANT_PROPS = ['variant', 'kind', 'appearance', 'intent', 'tone', 'color', 'look', 'theme', 'severity', 'styleType', 'buttonType']
const SIZE_PROPS = ['size']

const isButton = (k: Classification | undefined): boolean => k?.category === 'action'
const emptyCounts = (): DriftSummary['byCategory'] => ({ color: { confirmed: 0, possible: 0 }, spacing: { confirmed: 0, possible: 0 }, typography: { confirmed: 0, possible: 0 }, radius: { confirmed: 0, possible: 0 }, shadow: { confirmed: 0, possible: 0 }, button: { confirmed: 0, possible: 0 }, variant: { confirmed: 0, possible: 0 }, naming: { confirmed: 0, possible: 0 } })

/**
 * Utility classes are turned into values with Tailwind's default scale at scan time; a tailwind.config the
 * scan cannot read may change that scale, so an off-scale utility is only possible when one exists.
 */
function certaintyOf(v: Verdict, sourceKind: string | undefined, tailwindConfig: boolean, arbitrary = false): Certainty | null {
  if (v.kind === 'violation') return sourceKind === 'global-class' || (sourceKind === 'tailwind' && tailwindConfig && !arbitrary) ? 'possible' : 'confirmed'
  if (v.kind === 'possible') return 'possible'
  return null
}

export function detectDrift(scan: ScanResult, standards: Standards, tokens: TokenIntelligence, classes: Map<string, Classification>): DriftReport {
  const rules = standards.rules
  const findings = new Map<string, DriftFinding>()
  const summary: DriftSummary = { checked: 0, approved: 0, tokenised: 0, confirmed: 0, possible: 0, skipped: 0, byCategory: emptyCounts(), consistency: null }

  const record = (f: DriftFinding, merge: { property?: string; state?: StyleState; location?: { file: string; line?: number } }) => {
    const existing = findings.get(f.id)
    const target = existing ?? f
    if (!existing) findings.set(f.id, f)
    if (merge.property && !target.properties.includes(merge.property)) target.properties.push(merge.property)
    if (merge.state && !target.states.includes(merge.state)) target.states.push(merge.state)
    if (merge.location && !target.locations.some((l) => l.file === merge.location!.file && l.line === merge.location!.line)) target.locations.push(merge.location)
    // A finding is only as certain as its weakest piece of evidence is strong: one confirmed sighting confirms it
    if (existing && f.certainty === 'confirmed') existing.certainty = 'confirmed'
  }

  // ── Component style values
  for (const c of scan.components) {
    const button = isButton(classes.get(c.id))
    const values = componentValues(c)
    for (const v of values) {
      if (!familyEnabled(rules, v.family)) continue
      if (v.via) { summary.tokenised++; continue }
      const verdict = judge(standards, v.family, v.value)
      if (verdict.kind === 'skip') { summary.skipped++; continue }
      if (verdict.kind === 'token') { summary.tokenised++; continue }
      summary.checked++
      if (verdict.kind === 'ok') { summary.approved++; continue }
      const certainty = certaintyOf(verdict, v.sourceKind, standards.tailwindConfig, v.arbitrary)!
      const fromUtility = v.sourceKind === 'tailwind' && !v.arbitrary
      const assumption = fromUtility ? `Read from a Tailwind utility class with ${standards.tailwindConfig ? TW_CONFIGURED : TW_DEFAULT}` : verdict.assumption
      if (certainty === 'confirmed') summary.confirmed++; else summary.possible++
      const norm = normaliseValue(v.family, v.value, rules.remBase) ?? v.value
      const approved = approvedOf(verdict)
      const category = CATEGORY_OF[v.family]
      const detail = verdict.kind === 'violation' || verdict.kind === 'possible' ? verdict.detail : ''
      record({
        id: `drift:${c.id}:${v.family}:${norm}`,
        category, rule: RULE_OF[v.family], certainty, severity: familySeverity(rules, v.family), subject: 'component', name: c.name, componentId: c.id, family: v.family,
        properties: [], states: [], original: v.whole && v.family !== 'color' ? `${v.value} (in ${v.prop}: ${v.whole})` : v.value,
        ...(approved ? { approved: approved.display, ...(approved.token ? { approvedToken: approved.token } : {}) } : {}),
        locations: [], modules: modulesOf(c), components: [c.id], usageCount: c.usageCount,
        detail: v.sourceKind === 'global-class' && verdict.kind === 'violation' ? `${detail}. The rule was matched to this component by class name from a stylesheet it does not import, so it may belong to something else.` : detail,
        ...(assumption ? { assumption } : {}),
        ...(button ? { button: true } : {}),
      }, { property: v.prop, state: v.state, location: { file: v.file, ...(v.line ? { line: v.line } : {}) } })
    }
    // Colour literals in the component's script that no declaration accounts for
    if (rules.colors.enabled) {
      const seen = new Set(values.filter((v) => v.family === 'color').map((v) => normaliseValue('color', v.value)))
      for (const h of sourceHexLiterals(c)) {
        const norm = normaliseValue('color', h.value)
        if (!norm || seen.has(norm)) continue
        const verdict = judge(standards, 'color', h.value)
        if (verdict.kind !== 'violation' && verdict.kind !== 'possible') { if (verdict.kind === 'ok') { summary.checked++; summary.approved++ } continue }
        summary.checked++
        summary.possible++
        const approved = approvedOf(verdict)
        // The property is unknown (a theme object, a chart colour): never more than possible
        record({
          id: `drift:${c.id}:color:${norm}`, category: 'color', rule: 'colors', certainty: 'possible', severity: rules.colors.severity, subject: 'component', name: c.name, componentId: c.id, family: 'color',
          properties: [], states: [], original: h.value, ...(approved ? { approved: approved.display, ...(approved.token ? { approvedToken: approved.token } : {}) } : {}),
          locations: [], modules: modulesOf(c), components: [c.id], usageCount: c.usageCount,
          detail: `${verdict.detail}. Found as a literal in the component's source (${h.count}×), not in a style declaration, so where it is used is not known.`,
          ...(button ? { button: true } : {}),
        }, { property: 'source literal', location: { file: c.file, line: c.line } })
      }
    }
  }

  // ── Token definitions in the product's stylesheets
  const byId = new Map(scan.components.map((c) => [c.id, c]))
  for (const t of tokens.product) {
    if (t.undefined) continue
    for (const def of t.definitions) {
      if (hasUnresolvedVar(def.value)) continue
      const family = tokenFamily(t.name, def.value)
      if (!family || !familyEnabled(rules, family)) continue
      const verdict = judge(standards, family, def.value)
      const certainty = certaintyOf(verdict, undefined, standards.tailwindConfig)
      if (!certainty) continue
      const approved = approvedOf(verdict)
      const users = t.users.map((u) => u.componentId)
      findings.set(`drift:token:${t.name}:${def.file}:${def.line}`, {
        id: `drift:token:${t.name}:${def.file}:${def.line}`, category: CATEGORY_OF[family], rule: RULE_OF[family], certainty, severity: familySeverity(rules, family), subject: 'token', name: t.name, family,
        properties: [], states: [], original: def.value, ...(approved ? { approved: approved.display, ...(approved.token ? { approvedToken: approved.token } : {}) } : {}),
        locations: [{ file: def.file, line: def.line }], modules: t.modules, components: users,
        usageCount: users.reduce((n, id) => n + (byId.get(id)?.usageCount ?? 0), 0),
        detail: `${verdict.kind === 'violation' || verdict.kind === 'possible' ? verdict.detail : ''}${def.selector && !/^(:root|html|body|:host)$/.test(def.selector) ? ` (defined under ${def.selector})` : ''}. ${users.length ? `${users.length} component${users.length === 1 ? ' uses' : 's use'} this token.` : 'No scanned component references it.'}`,
        ...((verdict.kind === 'violation' || verdict.kind === 'possible') && verdict.assumption ? { assumption: verdict.assumption } : {}),
      })
    }
  }

  // ── Button variants against the approved list
  if (rules.buttonVariants.enabled) {
    const approvedStyle = rules.buttonVariants.variants
    const approvedSize = rules.buttonVariants.sizes
    for (const c of scan.components) {
      if (!isButton(classes.get(c.id))) continue
      for (const v of c.variants) {
        const list = STYLE_VARIANT_PROPS.includes(v.prop) ? approvedStyle : SIZE_PROPS.includes(v.prop) ? approvedSize : null
        if (!list || !list.length) continue
        for (const value of v.values) {
          if (list.some((a) => a.toLowerCase() === value.toLowerCase())) continue
          const same = list.find((a) => variantKey(a) === variantKey(value))
          const certainty: Certainty = same ? 'possible' : 'confirmed'
          findings.set(`drift:variant:${c.id}:${v.prop}:${value}`, {
            id: `drift:variant:${c.id}:${v.prop}:${value}`, category: 'button', rule: 'buttonVariants', certainty, severity: rules.buttonVariants.severity, subject: 'component', name: c.name, componentId: c.id,
            properties: [v.prop], states: [], original: `${v.prop}="${value}"`, ...(same ? { approved: `${v.prop}="${same}"` } : { approved: list.join(', ') }),
            locations: [{ file: c.file, line: c.line }], modules: modulesOf(c), components: [c.id], usageCount: c.usageCount,
            detail: same ? `"${value}" is spelled "${same}" in the approved button variants` : `"${value}" is not an approved button ${SIZE_PROPS.includes(v.prop) ? 'size' : 'variant'} (approved: ${list.join(', ')})`,
            button: true,
          })
          summary.byCategory.button[certainty]++
        }
      }
    }
  }

  // ── Variants named or spelled differently by components of the same kind
  const groups = new Map<string, ScannedComponent[]>()
  for (const c of scan.components) {
    const k = classes.get(c.id)
    if (!k?.category || !k.kind || !c.variants.length) continue
    const key = `${k.category}:${k.kind}`
    groups.set(key, [...(groups.get(key) ?? []), c])
  }
  for (const [key, list] of groups) {
    if (list.length < 2) continue
    const kind = key.split(':')[1]
    const styleProp = (c: ScannedComponent) => c.variants.find((v) => STYLE_VARIANT_PROPS.includes(v.prop))?.prop
    const counts = new Map<string, number>()
    for (const c of list) { const p = styleProp(c); if (p) counts.set(p, (counts.get(p) ?? 0) + 1) }
    // Ties go to the conventional name (`variant` before `kind` before `appearance`…)
    const dominant = [...counts].sort((a, b) => b[1] - a[1] || STYLE_VARIANT_PROPS.indexOf(a[0]) - STYLE_VARIANT_PROPS.indexOf(b[0]))[0]
    if (dominant && counts.size > 1) {
      for (const c of list) {
        const p = styleProp(c)
        if (!p || p === dominant[0]) continue
        findings.set(`drift:variant-name:${c.id}:${p}`, {
          id: `drift:variant-name:${c.id}:${p}`, category: 'variant', rule: 'variants', certainty: 'possible', severity: 'warning', subject: 'component', name: c.name, componentId: c.id,
          properties: [p], states: [], original: `${p}`, approved: dominant[0], locations: [{ file: c.file, line: c.line }], modules: modulesOf(c), components: [c.id], usageCount: c.usageCount,
          detail: `${c.name} selects its look with "${p}"; ${dominant[1]} other ${kind.toLowerCase()} component${dominant[1] === 1 ? ' uses' : 's use'} "${dominant[0]}"`,
        })
        summary.byCategory.variant.possible++
      }
    }
    // Same meaning, different spelling: `sm` here, `small` there
    const spellings = new Map<string, Map<string, string[]>>()
    for (const c of list) for (const v of c.variants) for (const value of v.values) {
      const k = `${STYLE_VARIANT_PROPS.includes(v.prop) ? 'style' : v.prop}|${variantKey(value)}`
      let m = spellings.get(k)
      if (!m) { m = new Map(); spellings.set(k, m) }
      m.set(value, [...(m.get(value) ?? []), c.id])
    }
    for (const [k, m] of spellings) {
      if (m.size < 2) continue
      // Ties go to the spelling the rules approve, then alphabetical
      const approvedSpelling = new Set([...rules.buttonVariants.variants, ...rules.buttonVariants.sizes].map((x) => x.toLowerCase()))
      const ranked = [...m].sort((a, b) => b[1].length - a[1].length || Number(approvedSpelling.has(b[0].toLowerCase())) - Number(approvedSpelling.has(a[0].toLowerCase())) || a[0].localeCompare(b[0]))
      const [main] = ranked[0]
      for (const [spelling, ids] of ranked.slice(1)) {
        for (const id of ids) {
          const c = list.find((x) => x.id === id)!
          findings.set(`drift:variant-spelling:${id}:${spelling}`, {
            id: `drift:variant-spelling:${id}:${spelling}`, category: 'variant', rule: 'variants', certainty: 'possible', severity: 'warning', subject: 'component', name: c.name, componentId: id,
            properties: [k.split('|')[0] === 'style' ? (styleProp(c) ?? 'variant') : k.split('|')[0]], states: [], original: spelling, approved: main,
            locations: [{ file: c.file, line: c.line }], modules: modulesOf(c), components: [id], usageCount: c.usageCount,
            detail: `${c.name} spells a variant "${spelling}"; other ${kind.toLowerCase()} components spell the same variant "${main}"`,
          })
          summary.byCategory.variant.possible++
        }
      }
    }
  }

  // ── Naming convention
  if (rules.naming.enabled) {
    for (const c of scan.components) {
      if (c.name === 'default' || /^(page|layout|loading|error|not-found|template|route)$/.test(c.name)) continue
      const problem = namingProblem(c.name, rules.naming)
      if (!problem) continue
      const certainty = namingIsHeuristic(problem) ? 'possible' : 'confirmed'
      findings.set(`drift:naming:${c.id}`, {
        id: `drift:naming:${c.id}`, category: 'naming', rule: 'naming', certainty, severity: certainty === 'possible' ? 'warning' : rules.naming.severity, subject: 'component', name: c.name, componentId: c.id,
        properties: [], states: [], original: c.name, locations: [{ file: c.file, line: c.line }], modules: modulesOf(c), components: [c.id], usageCount: c.usageCount,
        detail: `${c.name} ${problem}`,
      })
      summary.byCategory.naming[certainty]++
    }
  }

  const list = [...findings.values()]
  for (const f of list) if (f.category !== 'button' && f.category !== 'variant' && f.category !== 'naming') summary.byCategory[f.category][f.certainty]++
  const good = summary.approved + summary.tokenised
  const judged = good + summary.confirmed + summary.possible
  summary.consistency = judged ? good / judged : null
  list.sort((a, b) => Number(b.certainty === 'confirmed') - Number(a.certainty === 'confirmed') || Number(b.severity === 'error') - Number(a.severity === 'error') || b.usageCount - a.usageCount || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  return { findings: list, summary }
}
