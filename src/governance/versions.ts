/**
 * Governance versions: a snapshot of everything that defines the approved standard at a point in time
 * (the design system, the rules, duplicate mappings, deprecations) together with a compact copy of the
 * scan it was judged against, so two versions can be compared without the original scans.
 */
import type { CodeToken, PackageDependency, ScanDiff, ScanResult, ScanSource, ScanStats, ScannedComponent } from '../codebase/types'
import { diffScans } from '../codebase/engine/report'
import type { DesignSystem } from '../types/designSystem'
import { diffSnapshots, snapshotFromSystem } from '../figma/sync/diffEngine'
import type { TokenDiff } from '../figma/types/figma.types'
import type { DuplicateMappings } from './duplicates'
import type { Deprecations } from './health'
import type { GovernanceRules, RuleId } from './rules'
import { RULE_LABEL } from './rules'
import type { Governance } from './analyze'
import { tokenNamesOf } from './changes'

/** What version comparison needs of a component; usages, styles and markup counts are dropped to keep versions small */
export type CompactComponent = Pick<ScannedComponent, 'id' | 'name' | 'file' | 'line' | 'kind' | 'exported' | 'exportName' | 'module' | 'props' | 'variants' | 'dependencies' | 'fingerprint' | 'status' | 'usageCount' | 'deprecated'> & { tokens: string[] }

export interface VersionMetrics {
  components: number
  consistency: number | null
  tokenAdoption: number | null
  confirmed: number
  possible: number
  duplicates: number
  unused: number
}

export interface GovernanceVersion {
  $format: 'dsg-governance-version'
  version: 1
  id: string
  label: string
  note?: string
  createdAt: string
  /** Saved by the app before a restore or an applied change, not by you */
  auto?: boolean
  systemId: string
  systemName: string
  system: DesignSystem
  rules: GovernanceRules
  mappings: DuplicateMappings
  deprecations: Deprecations
  scan?: {
    id: string
    createdAt: string
    source: ScanSource
    stats: ScanStats
    components: CompactComponent[]
    files: Array<{ path: string; hash: string }>
    tokens?: CodeToken[]
    packages?: PackageDependency[]
  }
  metrics?: VersionMetrics
}

export function compactComponent(c: ScannedComponent): CompactComponent {
  return {
    id: c.id, name: c.name, file: c.file, line: c.line, kind: c.kind, exported: c.exported, ...(c.exportName !== undefined ? { exportName: c.exportName } : {}),
    module: c.module, props: c.props, variants: c.variants, dependencies: c.dependencies, fingerprint: c.fingerprint, status: c.status, usageCount: c.usageCount,
    ...(c.deprecated ? { deprecated: c.deprecated } : {}), tokens: [...tokenNamesOf(c)].sort(),
  }
}

export function metricsOf(g: Governance, scan: ScanResult | null): VersionMetrics | undefined {
  if (!scan || !g.health || !g.drift) return undefined
  return {
    components: scan.components.length,
    consistency: g.health.consistency,
    tokenAdoption: g.health.tokenAdoption,
    confirmed: g.drift.findings.filter((f) => f.certainty === 'confirmed').length,
    possible: g.drift.findings.filter((f) => f.certainty === 'possible').length,
    duplicates: g.duplicates.length,
    unused: g.health.unused.certain.length + g.health.unused.likely.length,
  }
}

export function createVersion(input: { id: string; label: string; note?: string; auto?: boolean; system: DesignSystem; rules: GovernanceRules; mappings: DuplicateMappings; deprecations: Deprecations; scan: ScanResult | null; governance: Governance | null }): GovernanceVersion {
  const { scan } = input
  const v: GovernanceVersion = {
    $format: 'dsg-governance-version', version: 1, id: input.id, label: input.label.trim() || 'Untitled version', createdAt: new Date().toISOString(),
    systemId: input.system.id, systemName: input.system.name, system: structuredClone(input.system), rules: structuredClone(input.rules),
    mappings: structuredClone(input.mappings), deprecations: structuredClone(input.deprecations),
  }
  if (input.note?.trim()) v.note = input.note.trim()
  if (input.auto) v.auto = true
  if (scan) {
    v.scan = {
      id: scan.id, createdAt: scan.createdAt, source: scan.source, stats: scan.stats,
      components: scan.components.map(compactComponent), files: scan.files.map((f) => ({ path: f.path, hash: f.hash })),
      ...(scan.tokens ? { tokens: scan.tokens } : {}), ...(scan.packages ? { packages: scan.packages } : {}),
    }
  }
  const m = input.governance ? metricsOf(input.governance, scan) : undefined
  if (m) v.metrics = m
  return v
}

// ── Comparison ────────────────────────────────────────────────────────────────

export interface RuleChange { rule: RuleId | 'remBase'; label: string; changes: string[] }
export interface VersionComparison {
  from: GovernanceVersion
  to: GovernanceVersion
  tokens: TokenDiff[]
  tokenCounts: Record<string, number>
  /** Null when either version has no scan */
  components: ScanDiff | null
  tokenReferenceChanges: Array<{ id: string; name: string; added: string[]; removed: string[] }>
  rules: RuleChange[]
  mappings: Array<{ componentId: string; before?: string; after?: string }>
  deprecations: Array<{ componentId: string; kind: 'added' | 'removed' }>
  metrics: Array<{ key: keyof VersionMetrics; label: string; before: number | null; after: number | null }>
}

/** A compact scan rebuilt into the shape the scan diff reads */
function asScan(v: GovernanceVersion): ScanResult | null {
  if (!v.scan) return null
  const s = v.scan
  return {
    $format: 'dsg-scan', version: 1, id: s.id, createdAt: s.createdAt, source: s.source, stats: s.stats,
    files: s.files.map((f) => ({ path: f.path, hash: f.hash, language: 'other', bytes: 0, parsed: true })),
    components: s.components.map((c) => ({ ...c, externalDependencies: [], styleFiles: [], tokenRefs: [], usages: [], modules: [], hooks: [], elements: {}, loc: 0, notes: [] })),
    modules: [], duplicates: [], unused: [], a11y: [], unsupported: [], warnings: [],
  }
}

const listDiff = (label: string, a: Array<string | number>, b: Array<string | number>): string[] => {
  const A = new Set(a.map(String)), B = new Set(b.map(String))
  const added = [...B].filter((x) => !A.has(x))
  const removed = [...A].filter((x) => !B.has(x))
  return [...(added.length ? [`${label} added: ${added.join(', ')}`] : []), ...(removed.length ? [`${label} removed: ${removed.join(', ')}`] : [])]
}

export function compareRules(a: GovernanceRules, b: GovernanceRules): RuleChange[] {
  const out: RuleChange[] = []
  const base = (id: RuleId, x: { enabled: boolean; severity: string }, y: { enabled: boolean; severity: string }, more: string[]) => {
    const changes = [...(x.enabled !== y.enabled ? [y.enabled ? 'Turned on' : 'Turned off'] : []), ...(x.severity !== y.severity ? [`Severity ${x.severity} → ${y.severity}`] : []), ...more]
    if (changes.length) out.push({ rule: id, label: RULE_LABEL[id], changes })
  }
  if (a.remBase !== b.remBase) out.push({ rule: 'remBase', label: 'Pixels per rem', changes: [`${a.remBase} → ${b.remBase}`] })
  base('colors', a.colors, b.colors, listDiff('Colours', a.colors.values, b.colors.values))
  base('spacing', a.spacing, b.spacing, listDiff('Values', a.spacing.values, b.spacing.values))
  base('radius', a.radius, b.radius, listDiff('Values', a.radius.values, b.radius.values))
  base('typography', a.typography, b.typography, [...listDiff('Sizes', a.typography.fontSizes, b.typography.fontSizes), ...listDiff('Weights', a.typography.fontWeights, b.typography.fontWeights), ...listDiff('Families', a.typography.fontFamilies, b.typography.fontFamilies)])
  base('shadows', a.shadows, b.shadows, listDiff('Shadows', a.shadows.values, b.shadows.values))
  base('buttonVariants', a.buttonVariants, b.buttonVariants, [...listDiff('Variants', a.buttonVariants.variants, b.buttonVariants.variants), ...listDiff('Sizes', a.buttonVariants.sizes, b.buttonVariants.sizes)])
  base('naming', a.naming, b.naming, [...(a.naming.style !== b.naming.style || a.naming.pattern !== b.naming.pattern ? [`Pattern ${a.naming.style === 'pascal' ? 'PascalCase' : a.naming.pattern} → ${b.naming.style === 'pascal' ? 'PascalCase' : b.naming.pattern}`] : []), ...listDiff('Banned words', a.naming.bannedWords, b.naming.bannedWords)])
  return out
}

const METRIC_LABEL: Record<keyof VersionMetrics, string> = { components: 'Components', consistency: 'Design consistency', tokenAdoption: 'Token adoption', confirmed: 'Confirmed drift', possible: 'Possible drift', duplicates: 'Duplicate candidates', unused: 'Unused components' }

/** `from` is the older version */
export function compareVersions(from: GovernanceVersion, to: GovernanceVersion): VersionComparison {
  const tokens = diffSnapshots(snapshotFromSystem(from.system, from.label), snapshotFromSystem(to.system, to.label))
  const a = asScan(from)
  const b = asScan(to)
  const refs: VersionComparison['tokenReferenceChanges'] = []
  if (from.scan && to.scan) {
    const before = new Map(from.scan.components.map((c) => [c.id, c]))
    for (const c of to.scan.components) {
      const p = before.get(c.id)
      if (!p) continue
      const added = c.tokens.filter((t) => !p.tokens.includes(t))
      const removed = p.tokens.filter((t) => !c.tokens.includes(t))
      if (added.length || removed.length) refs.push({ id: c.id, name: c.name, added, removed })
    }
  }
  const label = (m: DuplicateMappings[string] | undefined) => (m ? (m.target.kind === 'system' ? `${m.target.name} (design system)` : m.target.id) : undefined)
  const mapIds = new Set([...Object.keys(from.mappings), ...Object.keys(to.mappings)])
  const mappings = [...mapIds].map((id) => ({ componentId: id, before: label(from.mappings[id]), after: label(to.mappings[id]) })).filter((m) => m.before !== m.after)
  const depIds = new Set([...Object.keys(from.deprecations), ...Object.keys(to.deprecations)])
  const deprecations = [...depIds].flatMap((id) => (Object.hasOwn(from.deprecations, id) === Object.hasOwn(to.deprecations, id) ? [] : [{ componentId: id, kind: Object.hasOwn(to.deprecations, id) ? 'added' as const : 'removed' as const }]))
  const keys = Object.keys(METRIC_LABEL) as Array<keyof VersionMetrics>
  return {
    from, to,
    tokens: tokens.entries.filter((e) => e.kind !== 'unchanged'),
    tokenCounts: tokens.counts,
    components: a && b ? diffScans(a, b) : null,
    tokenReferenceChanges: refs,
    rules: compareRules(from.rules, to.rules),
    mappings,
    deprecations,
    metrics: keys.map((k) => ({ key: k, label: METRIC_LABEL[k], before: from.metrics?.[k] ?? null, after: to.metrics?.[k] ?? null })).filter((m) => m.before !== m.after),
  }
}

const pct = (n: number | null) => (n === null ? '–' : `${Math.round(n * 100)}%`)
const fmt = (k: keyof VersionMetrics, n: number | null) => (k === 'consistency' || k === 'tokenAdoption' ? pct(n) : n === null ? '–' : String(n))
const cell = (v: string) => v.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')

export function comparisonMarkdown(c: VersionComparison): string {
  const L: string[] = []
  L.push(`# Governance version comparison`, '', `From **${c.from.label}** (${c.from.createdAt}) to **${c.to.label}** (${c.to.createdAt}).`, '')
  L.push('## Metrics', '')
  if (!c.metrics.length) L.push('No metric changed.', '')
  else { L.push('| Metric | Before | After |', '| --- | ---: | ---: |'); for (const m of c.metrics) L.push(`| ${m.label} | ${fmt(m.key, m.before)} | ${fmt(m.key, m.after)} |`); L.push('') }
  L.push('## Token changes', '')
  if (!c.tokens.length) L.push('No token changed.', '')
  else { L.push('| Token | Change | Before | After |', '| --- | --- | --- | --- |'); for (const t of c.tokens) L.push(`| \`${cell(t.path)}\` | ${t.kind}${t.renamedFrom ? ` from \`${cell(t.renamedFrom)}\`` : ''} | ${cell(t.local ?? '–')} | ${cell(t.remote ?? '–')} |`); L.push('') }
  L.push('## Component changes', '')
  if (!c.components) L.push('One of the versions was saved without a scan.', '')
  else {
    const d = c.components
    L.push(`${d.added.length} added, ${d.removed.length} removed, ${d.changed.length} modified. Files: ${d.filesAdded} added, ${d.filesRemoved} removed, ${d.filesChanged} changed.`, '')
    for (const x of d.added) L.push(`- Added **${x.name}** \`${x.file}\``)
    for (const x of d.removed) L.push(`- Removed **${x.name}** \`${x.file}\``)
    for (const x of d.changed) L.push(`- Modified **${x.name}** \`${x.file}\`: ${x.changes.join('; ')}`)
    for (const x of c.tokenReferenceChanges) L.push(`- Token references of **${x.name}**: ${[...x.added.map((t) => `+${t}`), ...x.removed.map((t) => `−${t}`)].join(', ')}`)
    L.push('')
  }
  L.push('## Rule changes', '')
  if (!c.rules.length) L.push('No rule changed.', '')
  for (const r of c.rules) L.push(`- **${r.label}**: ${r.changes.join('; ')}`)
  if (c.rules.length) L.push('')
  if (c.mappings.length || c.deprecations.length) {
    L.push('## Decisions', '')
    for (const m of c.mappings) L.push(`- Mapping of \`${m.componentId}\`: ${m.before ?? 'none'} → ${m.after ?? 'none'}`)
    for (const d of c.deprecations) L.push(`- \`${d.componentId}\` ${d.kind === 'added' ? 'marked deprecated' : 'no longer marked deprecated'}`)
    L.push('')
  }
  return L.join('\n')
}

export function versionMarkdown(v: GovernanceVersion): string {
  const L: string[] = [`# Governance version: ${v.label}`, '', `Saved ${v.createdAt}${v.auto ? ' automatically' : ''} for **${v.systemName}**.${v.note ? ` ${v.note}` : ''}`, '']
  if (v.metrics) {
    L.push('| Metric | Value |', '| --- | ---: |')
    for (const k of Object.keys(METRIC_LABEL) as Array<keyof VersionMetrics>) L.push(`| ${METRIC_LABEL[k]} | ${fmt(k, v.metrics[k])} |`)
    L.push('')
  }
  L.push(v.scan ? `Judged against the scan of ${v.scan.source.label} from ${v.scan.createdAt} (${v.scan.components.length} components).` : 'Saved without a scan.', '')
  L.push(`Rules: ${(['colors', 'spacing', 'radius', 'typography', 'shadows', 'buttonVariants', 'naming'] as RuleId[]).map((r) => `${RULE_LABEL[r]} ${v.rules[r].enabled ? `on (${v.rules[r].severity})` : 'off'}`).join('; ')}.`, '')
  L.push(`${Object.keys(v.mappings).length} duplicate mappings, ${Object.keys(v.deprecations).length} components marked deprecated.`, '')
  return L.join('\n')
}
