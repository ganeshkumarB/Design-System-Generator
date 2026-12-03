/**
 * Change impact analysis: what a change to a token or a component would touch, before anyone approves
 * it. Everything listed is found in the scan or the design system by reference (a variable name, an
 * import, a rendered component); equal values elsewhere are reported separately because they would
 * not follow the change.
 */
import type { ScanResult, ScannedComponent } from '../codebase/types'
import type { Classification } from '../codebase/classify'
import { isIconPackage } from '../codebase/classify'
import type { DesignSystem } from '../types/designSystem'
import { buildTokenIndex, type TokenEntry } from '../engine/tokenModel'
import { setTokenValue } from '../engine/tokenEdits'
import { componentCatalog } from '../engine/componentCatalog'
import { auditTheme, formatRatio } from '../components/tokens/contrast'
import { componentValues, modulesOf } from './collect'
import { judge, type Standards } from './standards'
import { tokenFamily, type TokenIntelligence } from './tokens'

export type ImpactTarget = { kind: 'system-token'; path: string } | { kind: 'product-token'; name: string } | { kind: 'component'; id: string }
export type TokenChange = { kind: 'value'; to: string } | { kind: 'rename'; to: string } | { kind: 'remove' }
export type ComponentChange = { kind: 'remove' } | { kind: 'rename'; to: string } | { kind: 'remove-prop'; prop: string } | { kind: 'restyle' }
export type ProposedChange = TokenChange | ComponentChange

export interface AffectedComponent { id: string; name: string; file: string; line: number; how: string; usageCount: number }
export interface AffectedFile { file: string; reasons: string[]; lines: number[] }
export interface BreakingChange { level: 'breaking' | 'risk' | 'info'; message: string; evidence: string[] }
export interface ContrastChange { theme: string; pair: string; before: string; after: string; min: number; passedBefore: boolean; passesAfter: boolean }

export interface ImpactReport {
  target: ImpactTarget
  title: string
  subtitle: string
  change?: ProposedChange
  components: AffectedComponent[]
  /** Components that render an affected component, a step further out */
  indirect: AffectedComponent[]
  files: AffectedFile[]
  modules: Array<{ id: string; name: string; components: number }>
  variants: Array<{ componentId: string; name: string; prop: string; values: string[] }>
  icons: Array<{ name: string; from: string }>
  dependentTokens: Array<{ name: string; value: string; where: string }>
  /** Design system library components built on the token */
  systemComponents: string[]
  breaking: BreakingChange[]
  contrast: ContrastChange[]
  usageSites: number
}

const short = (id: string) => id.slice(id.indexOf('#') + 1)

function fileList(entries: Array<{ file: string; reason: string; line?: number }>): AffectedFile[] {
  const map = new Map<string, AffectedFile>()
  for (const e of entries) {
    const f = map.get(e.file) ?? { file: e.file, reasons: [], lines: [] }
    if (!f.reasons.includes(e.reason)) f.reasons.push(e.reason)
    if (e.line && !f.lines.includes(e.line)) f.lines.push(e.line)
    map.set(e.file, f)
  }
  return [...map.values()].map((f) => ({ ...f, lines: f.lines.sort((a, b) => a - b) })).sort((a, b) => a.file.localeCompare(b.file))
}

function moduleList(scan: ScanResult, comps: ScannedComponent[]): ImpactReport['modules'] {
  const name = new Map(scan.modules.map((m) => [m.id, m.name]))
  const counts = new Map<string, number>()
  for (const c of comps) for (const m of modulesOf(c)) counts.set(m, (counts.get(m) ?? 0) + 1)
  return [...counts].map(([id, n]) => ({ id, name: name.get(id) ?? id, components: n })).sort((a, b) => b.components - a.components || a.name.localeCompare(b.name))
}

function iconsOf(comps: ScannedComponent[], byId: Map<string, ScannedComponent>, classes: Map<string, Classification>): ImpactReport['icons'] {
  const out = new Map<string, { name: string; from: string }>()
  for (const c of comps) {
    for (const d of c.externalDependencies) if (isIconPackage(d.from)) out.set(`${d.from}:${d.name}`, { name: d.name, from: d.from })
    for (const dep of c.dependencies) if (classes.get(dep)?.category === 'icon') { const ic = byId.get(dep); if (ic) out.set(dep, { name: ic.name, from: ic.file }) }
    if (classes.get(c.id)?.category === 'icon') out.set(c.id, { name: c.name, from: c.file })
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** Components that render any of `ids`, excluding `ids` themselves */
function renderersOf(scan: ScanResult, ids: Set<string>): ScannedComponent[] {
  return scan.components.filter((c) => !ids.has(c.id) && c.dependencies.some((d) => ids.has(d)))
}

/** Modules where a component is rendered; `components` holds the number of usage sites there */
function usageModules(scan: ScanResult, c: ScannedComponent): ImpactReport['modules'] {
  const name = new Map(scan.modules.map((m) => [m.id, m.name]))
  const counts = new Map<string, number>()
  for (const u of c.usages) counts.set(u.module, (counts.get(u.module) ?? 0) + 1)
  return [...counts].map(([id, n]) => ({ id, name: name.get(id) ?? id, components: n })).sort((a, b) => b.components - a.components || a.name.localeCompare(b.name))
}

const asAffected = (c: ScannedComponent, how: string): AffectedComponent => ({ id: c.id, name: c.name, file: c.file, line: c.line, how, usageCount: c.usageCount })

function variantsOf(comps: ScannedComponent[]): ImpactReport['variants'] {
  return comps.flatMap((c) => c.variants.map((v) => ({ componentId: c.id, name: c.name, prop: v.prop, values: v.values })))
}

export interface ImpactContext { scan: ScanResult | null; ds: DesignSystem; tokens: TokenIntelligence | null; standards: Standards | null; classes: Map<string, Classification> }

export function analyzeImpact(target: ImpactTarget, change: ProposedChange | undefined, ctx: ImpactContext): ImpactReport | null {
  if (target.kind === 'system-token') return systemTokenImpact(target.path, change as TokenChange | undefined, ctx)
  if (!ctx.scan || !ctx.tokens) return null
  if (target.kind === 'product-token') return productTokenImpact(target.name, change as TokenChange | undefined, ctx as ImpactContext & { scan: ScanResult; tokens: TokenIntelligence })
  return componentImpact(target.id, change as ComponentChange | undefined, ctx as ImpactContext & { scan: ScanResult })
}

function systemTokenImpact(path: string, change: TokenChange | undefined, ctx: ImpactContext): ImpactReport | null {
  const { ds, scan, tokens } = ctx
  const theme = ds.themes.find((t) => t.id === ds.activeThemeId) ?? ds.themes[0]
  const index = buildTokenIndex(ds, theme)
  const entry = index.find((e) => e.path === path)
  if (!entry) return null
  const byId = new Map((scan?.components ?? []).map((c) => [c.id, c]))
  const row = tokens?.system.find((s) => s.path === path)
  const direct = (row?.users ?? []).map((id) => byId.get(id)).filter((c): c is ScannedComponent => !!c)
  // Dependents inside the system, followed transitively: semantic tokens on a shade, component tokens on a semantic one
  const dependents: TokenEntry[] = []
  const seen = new Set([path])
  const queue = [...entry.referencedBy]
  while (queue.length) {
    const p = queue.shift()!
    if (seen.has(p)) continue
    seen.add(p)
    const e = index.find((x) => x.path === p)
    if (!e) continue
    dependents.push(e)
    queue.push(...e.referencedBy)
  }
  const affectedPaths = new Set([path, ...dependents.map((d) => d.path)])
  const systemComponents = componentCatalog().filter((c) => c.tokens.some((t) => affectedPaths.has(t) || affectedPaths.has(t.replace(/^--/, '').replace(/-/g, '.')))).map((c) => c.name)

  const files: Array<{ file: string; reason: string; line?: number }> = []
  for (const c of direct) {
    for (const v of componentValues(c)) if (v.via === entry.cssVar || v.via === `--ds-${entry.cssVar.slice(2)}`) files.push({ file: v.file, reason: `${c.name}: ${v.prop}${v.state === 'base' ? '' : ` (${v.state})`}`, ...(v.line ? { line: v.line } : {}) })
    if (c.tokenRefs.some((t) => t.kind === 'css-var' && (t.value === entry.cssVar || t.value === `--ds-${entry.cssVar.slice(2)}`))) files.push({ file: c.file, reason: `${c.name} references ${entry.cssVar}`, line: c.line })
  }
  const breaking: BreakingChange[] = []
  const contrast: ContrastChange[] = []
  const refCount = row?.references ?? 0
  if (change?.kind === 'remove' || change?.kind === 'rename') {
    if (refCount) breaking.push({ level: 'breaking', message: `${refCount} product reference${refCount === 1 ? '' : 's'} to ${entry.cssVar} would point at nothing`, evidence: direct.map((c) => `${c.name} (${c.file})`) })
    if (dependents.length) breaking.push({ level: 'breaking', message: `${dependents.length} design token${dependents.length === 1 ? ' refers' : 's refer'} to ${path}`, evidence: dependents.map((d) => d.path) })
  }
  if (change?.kind === 'value') {
    if (refCount) breaking.push({ level: 'risk', message: `${direct.length} product component${direct.length === 1 ? '' : 's'} referencing ${entry.cssVar} change appearance`, evidence: direct.map((c) => c.name) })
    if (entry.type === 'color' && entry.source.kind !== 'component' && entry.source.kind !== 'custom') {
      for (const th of ds.themes) {
        const before = auditTheme(ds, th.id)
        const after = auditTheme(setTokenValue(ds, entry.source, change.to, th.id), th.id)
        for (const b of before) {
          const a = after.find((x) => x.id === b.id)!
          if (a.ratio.toFixed(2) === b.ratio.toFixed(2)) continue
          contrast.push({ theme: th.name, pair: b.label, before: formatRatio(b.ratio), after: formatRatio(a.ratio), min: b.min, passedBefore: b.passes, passesAfter: a.passes })
        }
      }
      const failing = contrast.filter((c) => c.passedBefore && !c.passesAfter)
      if (failing.length) breaking.push({ level: 'breaking', message: `${failing.length} contrast check${failing.length === 1 ? '' : 's'} would fail WCAG`, evidence: failing.map((c) => `${c.theme}: ${c.pair} ${c.before} → ${c.after} (needs ${c.min}:1)`) })
    }
    const copies = row?.copies ?? 0
    if (copies) breaking.push({ level: 'info', message: `${copies} hard-coded cop${copies === 1 ? 'y' : 'ies'} of the current value in product code would not follow the change`, evidence: (tokens?.hardcoded ?? []).filter((h) => h.suggestion?.name === path).flatMap((h) => h.files).slice(0, 12) })
  }
  return {
    target: { kind: 'system-token', path },
    title: path,
    subtitle: `${entry.cssVar} · ${entry.resolved}`,
    ...(change ? { change } : {}),
    components: direct.map((c) => asAffected(c, `references ${entry.cssVar}`)),
    indirect: scan ? renderersOf(scan, new Set(direct.map((c) => c.id))).map((c) => asAffected(c, `renders ${c.dependencies.filter((d) => direct.some((x) => x.id === d)).map(short).join(', ')}`)) : [],
    files: fileList(files),
    modules: scan ? moduleList(scan, direct) : [],
    variants: variantsOf(direct),
    icons: iconsOf(direct, byId, ctx.classes),
    dependentTokens: dependents.map((d) => ({ name: d.path, value: d.resolved, where: d.group })),
    systemComponents,
    breaking,
    contrast,
    usageSites: direct.reduce((n, c) => n + c.usageCount, 0),
  }
}

function productTokenImpact(name: string, change: TokenChange | undefined, ctx: ImpactContext & { scan: ScanResult; tokens: TokenIntelligence }): ImpactReport | null {
  const { scan, tokens, standards } = ctx
  const row = tokens.product.find((p) => p.name === name)
  if (!row) return null
  const byId = new Map(scan.components.map((c) => [c.id, c]))
  const users = row.users.map((u) => ({ u, c: byId.get(u.componentId) })).filter((x): x is { u: typeof x.u; c: ScannedComponent } => !!x.c)
  const files: Array<{ file: string; reason: string; line?: number }> = row.definitions.map((d) => ({ file: d.file, reason: `Defines ${name}${d.selector && !/^(:root|html|)$/.test(d.selector) ? ` under ${d.selector}` : ''}`, line: d.line }))
  for (const { c } of users) {
    for (const v of componentValues(c)) if (v.via === name) files.push({ file: v.file, reason: `${c.name}: ${v.prop}${v.state === 'base' ? '' : ` (${v.state})`}`, ...(v.line ? { line: v.line } : {}) })
    if (c.tokenRefs.some((t) => t.kind === 'css-var' && t.value === name)) files.push({ file: c.file, reason: `${c.name} references ${name}`, line: c.line })
  }
  const needle = name.startsWith('$') ? name : `var(${name}`
  const dependentTokens = (scan.tokens ?? []).filter((t) => t.name !== name && t.value.replace(/\s+/g, '').includes(needle.replace(/\s+/g, ''))).map((t) => ({ name: t.name, value: t.value, where: `${t.file}:${t.line}` }))
  const breaking: BreakingChange[] = []
  if (change?.kind === 'remove' || change?.kind === 'rename') {
    if (row.references) breaking.push({ level: 'breaking', message: `${row.references} reference${row.references === 1 ? '' : 's'} to ${name} would point at nothing`, evidence: users.map(({ c }) => `${c.name} (${c.file})`) })
    if (dependentTokens.length) breaking.push({ level: 'breaking', message: `${dependentTokens.length} other token${dependentTokens.length === 1 ? ' is' : 's are'} defined from ${name}`, evidence: dependentTokens.map((d) => `${d.name} at ${d.where}`) })
  }
  if (change?.kind === 'value') {
    if (users.length) breaking.push({ level: 'risk', message: `${users.length} component${users.length === 1 ? '' : 's'} change appearance`, evidence: users.map(({ c, u }) => `${c.name}${u.states.length ? ` (${u.states.join(', ')})` : ''}`) })
    const family = tokenFamily(name, change.to) ?? row.family
    if (family && standards) {
      const v = judge(standards, family, change.to)
      if (v.kind === 'violation') breaking.push({ level: 'risk', message: `The new value is not approved: ${v.detail}`, evidence: [] })
      if (v.kind === 'ok') breaking.push({ level: 'info', message: `The new value is approved (${v.match.display}${v.match.token ? `, ${v.match.token}` : ''})`, evidence: [] })
    }
    if (row.definitions.length > 1) breaking.push({ level: 'info', message: `${name} is defined ${row.definitions.length} times (themes or overrides); each definition needs the change`, evidence: row.definitions.map((d) => `${d.file}:${d.line}${d.selector ? ` ${d.selector}` : ''}`) })
  }
  const comps = users.map(({ c }) => c)
  return {
    target: { kind: 'product-token', name },
    title: name,
    subtitle: row.undefined ? 'Referenced, but not defined in the scanned files' : `${row.value}${row.resolved !== row.value ? ` → ${row.resolved}` : ''}`,
    ...(change ? { change } : {}),
    components: users.map(({ c, u }) => asAffected(c, `uses ${name}${u.props.length ? ` in ${u.props.join(', ')}` : ''}${u.states.length && !(u.states.length === 1 && u.states[0] === 'base') ? ` (${u.states.join(', ')})` : ''}`)),
    indirect: renderersOf(scan, new Set(comps.map((c) => c.id))).map((c) => asAffected(c, `renders ${c.dependencies.filter((d) => comps.some((x) => x.id === d)).map(short).join(', ')}`)),
    files: fileList(files),
    modules: moduleList(scan, comps),
    variants: variantsOf(comps),
    icons: iconsOf(comps, byId, ctx.classes),
    dependentTokens,
    systemComponents: [],
    breaking,
    contrast: [],
    usageSites: comps.reduce((n, c) => n + c.usageCount, 0),
  }
}

function componentImpact(id: string, change: ComponentChange | undefined, ctx: ImpactContext & { scan: ScanResult }): ImpactReport | null {
  const { scan, tokens } = ctx
  const byId = new Map(scan.components.map((c) => [c.id, c]))
  const c = byId.get(id)
  if (!c) return null
  const direct = renderersOf(scan, new Set([id]))
  const second = renderersOf(scan, new Set([id, ...direct.map((d) => d.id)]))
  const files: Array<{ file: string; reason: string; line?: number }> = [{ file: c.file, reason: 'Defines the component', line: c.line }]
  for (const u of c.usages) files.push({ file: u.file, reason: `Renders ${c.name}`, line: u.line })
  const breaking: BreakingChange[] = []
  const sites = c.usages.length
  const importerFiles = [...new Set(c.usages.map((u) => u.file))].filter((f) => f !== c.file)
  if (change?.kind === 'remove' && sites) breaking.push({ level: 'breaking', message: `${sites} usage site${sites === 1 ? '' : 's'} in ${importerFiles.length} file${importerFiles.length === 1 ? '' : 's'} render ${c.name}`, evidence: c.usages.slice(0, 20).map((u) => `${u.file}:${u.line}`) })
  if (change?.kind === 'rename') {
    if (importerFiles.length) breaking.push({ level: 'breaking', message: `${importerFiles.length} file${importerFiles.length === 1 ? ' imports' : 's import'} ${c.name} by name; keep a re-export under the old name or update them`, evidence: importerFiles.slice(0, 20) })
    if (c.exported && !c.usageCount) breaking.push({ level: 'risk', message: `${c.name} is exported and has no uses in the scan; code outside it may import it`, evidence: [c.file] })
  }
  if (change?.kind === 'remove-prop') {
    const passing = c.usages.filter((u) => u.props.includes(change.prop))
    if (passing.length) breaking.push({ level: 'breaking', message: `${passing.length} usage site${passing.length === 1 ? ' passes' : 's pass'} ${change.prop}`, evidence: passing.slice(0, 20).map((u) => `${u.file}:${u.line}`) })
    else breaking.push({ level: 'info', message: `No usage site in the scan passes ${change.prop}`, evidence: [] })
    const variant = c.variants.find((v) => v.prop === change.prop)
    if (variant) breaking.push({ level: 'risk', message: `${change.prop} selects a variant (${variant.values.join(', ')}); every variant's look changes with it`, evidence: [] })
  }
  if (change?.kind === 'restyle') {
    const used = tokens?.product.filter((p) => p.users.some((u) => u.componentId === id)).map((p) => p.name) ?? []
    breaking.push({ level: 'risk', message: `${sites} usage site${sites === 1 ? '' : 's'} and ${direct.length} component${direct.length === 1 ? '' : 's'} that render it change appearance`, evidence: direct.map((d) => d.name) })
    if (used.length) breaking.push({ level: 'info', message: `It styles itself with ${used.length} token${used.length === 1 ? '' : 's'}; changing those instead changes every component that uses them`, evidence: used })
  }
  if (c.deprecated) breaking.push({ level: 'info', message: `Marked @deprecated: ${c.deprecated}`, evidence: [] })
  // Props passed at the sites, so the cost of changing each one is visible
  const passed = new Map<string, number>()
  for (const u of c.usages) for (const p of u.props) passed.set(p, (passed.get(p) ?? 0) + 1)
  return {
    target: { kind: 'component', id },
    title: c.name,
    subtitle: `${c.file}:${c.line} · ${sites} usage site${sites === 1 ? '' : 's'}${passed.size ? ` · props passed: ${[...passed].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([p, n]) => `${p} ×${n}`).join(', ')}` : ''}`,
    ...(change ? { change } : {}),
    components: direct.map((d) => asAffected(d, `renders ${c.name}`)),
    indirect: second.map((d) => asAffected(d, `renders ${d.dependencies.filter((x) => direct.some((y) => y.id === x)).map(short).join(', ')}`)),
    files: fileList(files),
    modules: usageModules(scan, c),
    variants: variantsOf([c]),
    icons: iconsOf([c], byId, ctx.classes),
    dependentTokens: [],
    systemComponents: [],
    breaking,
    contrast: [],
    usageSites: sites,
  }
}

const changeText = (c: ProposedChange | undefined): string => {
  if (!c) return 'No change chosen: everything that depends on it'
  switch (c.kind) {
    case 'value': return `Change the value to ${c.to}`
    case 'rename': return `Rename to ${c.to}`
    case 'remove': return 'Remove it'
    case 'remove-prop': return `Remove the prop ${c.prop}`
    case 'restyle': return 'Change how it looks'
  }
}
export const describeChange = changeText

/** The report as Markdown, for a review or a ticket */
export function impactMarkdown(r: ImpactReport, generatedAt = new Date().toISOString()): string {
  const out: string[] = [`# Impact: ${r.title}`, '', `${r.subtitle}`, '', `Proposed: ${changeText(r.change)}. Generated ${generatedAt}.`, '']
  out.push('## Breaking changes and risks', '')
  if (!r.breaking.length) out.push('None found in the scan.', '')
  for (const b of r.breaking) { out.push(`- **${b.level}**: ${b.message}`); for (const e of b.evidence.slice(0, 20)) out.push(`  - ${e}`) }
  out.push('', `## Components (${r.components.length} direct, ${r.indirect.length} one step out)`, '')
  for (const c of r.components) out.push(`- ${c.name} — ${c.how} (${c.file}:${c.line}, ${c.usageCount} usages)`)
  for (const c of r.indirect) out.push(`- ${c.name} — ${c.how} (${c.file}:${c.line})`)
  out.push('', `## Files (${r.files.length})`, '')
  for (const f of r.files) out.push(`- ${f.file}${f.lines.length ? `:${f.lines.join(',')}` : ''} — ${f.reasons.join('; ')}`)
  if (r.modules.length) { out.push('', '## Modules', ''); for (const m of r.modules) out.push(`- ${m.name}: ${m.components}`) }
  if (r.variants.length) { out.push('', '## Variants', ''); for (const v of r.variants) out.push(`- ${v.name}.${v.prop}: ${v.values.join(', ')}`) }
  if (r.icons.length) { out.push('', '## Icons', ''); for (const i of r.icons) out.push(`- ${i.name} (${i.from})`) }
  if (r.dependentTokens.length) { out.push('', '## Dependent tokens', ''); for (const t of r.dependentTokens) out.push(`- ${t.name} = ${t.value} (${t.where})`) }
  if (r.systemComponents.length) out.push('', '## Design system components built on it', '', ...r.systemComponents.map((n) => `- ${n}`))
  if (r.contrast.length) { out.push('', '## Contrast', '', '| Theme | Pair | Before | After | Needs |', '| --- | --- | --- | --- | --- |'); for (const c of r.contrast) out.push(`| ${c.theme} | ${c.pair} | ${c.before} | ${c.after} | ${c.min}:1 |`) }
  out.push('', '_Static analysis of the scanned files. Code outside the scan, dynamic rendering and runtime themes are not seen._', '')
  return out.join('\n')
}
