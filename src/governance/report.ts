/**
 * Governance reports: component health, design consistency, token adoption, duplicates, accessibility,
 * drift and recommended improvements, as JSON, CSV and Markdown. Every recommendation names the
 * evidence it rests on: files, components, tokens. Nothing in the product is changed by a report.
 */
import type { ScanResult } from '../codebase/types'
import type { DesignSystem } from '../types/designSystem'
import type { Governance } from './analyze'
import { DRIFT_LABEL, type DriftCategory } from './drift'
import type { DuplicateMappings } from './duplicates'
import { FAMILY_LABEL } from './collect'

export interface Recommendation { id: string; title: string; why: string; evidence: string[]; /** Rough reach: components or values affected */ reach: number }

const pct = (n: number | null) => (n === null ? 'not measurable' : `${Math.round(n * 100)}%`)
const short = (id: string) => id.slice(id.indexOf('#') + 1)

export function recommendations(g: Governance, scan: ScanResult, mappings: DuplicateMappings): Recommendation[] {
  const out: Recommendation[] = []
  const byId = new Map(scan.components.map((c) => [c.id, c]))
  const tokens = g.tokens!
  const drift = g.drift!
  const health = g.health!
  const exact = tokens.hardcoded.filter((h) => h.suggestion?.match === 'exact')
  if (exact.length) out.push({
    id: 'map-literals', reach: exact.reduce((n, h) => n + h.count, 0),
    title: `Replace ${exact.length} hard-coded value${exact.length === 1 ? '' : 's'} with the tokens that already hold them`,
    why: 'These literals equal an existing token exactly, so swapping them changes nothing visually and lets future token changes reach them.',
    evidence: exact.slice(0, 10).map((h) => `${h.example} → ${h.suggestion!.cssVar} (${h.count}× in ${h.components.length} component${h.components.length === 1 ? '' : 's'}; ${h.files.slice(0, 2).join(', ')})`),
  })
  const confirmed = drift.findings.filter((f) => f.certainty === 'confirmed' && f.subject === 'component' && f.category !== 'naming')
  if (confirmed.length) {
    const top = [...new Set(confirmed.sort((a, b) => b.usageCount - a.usageCount).map((f) => f.componentId!))].slice(0, 8)
    out.push({
      id: 'fix-drift', reach: confirmed.length,
      title: `Fix confirmed drift in the most used components first`,
      why: `${confirmed.length} confirmed violation${confirmed.length === 1 ? '' : 's'}. Fixing the most rendered components removes the most visible inconsistency per change.`,
      evidence: top.map((id) => { const c = byId.get(id)!; const n = confirmed.filter((f) => f.componentId === id).length; return `${c.name} (${c.usageCount} uses): ${n} finding${n === 1 ? '' : 's'}, ${c.file}` }),
    })
  }
  const tokenDrift = drift.findings.filter((f) => f.subject === 'token' && f.certainty === 'confirmed')
  if (tokenDrift.length) out.push({
    id: 'align-tokens', reach: tokenDrift.reduce((n, f) => n + f.components.length, 0),
    title: `Align ${tokenDrift.length} product token${tokenDrift.length === 1 ? '' : 's'} with the approved values`,
    why: 'A token defined with an unapproved value spreads the drift to every component that uses it; fixing the definition fixes them all.',
    evidence: tokenDrift.slice(0, 10).map((f) => `${f.name} = ${f.original}${f.approved ? ` (nearest approved ${f.approved}${f.approvedToken ? `, ${f.approvedToken}` : ''})` : ''} at ${f.locations[0]?.file}:${f.locations[0]?.line ?? ''}; ${f.components.length} user${f.components.length === 1 ? '' : 's'}`),
  })
  const unmapped = g.duplicates.filter((d) => d.components.some((id) => id !== d.suggested && !Object.hasOwn(mappings, id)))
  if (unmapped.length) out.push({
    id: 'consolidate', reach: unmapped.reduce((n, d) => n + d.components.length, 0),
    title: `Decide on ${unmapped.length} duplicate candidate group${unmapped.length === 1 ? '' : 's'}`,
    why: 'Each group has a suggested shared component. Mapping the others to it records the decision and gives engineers a migration target; nothing is merged automatically.',
    evidence: unmapped.slice(0, 8).map((d) => `${d.components.map((id) => byId.get(id)?.name ?? short(id)).join(', ')}: keep ${byId.get(d.suggested)?.name} (${Math.round(d.overall * 100)}% similar)`),
  })
  const depUsed = health.deprecatedInUse.map((id) => byId.get(id)!).filter(Boolean)
  if (depUsed.length) out.push({
    id: 'deprecated', reach: depUsed.reduce((n, c) => n + c.usageCount, 0),
    title: `Move ${depUsed.reduce((n, c) => n + c.usageCount, 0)} uses off deprecated components`,
    why: 'Deprecated components still rendered keep old patterns alive.',
    evidence: depUsed.slice(0, 8).map((c) => `${c.name}: ${c.usageCount} uses in ${c.modules.length} module${c.modules.length === 1 ? '' : 's'}${c.deprecated ? ` (${c.deprecated})` : ''}`),
  })
  if (tokens.summary.undefinedReferences) out.push({
    id: 'undefined-tokens', reach: tokens.summary.undefinedReferences,
    title: `Check ${tokens.summary.undefinedReferences} variable${tokens.summary.undefinedReferences === 1 ? '' : 's'} referenced but not defined in the scanned files`,
    why: 'They are either defined outside the scan (a package, a CDN stylesheet) or missing. A missing variable falls back silently in the browser.',
    evidence: tokens.product.filter((p) => p.undefined).slice(0, 10).map((p) => `${p.name}: ${p.references} reference${p.references === 1 ? '' : 's'} in ${p.users.map((u) => byId.get(u.componentId)?.name ?? short(u.componentId)).slice(0, 3).join(', ')}`),
  })
  if (health.unused.certain.length) out.push({
    id: 'unused', reach: health.unused.certain.length,
    title: `Review ${health.unused.certain.length} component${health.unused.certain.length === 1 ? '' : 's'} nothing renders`,
    why: 'Unused components cost maintenance and show up as false options to designers and engineers.',
    evidence: health.unused.certain.slice(0, 10).map((id) => `${byId.get(id)?.name ?? short(id)} (${byId.get(id)?.file ?? ''})`),
  })
  const variants = drift.findings.filter((f) => f.category === 'variant' || f.category === 'button')
  if (variants.length) out.push({
    id: 'variants', reach: variants.length,
    title: `Agree on one variant vocabulary (${variants.length} finding${variants.length === 1 ? '' : 's'})`,
    why: 'The same option named or spelled differently across components makes them harder to learn and to replace with one shared component.',
    evidence: variants.slice(0, 8).map((f) => `${f.name}: ${f.detail}`),
  })
  return out.sort((a, b) => b.reach - a.reach)
}

export interface GovernanceReportInput { g: Governance; scan: ScanResult; ds: DesignSystem; mappings: DuplicateMappings; generatedAt?: string }

export function reportJson({ g, scan, ds, mappings, generatedAt = new Date().toISOString() }: GovernanceReportInput): string {
  const h = g.health!
  return JSON.stringify({
    $format: 'dsg-governance-report', version: 1, generatedAt,
    designSystem: { id: ds.id, name: ds.name, version: ds.version },
    scan: { id: scan.id, createdAt: scan.createdAt, source: scan.source, stats: scan.stats },
    method: 'Static analysis of source text. No product code was executed. Values are read as written; cascade, specificity and runtime theming are not applied.',
    health: { total: h.total, shared: h.shared.length, duplicates: h.duplicates.length, unused: h.unused, inconsistentVariants: h.inconsistentVariants, withoutTokens: h.withoutTokens, noStyleInfo: h.noStyleInfo.length, deprecated: h.deprecated, deprecatedInUse: h.deprecatedInUse, modules: h.modules },
    consistency: { share: h.consistency, ...g.drift!.summary },
    tokenAdoption: { share: h.tokenAdoption, ...g.tokens!.summary, product: g.tokens!.product, hardcoded: g.tokens!.hardcoded },
    duplicates: g.duplicates.map((d) => ({ ...d, mappings: Object.fromEntries(d.components.filter((id) => Object.hasOwn(mappings, id)).map((id) => [id, mappings[id]])) })),
    accessibility: scan.a11y,
    drift: g.drift!.findings,
    rules: g.standards.rules,
    recommendations: recommendations(g, scan, mappings),
  }, null, 2)
}

export function csvField(value: string | number | boolean | undefined): string {
  let s = value === undefined ? '' : String(value)
  if (/^[=+@\t\r-]/.test(s) && !/^-?\d/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function reportCsv({ g, scan }: GovernanceReportInput): string {
  const header = ['type', 'category', 'severity', 'certainty', 'subject', 'file', 'line', 'module', 'property', 'original', 'approved', 'approved_token', 'components', 'usages', 'detail']
  const rows = [header.join(',')]
  const moduleName = new Map(scan.modules.map((m) => [m.id, m.name]))
  const byId = new Map(scan.components.map((c) => [c.id, c]))
  const push = (cells: Array<string | number | undefined>) => rows.push(cells.map(csvField).join(','))
  for (const f of g.drift!.findings) {
    const loc = f.locations[0]
    push(['drift', DRIFT_LABEL[f.category], f.severity, f.certainty, f.name, loc?.file, loc?.line, f.modules.map((m) => moduleName.get(m) ?? m).join('; '), f.properties.join('; '), f.original, f.approved, f.approvedToken, f.components.length, f.usageCount, f.detail])
  }
  for (const h of g.tokens!.hardcoded) push(['hard-coded value', FAMILY_LABEL[h.family], '', h.suggestion ? (h.suggestion.match === 'exact' ? 'maps exactly' : 'maps closely') : 'no token', h.example, h.files[0], '', h.modules.map((m) => moduleName.get(m) ?? m).join('; '), h.props.join('; '), h.value, h.suggestion?.value, h.suggestion?.cssVar, h.components.length, h.count, h.suggestion ? `Could use ${h.suggestion.name}` : 'No existing token holds this value'])
  for (const p of g.tokens!.product.filter((x) => x.undefined)) push(['undefined token', 'Token', '', '', p.name, '', '', p.modules.map((m) => moduleName.get(m) ?? m).join('; '), '', '', '', '', p.users.length, p.references, 'Referenced but not defined in the scanned files'])
  for (const d of g.duplicates) for (const pair of d.pairs) { const c = byId.get(pair.componentId); push(['duplicate', d.origin === 'scan' ? 'Duplicate group' : 'Same function', '', `${Math.round(pair.overall * 100)}% similar`, c?.name, c?.file, c?.line, moduleName.get(c?.module ?? '') ?? c?.module, '', '', byId.get(pair.versus)?.name, '', d.components.length, c?.usageCount, pair.evidence.map((e) => `${e.label}: ${e.detail}`).join(' | ')]) }
  for (const u of scan.unused) { const c = byId.get(u.id); push(['unused', 'Component', '', u.confidence, c?.name, c?.file, c?.line, moduleName.get(c?.module ?? '') ?? c?.module, '', '', '', '', 1, 0, u.reason]) }
  for (const id of g.health!.deprecated) { const c = byId.get(id); push(['deprecated', 'Component', '', '', c?.name, c?.file, c?.line, moduleName.get(c?.module ?? '') ?? c?.module, '', '', '', '', 1, c?.usageCount, c?.deprecated ?? 'Marked deprecated in governance']) }
  for (const a of scan.a11y) push(['accessibility', `WCAG ${a.wcag}`, a.severity, '', a.rule, a.file, a.line, '', '', a.snippet, '', '', a.component ? 1 : 0, '', `${a.message} ${a.suggestion}`])
  return rows.join('\r\n') + '\r\n'
}

const cell = (v: string | number) => String(v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')

export function reportMarkdown({ g, scan, ds, mappings, generatedAt = new Date().toISOString() }: GovernanceReportInput): string {
  const h = g.health!
  const d = g.drift!
  const t = g.tokens!
  const byId = new Map(scan.components.map((c) => [c.id, c]))
  const moduleName = new Map(scan.modules.map((m) => [m.id, m.name]))
  const L: string[] = []
  L.push(`# Design system governance report`, '')
  L.push(`**${scan.source.label}** checked against **${ds.name}** (${ds.version}). Scan from ${scan.createdAt}, report generated ${generatedAt}.`, '')
  L.push('Static analysis of source text: no product code was executed. Values are read as written in components and the stylesheets they use; the browser cascade, specificity and runtime theming are not applied. Findings marked *possible* need a person to confirm them.', '')
  L.push('## Summary', '', '| Measure | Value |', '| --- | ---: |')
  L.push(`| Components | ${h.total} |`, `| Shared (used in 2+ modules) | ${h.shared.length} |`, `| In duplicate candidate groups | ${h.duplicates.length} |`, `| Unused | ${h.unused.certain.length} (+${h.unused.likely.length} possibly used outside the scan) |`)
  L.push(`| Inconsistent variants | ${h.inconsistentVariants.length} |`, `| Without token references | ${h.withoutTokens.length} |`, `| Deprecated | ${h.deprecated.length} (${h.deprecatedInUse.length} still used) |`)
  L.push(`| Design consistency | ${pct(h.consistency)} of ${d.summary.approved + d.summary.tokenised + d.summary.confirmed + d.summary.possible} judged values |`, `| Token adoption | ${pct(h.tokenAdoption)} of governed values written through tokens |`, `| Confirmed drift findings | ${d.findings.filter((f) => f.certainty === 'confirmed').length} |`, `| Possible deviations | ${d.findings.filter((f) => f.certainty === 'possible').length} |`, `| Accessibility findings | ${scan.a11y.length} |`, '')

  L.push('## Recommended improvements', '')
  const recs = recommendations(g, scan, mappings)
  if (!recs.length) L.push('Nothing stands out: no confirmed drift, mappable literals, open duplicates or unused components.', '')
  recs.forEach((r, i) => { L.push(`${i + 1}. **${r.title}.** ${r.why}`); for (const e of r.evidence) L.push(`   - ${e}`) })
  if (recs.length) L.push('')

  L.push('## Design consistency', '', '| Category | Confirmed | Possible |', '| --- | ---: | ---: |')
  for (const [k, v] of Object.entries(d.summary.byCategory) as Array<[DriftCategory, { confirmed: number; possible: number }]>) L.push(`| ${DRIFT_LABEL[k]} | ${v.confirmed} | ${v.possible} |`)
  L.push('')
  if (h.modules.length) { L.push('Where drift is concentrated:', '', '| Module | Components | Confirmed | Possible |', '| --- | ---: | ---: | ---: |'); for (const m of h.modules.slice(0, 12)) L.push(`| ${cell(m.name)} | ${m.components} | ${m.confirmed} | ${m.possible} |`); L.push('') }

  L.push('## Design drift', '')
  const confirmed = d.findings.filter((f) => f.certainty === 'confirmed')
  if (!confirmed.length) L.push('No confirmed violations.', '')
  else {
    L.push('| Subject | Category | Found | Approved | Where | Detail |', '| --- | --- | --- | --- | --- | --- |')
    for (const f of confirmed.slice(0, 150)) L.push(`| ${cell(f.name)} | ${DRIFT_LABEL[f.category]} | \`${cell(f.original)}\` | ${f.approved ? `\`${cell(f.approved)}\`${f.approvedToken ? ` (${f.approvedToken})` : ''}` : '–'} | \`${cell(f.locations[0]?.file ?? '')}${f.locations[0]?.line ? `:${f.locations[0].line}` : ''}\` | ${cell(f.detail)} |`)
    if (confirmed.length > 150) L.push('', `…and ${confirmed.length - 150} more in the JSON and CSV exports.`)
    L.push('')
  }
  const possible = d.findings.filter((f) => f.certainty === 'possible')
  if (possible.length) L.push(`${possible.length} possible deviations are listed in the JSON and CSV exports.`, '')

  L.push('## Token adoption', '')
  L.push(`${t.summary.productTokens} tokens defined in the product's stylesheets${t.definitionsAvailable ? '' : ' (this scan predates token definitions; scan again to list them)'}, ${t.summary.unusedProductTokens} of them unreferenced. ${t.summary.undefinedReferences} variables referenced but not defined in the scan. ${t.summary.systemTokensReferenced} design system tokens referenced by name.`, '')
  const mappable = t.hardcoded.filter((x) => x.suggestion)
  if (mappable.length) { L.push('Hard-coded values an existing token holds:', '', '| Value | Uses | Components | Token | Match |', '| --- | ---: | ---: | --- | --- |'); for (const x of mappable.slice(0, 40)) L.push(`| \`${cell(x.example)}\` | ${x.count} | ${x.components.length} | \`${cell(x.suggestion!.cssVar)}\` | ${x.suggestion!.match} |`); L.push('') }

  L.push('## Duplicate components', '')
  if (!g.duplicates.length) L.push('No duplicate candidates.', '')
  for (const dup of g.duplicates.slice(0, 40)) {
    L.push(`- **${dup.components.map((id) => byId.get(id)?.name ?? short(id)).join(', ')}** (${Math.round(dup.overall * 100)}% similar): ${dup.reason}. Suggested shared component: ${byId.get(dup.suggested)?.name}.`)
    for (const p of dup.pairs) { const m = mappings[p.componentId]; L.push(`  - ${byId.get(p.componentId)?.name}: ${p.evidence.map((e) => `${e.label.toLowerCase()} ${e.score === null ? 'n/a' : `${Math.round(e.score * 100)}%`}`).join(', ')}${m ? `; mapped to ${m.target.kind === 'system' ? m.target.name : byId.get(m.target.id)?.name ?? m.target.id}` : ''}`) }
  }
  if (g.duplicates.length) L.push('')

  L.push('## Component health', '')
  if (h.deprecatedInUse.length) { L.push('Deprecated and still used:', ''); for (const id of h.deprecatedInUse) { const c = byId.get(id)!; L.push(`- ${c.name} (\`${c.file}\`): ${c.usageCount} uses`) } L.push('') }
  if (h.unused.certain.length) { L.push('Unused:', ''); for (const id of h.unused.certain.slice(0, 40)) { const c = byId.get(id); L.push(`- ${c?.name} (\`${c?.file}\`)`) } L.push('') }
  if (h.attention.length) { L.push('Needs attention:', '', '| Component | Module | Uses | Why |', '| --- | --- | ---: | --- |'); for (const a of h.attention.slice(0, 20)) { const c = byId.get(a.id)!; L.push(`| ${cell(c.name)} | ${cell(moduleName.get(c.module) ?? c.module)} | ${c.usageCount} | ${cell(a.reasons.join('; '))} |`) } L.push('') }

  L.push('## Accessibility findings', '')
  if (!scan.a11y.length) L.push('No static accessibility findings in the scanned source.', '')
  else {
    const counts = { fail: 0, warn: 0, manual: 0 }
    for (const a of scan.a11y) counts[a.severity]++
    L.push(`${counts.fail} failures, ${counts.warn} warnings and ${counts.manual} that need a manual check. Static checks only; a full audit needs the running product and assistive technology.`, '')
    L.push('| Rule | WCAG | Severity | Where | Message |', '| --- | --- | --- | --- | --- |')
    for (const a of scan.a11y.slice(0, 40)) L.push(`| ${a.rule} | ${a.wcag} | ${a.severity} | \`${cell(a.file)}:${a.line}\` | ${cell(a.message)} |`)
    L.push('')
  }
  L.push('## Limitations', '')
  L.push('- Styles from UI libraries, CSS-in-JS themes resolved at runtime, and Tailwind configuration are not read; values that depend on them are possible deviations at most.')
  L.push('- A declaration found in a stylesheet carries no line number; the stylesheet file is named instead.')
  L.push('- Usage counts are static JSX references in the scanned files; code outside the scan is not seen.')
  L.push('')
  return L.join('\n')
}
