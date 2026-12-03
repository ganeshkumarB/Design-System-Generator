/**
 * Value consolidation: how many colours, font sizes, weights and families the product uses, which
 * are the same value written or defined more than once, which are near-duplicates that could be one
 * value, and what each group could become. Built from the token intelligence of a scan; nothing here
 * changes code. Grouping is deterministic: the most used value leads, and every member of a group is
 * within the chosen distance of its leader, so a group never chains far from where it started.
 */
import { hexToOklch } from '../engine/color'
import type { FlatToken } from '../types/designSystem'
import type { ValueFamily } from './collect'
import type { TokenIntelligence } from './tokens'
import { normaliseValue } from './tokens'
import { labDistance, parseColour, toLab } from './values'

export type ConsolidationFamily = Extract<ValueFamily, 'color' | 'font-size' | 'font-weight' | 'font-family'>
export const CONSOLIDATION_FAMILIES: ConsolidationFamily[] = ['color', 'font-size', 'font-weight', 'font-family']
export const CONSOLIDATION_LABEL: Record<ConsolidationFamily, { one: string; many: string }> = {
  color: { one: 'colour', many: 'Colours' }, 'font-size': { one: 'font size', many: 'Font sizes' },
  'font-weight': { one: 'font weight', many: 'Font weights' }, 'font-family': { one: 'font family', many: 'Font families' },
}

export type Strictness = 'strict' | 'balanced' | 'broad'
/** Largest distance between a group's leader and any member: OKLab ΔE for colours, px for sizes, weight steps */
export const THRESHOLD: Record<Strictness, Record<ConsolidationFamily, number>> = {
  strict: { color: 0.02, 'font-size': 0.25, 'font-weight': 0, 'font-family': 0 },
  balanced: { color: 0.04, 'font-size': 0.5, 'font-weight': 0, 'font-family': 0 },
  broad: { color: 0.08, 'font-size': 1, 'font-weight': 100, 'font-family': 0 },
}
export const STRICTNESS_HELP: Record<Strictness, string> = {
  strict: 'Only differences nobody can see: colours within ΔE 0.02, sizes within a quarter pixel (rounding from rem).',
  balanced: 'Differences most people only notice side by side: colours within ΔE 0.04, sizes within half a pixel (13px and 13.5px).',
  broad: 'Shades of the same hue and neighbouring sizes: colours within ΔE 0.08, sizes within 1 px (13px and 14px), weights one step apart.',
}

export type Hue = 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'purple' | 'pink' | 'neutral'
export const HUE_LABEL: Record<Hue, string> = { red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', teal: 'Teal', blue: 'Blue', purple: 'Purple', pink: 'Pink', neutral: 'Neutral' }
export const HUES: Hue[] = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'neutral']

/** Hue family from OKLCH: low chroma is neutral, the rest by hue angle */
/**
 * Below this OKLCH chroma a colour reads as grey. Pale tints sit just above it (#fef2f2, an error
 * background, is 0.013; #ffeaea 0.023), so it is low on purpose: a tint is a colour decision.
 */
export const TINT_CHROMA = 0.01
/** Two tints this many degrees of hue apart are different colours, however close they measure */
export const MAX_HUE_GAP = 30

export function hueOf(hex: string): Hue {
  const { c, h } = hexToOklch(hex)
  if (c < TINT_CHROMA) return 'neutral'
  // Pinks and raspberries wrap round 0° (#db2777 sits near 1°, #ec4899 near 354°); pure reds sit near 25–30°
  if (h >= 320 || h < 10) return 'pink'
  if (h < 45) return 'red'
  if (h < 75) return 'orange'
  if (h < 110) return 'yellow'
  if (h < 165) return 'green'
  if (h < 210) return 'teal'
  if (h < 275) return 'blue'
  return 'purple'
}

export type Role = 'error' | 'success' | 'warning' | 'info' | 'brand' | 'text' | 'background' | 'border'
const ROLE_FROM_NAME: Array<[Role, RegExp]> = [
  ['error', /error|danger|negative|critical|fail|invalid|destructive/i],
  ['success', /success|positive|valid(?!ate)|confirm/i],
  ['warning', /warn|caution|attention/i],
  ['info', /(^|[-_$])info/i],
  ['brand', /primary|brand|accent/i],
  ['text', /(^|[-_$])(text|fg|ink|font-colou?r)/i],
  ['background', /(^|[-_$])(bg|background|surface|fill)/i],
  ['border', /border|divider|stroke|outline/i],
]
/** How a design token's path says what it is for */
const ROLE_IN_TOKEN: Record<Role, RegExp> = {
  error: /error|danger|negative|critical/i, success: /success|positive/i, warning: /warn|caution/i, info: /info/i,
  brand: /primary|brand|accent/i, text: /\.(text|fg|foreground|ink)\b/i, background: /background|surface|\.bg\b|canvas/i, border: /border|divider|outline|stroke/i,
}
const ROLE_FROM_PROP: Record<string, Role> = { color: 'text', 'background-color': 'background', 'border-color': 'border', border: 'border', 'border-top': 'border', 'border-right': 'border', 'border-bottom': 'border', 'border-left': 'border', outline: 'border' }

export interface ValueVariable { name: string; references: number; file?: string; line?: number }

/** One distinct value, however many ways it is written or defined */
export interface ValueEntry {
  key: string
  family: ConsolidationFamily
  /** Comparable form: hex (with /alpha), px, weight, lower-cased family */
  value: string
  /** As written in the code, literals and variable definitions together */
  spellings: string[]
  /** Literal uses plus references to the variables that hold it */
  uses: number
  literalUses: number
  variables: ValueVariable[]
  files: string[]
  components: string[]
  modules: string[]
  props: string[]
  roles: Role[]
  hue?: Hue
  /** Number for distance: px, weight */
  num?: number
}

export type Target =
  | { kind: 'system'; token: string; cssVar: string; value: string; match: 'exact' | 'close' }
  | { kind: 'variable'; name: string; value: string }
  | { kind: 'value'; value: string }

export interface ValueGroup {
  /** The leader's key: stable while the leader stays the most used value */
  id: string
  family: ConsolidationFamily
  members: ValueEntry[]
  uses: number
  /** Largest distance of a member from the leader */
  spread: number
  target: Target
  /** What the code suggested, before the person's choice */
  suggested: Target
  /** Targets on offer: design tokens near the group, the product's variables, the members' values */
  options: Target[]
  roles: Role[]
  hue?: Hue
}

export interface FamilyReport {
  family: ConsolidationFamily
  entries: ValueEntry[]
  groups: ValueGroup[]
  summary: {
    uses: number
    distinct: number
    /** Values written in more than one way, defined as more than one variable, or both a variable and a literal */
    sameValueManyWays: number
    /** Groups of two or more values */
    mergeableGroups: number
    valuesInMergeable: number
    /** Distinct values once every group is one value */
    after: number
  }
}

export interface ConsolidationDecisions {
  strictness: Strictness
  /** Value keys kept apart from any group */
  separate: string[]
  /** Group id → the key of the chosen target (see targetKey) */
  targets: Record<string, string>
}
export const DEFAULT_DECISIONS: ConsolidationDecisions = { strictness: 'balanced', separate: [], targets: {} }

export const targetKey = (t: Target): string => (t.kind === 'system' ? `system:${t.token}` : t.kind === 'variable' ? `variable:${t.name}` : `value:${t.value}`)
export const targetValue = (t: Target): string => t.value

const add = <T,>(list: T[], v: T) => { if (!list.includes(v)) list.push(v) }

/** Every distinct value of one family: hard-coded literals and the product's variables */
export function collectEntries(ti: TokenIntelligence, family: ConsolidationFamily, remBase = 16): ValueEntry[] {
  const byKey = new Map<string, ValueEntry>()
  const entry = (value: string): ValueEntry => {
    const key = `${family}|${value}`
    let e = byKey.get(key)
    if (!e) {
      e = { key, family, value, spellings: [], uses: 0, literalUses: 0, variables: [], files: [], components: [], modules: [], props: [], roles: [] }
      if (family === 'color') e.hue = hueOf(value.slice(0, 7))
      else if (family !== 'font-family') e.num = parseFloat(value)
      byKey.set(key, e)
    }
    return e
  }
  for (const h of ti.hardcoded) {
    if (h.family !== family) continue
    const e = entry(h.value)
    for (const s of h.spellings ?? [h.example]) add(e.spellings, s)
    e.uses += h.count
    e.literalUses += h.count
    for (const x of h.files) add(e.files, x)
    for (const x of h.components) add(e.components, x)
    for (const x of h.modules) add(e.modules, x)
    for (const x of h.props) { add(e.props, x); const r = ROLE_FROM_PROP[x]; if (r) add(e.roles, r) }
  }
  for (const t of ti.product) {
    if (t.undefined || t.family !== family) continue
    const norm = normaliseValue(family, t.resolved, remBase)
    if (!norm) continue
    const e = entry(norm)
    const def = t.definitions[0]
    e.variables.push({ name: t.name, references: t.references, ...(def ? { file: def.file, line: def.line } : {}) })
    add(e.spellings, t.value)
    e.uses += t.references
    for (const d of t.definitions) add(e.files, d.file)
    for (const u of t.users) add(e.components, u.componentId)
    for (const m of t.modules) add(e.modules, m)
    for (const [role, re] of ROLE_FROM_NAME) if (re.test(t.name)) add(e.roles, role)
  }
  for (const e of byKey.values()) e.variables.sort((a, b) => b.references - a.references || a.name.localeCompare(b.name))
  return [...byKey.values()].sort(byUse)
}

const byUse = (a: ValueEntry, b: ValueEntry) => b.uses - a.uses || b.variables.length - a.variables.length || a.value.localeCompare(b.value)

const alphaOf = (v: string) => { const m = /\/([\d.]+)$/.exec(v); return m ? parseFloat(m[1]) : 1 }

/** Distance between two values of a family, or Infinity when they can never be one value */
export function distance(family: ConsolidationFamily, a: ValueEntry | string, b: ValueEntry | string): number {
  const av = typeof a === 'string' ? a : a.value
  const bv = typeof b === 'string' ? b : b.value
  if (av === bv) return 0
  switch (family) {
    case 'color':
      // Different opacity is a different decision: a 50% overlay is not a solid colour
      if (Math.abs(alphaOf(av) - alphaOf(bv)) > 0.05) return Infinity
      // Very light or dark colours measure close whatever their hue: a grey never merges with a tint,
      // and tints only merge within a narrow band of hue (an error pink is not an info blue)
      if (!sameColourKind(av.slice(0, 7), bv.slice(0, 7))) return Infinity
      return labDistance(toLab(av.slice(0, 7)), toLab(bv.slice(0, 7)))
    case 'font-size': case 'font-weight': return Math.abs(parseFloat(av) - parseFloat(bv))
    case 'font-family': return Infinity
  }
}

function sameColourKind(a: string, b: string): boolean {
  const x = hexToOklch(a), y = hexToOklch(b)
  const tx = x.c >= TINT_CHROMA, ty = y.c >= TINT_CHROMA
  if (tx !== ty) return false
  if (!tx) return true
  const gap = Math.abs(x.h - y.h) % 360
  return Math.min(gap, 360 - gap) <= MAX_HUE_GAP
}

const familyOfToken = (t: FlatToken): ConsolidationFamily | undefined =>
  t.type === 'color' ? 'color' : t.type === 'fontFamily' ? 'font-family' : t.type === 'fontWeight' ? 'font-weight' : /^text\.[\w-]+\.size$/.test(t.path) ? 'font-size' : undefined

/**
 * Design tokens of a family, semantic tokens before primitives (`color.text.error` says more than
 * `color.red.600`). Several tokens can hold one value (white is a background, a surface and text on
 * primary), so up to three are kept per value and the group's role picks between them.
 */
export function systemTargets(flat: FlatToken[], family: ConsolidationFamily, remBase = 16): Array<Extract<Target, { kind: 'system' }> & { norm: string }> {
  const out: Array<Extract<Target, { kind: 'system' }> & { norm: string }> = []
  const perValue = new Map<string, number>()
  const ordered = [...flat.filter((t) => t.group.startsWith('Semantic')), ...flat.filter((t) => !t.group.startsWith('Semantic'))]
  for (const t of ordered) {
    if (familyOfToken(t) !== family) continue
    const norm = normaliseValue(family, t.resolved, remBase)
    const n = norm ? perValue.get(norm) ?? 0 : 0
    if (!norm || n >= 3) continue
    perValue.set(norm, n + 1)
    out.push({ kind: 'system', token: t.path, cssVar: t.cssVar, value: t.resolved, match: 'exact', norm })
  }
  return out
}

/** Groups entries around the most used values; `separate` keys stand alone */
export function groupEntries(entries: ValueEntry[], family: ConsolidationFamily, strictness: Strictness, separate: Set<string> = new Set()): Array<{ leader: ValueEntry; members: ValueEntry[]; spread: number }> {
  const limit = THRESHOLD[strictness][family]
  const groups: Array<{ leader: ValueEntry; members: ValueEntry[]; spread: number }> = []
  for (const e of [...entries].sort(byUse)) {
    if (!separate.has(e.key)) {
      let best: { g: typeof groups[number]; d: number } | undefined
      for (const g of groups) {
        if (separate.has(g.leader.key)) continue
        const d = distance(family, g.leader, e)
        if (d <= limit && (!best || d < best.d)) best = { g, d }
      }
      if (best) { best.g.members.push(e); best.g.spread = Math.max(best.g.spread, best.d); continue }
    }
    groups.push({ leader: e, members: [e], spread: 0 })
  }
  return groups
}

/** What a group could become: an equal design token, then a close one, then the product's own variable, then its most used value */
export function suggestTarget(family: ConsolidationFamily, members: ValueEntry[], system: ReturnType<typeof systemTargets>, strictness: Strictness): { target: Target; options: Target[] } {
  const limit = Math.max(THRESHOLD[strictness][family], family === 'color' ? 0.02 : family === 'font-size' ? 0.5 : 0)
  const leader = members[0]
  const roles = rolesOf(members)
  // A token named for the group's main role wins a tie: white used as a background is color.background.*, not color.text.on-primary
  // "On-" tokens are text for one particular fill (on-error, on-primary); without evidence of that fill they lose the tie
  const roleRank = (token: string) => { const i = roles.findIndex((r) => ROLE_IN_TOKEN[r].test(token)); return i >= 0 ? i : roles.length + (/\.on-/.test(token) ? 1 : 0) }
  const near = system
    .map((s) => ({ s, d: Math.min(...members.map((m) => distance(family, s.norm, m))) , dl: distance(family, s.norm, leader), r: roleRank(s.token) }))
    .filter((x) => x.d <= limit)
    .sort((a, b) => a.d - b.d || a.r - b.r || a.dl - b.dl)
  const systemOptions: Target[] = near.slice(0, 4).map(({ s, d }) => ({ kind: 'system', token: s.token, cssVar: s.cssVar, value: s.norm, match: d === 0 ? 'exact' : 'close' }))
  const variableOptions: Target[] = members.flatMap((m) => m.variables.map((v) => ({ kind: 'variable' as const, name: v.name, value: m.value, refs: v.references })))
    .sort((a, b) => b.refs - a.refs || a.name.localeCompare(b.name)).slice(0, 6).map(({ refs: _r, ...t }) => t)
  // The most used members; a long tail of one-off values would only bury the useful choices
  const valueOptions: Target[] = members.slice(0, 8).map((m) => ({ kind: 'value', value: m.value }))
  const options = [...systemOptions, ...variableOptions, ...valueOptions]
  const exact = systemOptions.find((o) => o.kind === 'system' && o.match === 'exact')
  return { target: exact ?? systemOptions[0] ?? variableOptions[0] ?? valueOptions[0], options }
}

const rolesOf = (members: ValueEntry[]): Role[] => {
  const score = new Map<Role, number>()
  for (const m of members) for (const r of m.roles) score.set(r, (score.get(r) ?? 0) + Math.max(1, m.uses))
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([r]) => r)
}

export function buildFamilyReport(ti: TokenIntelligence, flat: FlatToken[], family: ConsolidationFamily, decisions: ConsolidationDecisions = DEFAULT_DECISIONS, remBase = 16): FamilyReport {
  const entries = collectEntries(ti, family, remBase)
  const system = systemTargets(flat, family, remBase)
  const separate = new Set(decisions.separate)
  const groups: ValueGroup[] = groupEntries(entries, family, decisions.strictness, separate).map(({ leader, members, spread }) => {
    const { target: suggested, options } = suggestTarget(family, members, system, decisions.strictness)
    const chosen = decisions.targets[leader.key]
    const target = (chosen && options.find((o) => targetKey(o) === chosen)) || suggested
    return { id: leader.key, family, members, uses: members.reduce((n, m) => n + m.uses, 0), spread, target, suggested, options, roles: rolesOf(members), ...(leader.hue ? { hue: leader.hue } : {}) }
  })
  groups.sort((a, b) => b.members.length - a.members.length || b.uses - a.uses || a.id.localeCompare(b.id))
  const mergeable = groups.filter((g) => g.members.length > 1)
  return {
    family, entries, groups,
    summary: {
      uses: entries.reduce((n, e) => n + e.uses, 0),
      distinct: entries.length,
      sameValueManyWays: entries.filter((e) => e.spellings.length > 1 || e.variables.length > 1 || (e.variables.length > 0 && e.literalUses > 0)).length,
      mergeableGroups: mergeable.length,
      valuesInMergeable: mergeable.reduce((n, g) => n + g.members.length, 0),
      after: groups.length,
    },
  }
}

export function buildConsolidation(ti: TokenIntelligence, flat: FlatToken[], decisions: Partial<Record<ConsolidationFamily, ConsolidationDecisions>> = {}, remBase = 16): Record<ConsolidationFamily, FamilyReport> {
  return Object.fromEntries(CONSOLIDATION_FAMILIES.map((f) => [f, buildFamilyReport(ti, flat, f, decisions[f] ?? DEFAULT_DECISIONS, remBase)])) as Record<ConsolidationFamily, FamilyReport>
}

// ── Plan export: what each value becomes, for review now and for a code change later ──────────────

export interface PlanMeta { scan: { id: string; label: string; createdAt: string }; system: { id: string; name: string } }

const targetText = (t: Target) => (t.kind === 'system' ? `${t.token} (${t.cssVar})` : t.kind === 'variable' ? t.name : t.value)

export function planJson(reports: Record<ConsolidationFamily, FamilyReport>, meta: PlanMeta): string {
  return JSON.stringify({
    $format: 'dsg-consolidation', $formatVersion: 1, ...meta,
    families: CONSOLIDATION_FAMILIES.map((f) => ({
      family: f, summary: reports[f].summary,
      groups: reports[f].groups.filter((g) => g.members.length > 1 || g.target.kind === 'system').map((g) => ({
        target: g.target,
        members: g.members.map((m) => ({ value: m.value, spellings: m.spellings, uses: m.uses, variables: m.variables.map((v) => v.name), files: m.files })),
      })),
    })),
  }, null, 2)
}

const csvCell = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }

export function planCsv(reports: Record<ConsolidationFamily, FamilyReport>): string {
  const rows: Array<Array<string | number>> = [['family', 'group', 'target', 'value', 'written as', 'uses', 'variables', 'files']]
  for (const f of CONSOLIDATION_FAMILIES) {
    for (const [i, g] of reports[f].groups.entries()) {
      for (const m of g.members) rows.push([f, i + 1, targetText(g.target), m.value, m.spellings.join(' | '), m.uses, m.variables.map((v) => v.name).join(' | '), m.files.length])
    }
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n'
}

export function planMarkdown(reports: Record<ConsolidationFamily, FamilyReport>, meta: PlanMeta): string {
  const lines = [`# Value consolidation · ${meta.scan.label}`, '', `Scan of ${meta.scan.createdAt.slice(0, 10)}, compared with ${meta.system.name}. Nothing in the code has been changed.`, '']
  lines.push('| | Uses | Distinct | Same value, more than one way | Groups to merge | After |', '| --- | ---: | ---: | ---: | ---: | ---: |')
  for (const f of CONSOLIDATION_FAMILIES) { const s = reports[f].summary; lines.push(`| ${CONSOLIDATION_LABEL[f].many} | ${s.uses} | ${s.distinct} | ${s.sameValueManyWays} | ${s.mergeableGroups} (${s.valuesInMergeable} values) | ${s.after} |`) }
  for (const f of CONSOLIDATION_FAMILIES) {
    const groups = reports[f].groups.filter((g) => g.members.length > 1)
    if (!groups.length) continue
    lines.push('', `## ${CONSOLIDATION_LABEL[f].many}`, '')
    for (const g of groups) lines.push(`- **${targetText(g.target)}** ← ${g.members.map((m) => `\`${m.value}\` ×${m.uses}`).join(', ')}`)
  }
  return lines.join('\n') + '\n'
}

/** True when a colour value parses, for callers that render swatches */
export const isColourValue = (v: string) => !!parseColour(v.split('/')[0])
