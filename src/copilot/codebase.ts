/**
 * Codebase assistant: answers a fixed set of question shapes from the saved scan, its classification and
 * the governance analysis. Every item names the component and the source file it came from, so an answer
 * can always be checked against the code.
 */
import { inferRole, type Intelligence, type ReviewDecision } from '../codebase/intelligence'
import type { Classification } from '../codebase/classify'
import type { ModuleInfo, ScanResult, ScannedComponent } from '../codebase/types'
import type { Governance } from '../governance/analyze'
import { findPhrase, hasPhrase } from './text'

export interface SourceRef { file: string; line?: number }
export interface AnswerItem {
  label: string
  detail?: string
  sources: SourceRef[]
  /** In-app link to the evidence */
  href?: string
  /** Colour to show next to the item */
  swatch?: string
}
export interface CodebaseAnswer {
  question: 'most-used' | 'in-module' | 'duplicates' | 'hardcoded-colours' | 'unmapped' | 'where-used' | 'unused' | 'deprecated' | 'summary' | 'accessibility' | 'drift' | 'list-role'
  title: string
  summary: string
  items: AnswerItem[]
  /** How the answer was worked out, in a sentence */
  method: string
  /** Caveats that apply to this answer */
  caveats: string[]
}

export interface CodebaseInput {
  scan: ScanResult
  governance: Governance | null
  intelligence: Intelligence | null
  decisions: Record<string, ReviewDecision>
}

export const inventoryHref = (id: string) => `#/cb-inventory?c=${encodeURIComponent(id)}`
const moduleHref = (id: string) => `#/cb-modules?m=${encodeURIComponent(id)}`
const plural = (n: number, w: string, p = `${w}s`) => `${n} ${n === 1 ? w : p}`

/** Words for component roles, mapped to the classifier's kinds and the intelligence roles */
const ROLE_WORDS: Array<[string, string[]]> = [
  ['dropdown', ['dropdown', 'dropdowns', 'drop-down', 'combobox', 'menu', 'menus', 'popover']],
  ['select', ['select', 'selects', 'picker', 'pickers']],
  ['button', ['button', 'buttons', 'cta']],
  ['input', ['input', 'inputs', 'text field', 'text fields', 'field', 'fields', 'textbox']],
  ['checkbox', ['checkbox', 'checkboxes']],
  ['toggle', ['toggle', 'toggles', 'switch', 'switches']],
  ['card', ['card', 'cards', 'tile', 'tiles']],
  ['dialog', ['dialog', 'dialogs', 'modal', 'modals', 'popup', 'popups', 'drawer', 'drawers']],
  ['table', ['table', 'tables', 'grid', 'grids', 'data grid']],
  ['tabs', ['tab', 'tabs']],
  ['badge', ['badge', 'badges', 'chip', 'chips', 'tag', 'tags']],
  ['avatar', ['avatar', 'avatars']],
  ['alert', ['alert', 'alerts', 'banner', 'banners', 'toast', 'toasts', 'notification', 'notifications']],
  ['tooltip', ['tooltip', 'tooltips']],
  ['pagination', ['pagination', 'pager']],
  ['navigation', ['navigation', 'nav', 'navbar', 'sidebar', 'sidebars', 'menu bar']],
  ['icon', ['icon', 'icons']],
]

const SYNONYMS: Record<string, string[]> = {
  dropdown: ['dropdown', 'menu', 'popover', 'combobox', 'select'], select: ['select', 'picker', 'dropdown', 'combobox'], input: ['input', 'field', 'textfield', 'textbox'],
  dialog: ['dialog', 'modal', 'drawer', 'popup', 'sheet'], alert: ['alert', 'banner', 'toast', 'notification', 'snackbar'], navigation: ['navigation', 'nav', 'sidebar', 'menu'],
  table: ['table', 'grid', 'datagrid'], badge: ['badge', 'chip', 'tag', 'pill'], toggle: ['toggle', 'switch'],
}

export function roleInQuestion(q: string): { role: string; phrase: string } | null {
  for (const [role, words] of ROLE_WORDS) { const hit = findPhrase(q, words); if (hit) return { role, phrase: hit } }
  return null
}

/** Components that play `role`: by the classifier's kind, the intelligence role, or the name */
export function componentsWithRole(scan: ScanResult, classes: Map<string, Classification> | undefined, role: string): Array<{ c: ScannedComponent; how: string }> {
  const words = SYNONYMS[role] ?? [role]
  const out: Array<{ c: ScannedComponent; how: string }> = []
  for (const c of scan.components) {
    const kind = classes?.get(c.id)?.kind?.toLowerCase()
    const inferred = inferRole(c)?.role
    const name = c.name.toLowerCase()
    if (kind && words.some((w) => kind.includes(w))) out.push({ c, how: `classified as ${classes!.get(c.id)!.kind}` })
    else if (inferred && words.includes(inferred)) out.push({ c, how: `role ${inferred} from its ${inferRole(c)!.from === 'elements' ? 'markup' : 'name'}` })
    else if (words.some((w) => name.includes(w))) out.push({ c, how: 'name' })
  }
  return out
}

const at = (c: ScannedComponent): SourceRef => ({ file: c.file, line: c.line })
const itemFor = (c: ScannedComponent, detail: string): AnswerItem => ({ label: c.name, detail, sources: [at(c)], href: inventoryHref(c.id) })

/** Modules whose name or path contains a word of the question that is not a role or stop word */
function modulesInQuestion(q: string, scan: ScanResult, ignore: string[]): ModuleInfo[] {
  const words = q.toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length > 2 && !ignore.includes(w) && !['which', 'what', 'used', 'the', 'and', 'are', 'does', 'module', 'page', 'screen', 'section', 'area', 'app', 'with', 'where', 'most', 'frequently', 'often', 'component', 'components'].includes(w))
  const hits = scan.modules.filter((m) => words.some((w) => m.name.toLowerCase().includes(w) || m.path.toLowerCase().split('/').some((seg) => seg.includes(w))))
  return hits.sort((a, b) => a.path.length - b.path.length).slice(0, 4)
}

/** Answer a codebase question, or `null` when it is not one of the shapes the rules know */
export function answerCodebaseQuestion(q: string, input: CodebaseInput): CodebaseAnswer | null {
  const { scan, governance: g } = input
  const classes = g?.classes
  const role = roleInQuestion(q)
  const scanCaveat = `From the scan of ${scan.source.label} made ${new Date(scan.createdAt).toLocaleString()}. Usage counts are static: component tags found in the source, not runtime renders.`

  if (hasPhrase(q, ['duplicate', 'duplicates', 'duplicated', 'copies', 'similar components', 'look alike'])) {
    const byId = new Map(scan.components.map((c) => [c.id, c]))
    const fromGov = g?.duplicates ?? []
    const items: AnswerItem[] = fromGov.length
      ? fromGov.slice(0, 12).map((d) => {
        const cs = d.components.map((id) => byId.get(id)).filter((c): c is ScannedComponent => !!c)
        return { label: cs.map((c) => c.name).join(' · '), detail: `${Math.round(d.overall * 100)}% similar${d.pairs[0] ? ` (${d.pairs[0].evidence.filter((e) => e.score !== null && e.score >= 0.7).map((e) => e.key).join(', ') || 'mixed evidence'})` : ''}`, sources: cs.map(at), href: '#/gv-duplicates' }
      })
      : scan.duplicates.slice(0, 12).map((d) => {
        const cs = d.components.map((id) => byId.get(id)).filter((c): c is ScannedComponent => !!c)
        return { label: cs.map((c) => c.name).join(' · '), detail: d.explanation, sources: cs.map(at), href: '#/cb-reports?tab=duplicates' }
      })
    const total = fromGov.length || scan.duplicates.length
    return { question: 'duplicates', title: 'Duplicate components', summary: total ? `${plural(total, 'group')} of components look like duplicates.${total > items.length ? ` Showing the first ${items.length}.` : ''}` : 'The scan found no duplicate candidates.', items, method: fromGov.length ? 'Governance duplicate candidates: name, props, structure, styling and behaviour compared pair by pair.' : 'The scan\'s duplicate groups: same name, same structure or 80% overlap.', caveats: ['Candidates, not verdicts: check them before consolidating.', scanCaveat] }
  }

  if (hasPhrase(q, ['hardcoded', 'hard-coded', 'hard coded', 'literal colours', 'literal colors', 'raw hex', 'hex values', 'not using tokens', 'without tokens'])) {
    const colours = (g?.tokens?.hardcoded ?? []).filter((h) => h.family === 'color')
    const perModule = new Map<string, { values: Set<string>; count: number; files: Set<string>; components: Set<string> }>()
    if (colours.length) {
      // Attribute each literal to the module that defines the component holding it, so a module's sources are its own files
      const byId = new Map(scan.components.map((c) => [c.id, c]))
      for (const h of colours) for (const id of h.components) {
        const c = byId.get(id)
        const m = c?.module ?? '(no module)'
        const e = perModule.get(m) ?? { values: new Set(), count: 0, files: new Set(), components: new Set() }
        e.values.add(h.example); e.count += 1; if (c) e.files.add(c.file); e.components.add(id)
        perModule.set(m, e)
      }
    } else {
      for (const c of scan.components) for (const t of c.tokenRefs.filter((x) => x.kind === 'hex-literal')) {
        const e = perModule.get(c.module) ?? { values: new Set(), count: 0, files: new Set(), components: new Set() }
        e.values.add(t.value); e.count += t.count; e.files.add(c.file); e.components.add(c.id)
        perModule.set(c.module, e)
      }
    }
    const name = new Map(scan.modules.map((m) => [m.id, m.name]))
    const rows = [...perModule].sort((a, b) => b[1].count - a[1].count)
    const items = rows.slice(0, 15).map(([m, e]) => ({ label: name.get(m) ?? m, detail: `${plural(e.values.size, 'distinct hard-coded colour')} (${[...e.values].slice(0, 4).join(', ')}${e.values.size > 4 ? '…' : ''}) in ${plural(e.components.size, 'component')} defined here`, sources: [...e.files].slice(0, 4).map((file) => ({ file })), href: m.startsWith('(') ? '#/gv-tokens?tab=hardcoded' : moduleHref(m) }))
    return { question: 'hardcoded-colours', title: 'Modules with hard-coded colours', summary: rows.length ? `${plural(rows.length, 'module')} use hard-coded colours; ${name.get(rows[0][0]) ?? rows[0][0]} has the most.` : 'No hard-coded colours were found in component styles.', items, method: colours.length ? 'Governance token intelligence: colour literals in component styles that are not read through a token, grouped by the module that defines each component holding one.' : 'Hex literals the scan found in component source (an older scan without style origins).', caveats: [scanCaveat, ...(colours.length ? [] : ['Rescan for full results: this scan predates the style facts governance reads.'])] }
  }

  if (hasPhrase(q, ['not mapped', 'unmapped', 'no equivalent', 'not in the design system', 'not using the design system', 'without an equivalent', 'not matched', 'unmatched'])) {
    const intel = input.intelligence
    if (!intel) return { question: 'unmapped', title: 'Components not mapped to the design system', summary: 'Component Intelligence has not run for this scan.', items: [], method: '', caveats: [] }
    const open = intel.recommendations.filter((r) => input.decisions[r.id] !== 'accepted')
    const none = open.filter((r) => r.action === 'no-equivalent')
    const suggested = open.filter((r) => r.action !== 'no-equivalent')
    const ordered = [...none, ...suggested].sort((a, b) => b.usageCount - a.usageCount)
    const items = ordered.slice(0, 15).map((r) => ({ label: r.name, detail: r.action === 'no-equivalent' ? `No design system equivalent · ${plural(r.usageCount, 'use')}` : `Suggested ${r.equivalent?.name ?? '—'} (${Math.round(r.similarity * 100)}%), not accepted · ${plural(r.usageCount, 'use')}`, sources: [{ file: r.file }], href: '#/cb-intelligence' }))
    const accepted = intel.recommendations.length - open.length
    return { question: 'unmapped', title: 'Components not mapped to the design system', summary: `${plural(open.length, 'component')} of ${intel.recommendations.length} are not mapped: ${none.length} have no equivalent and ${suggested.length} have a suggestion nobody has accepted. ${accepted} ${accepted === 1 ? 'is' : 'are'} mapped.`, items, method: 'Component Intelligence matches each product component to the design system by role, name, variants and markup; "mapped" means a person accepted the match on the Component Intelligence page.', caveats: [scanCaveat] }
  }

  if (hasPhrase(q, ['unused', 'not used', 'never used', 'dead components', 'orphan', 'orphaned'])) {
    const byId = new Map(scan.components.map((c) => [c.id, c]))
    const rows = scan.unused.map((u) => ({ u, c: byId.get(u.id) })).filter((x): x is { u: typeof x.u; c: ScannedComponent } => !!x.c)
    const order = { high: 0, medium: 1, low: 2 }
    rows.sort((a, b) => order[a.u.confidence] - order[b.u.confidence])
    return { question: 'unused', title: 'Unused components', summary: `${plural(rows.length, 'component')} look unused (${rows.filter((r) => r.u.confidence === 'high').length} with high confidence).`, items: rows.slice(0, 15).map(({ u, c }) => itemFor(c, `${u.confidence} confidence · ${u.reason}`)), method: 'The scan\'s unused list: components nothing in the scanned code renders or imports.', caveats: ['Candidates, not verdicts: a component exported from a package may be used outside the scanned code.', scanCaveat] }
  }

  if (hasPhrase(q, ['deprecated', 'deprecation', 'legacy components'])) {
    const ids = g?.health?.deprecated ?? scan.components.filter((c) => c.deprecated).map((c) => c.id)
    const byId = new Map(scan.components.map((c) => [c.id, c]))
    const rows = ids.map((id) => byId.get(id)).filter((c): c is ScannedComponent => !!c).sort((a, b) => b.usageCount - a.usageCount)
    return { question: 'deprecated', title: 'Deprecated components', summary: rows.length ? `${plural(rows.length, 'component')} ${rows.length === 1 ? 'is' : 'are'} deprecated; ${rows.filter((c) => c.usageCount > 0).length} still in use.` : 'No component is marked deprecated in code or in Governance.', items: rows.slice(0, 15).map((c) => itemFor(c, `${c.deprecated ? `@deprecated ${c.deprecated}` : 'Marked in Governance'} · ${plural(c.usageCount, 'use')}`)), method: '@deprecated JSDoc tags in source, plus components marked deprecated on the Governance health page.', caveats: [scanCaveat] }
  }

  if (hasPhrase(q, ['accessibility', 'a11y', 'wcag', 'aria', 'alt text'])) {
    const byRule = new Map<string, typeof scan.a11y>()
    for (const f of scan.a11y) byRule.set(f.rule, [...(byRule.get(f.rule) ?? []), f])
    const rows = [...byRule].sort((a, b) => b[1].length - a[1].length)
    return { question: 'accessibility', title: 'Accessibility findings in the code', summary: `${plural(scan.a11y.length, 'finding')} across ${plural(rows.length, 'rule')}: ${scan.a11y.filter((f) => f.severity === 'fail').length} failures, ${scan.a11y.filter((f) => f.severity === 'warn').length} warnings, ${scan.a11y.filter((f) => f.severity === 'manual').length} to check by hand.`, items: rows.slice(0, 12).map(([rule, fs]) => ({ label: rule, detail: `${plural(fs.length, 'finding')} · ${fs[0].message}`, sources: fs.slice(0, 3).map((f) => ({ file: f.file, line: f.line })), href: '#/accessibility' })), method: 'Static checks on the markup in the scan (labels, alt text, roles, headings).', caveats: ['Static checks are not WCAG conformance; keyboard and screen reader behaviour need manual testing.', scanCaveat] }
  }

  if (hasPhrase(q, ['drift', 'inconsistent', 'inconsistency', 'off-system', 'violations', 'off system'])) {
    const d = g?.drift
    if (!d) return null
    const confirmed = d.findings.filter((f) => f.certainty === 'confirmed')
    return { question: 'drift', title: 'Design drift', summary: `${plural(confirmed.length, 'confirmed finding')} and ${plural(d.findings.length - confirmed.length, 'possible one')}. ${d.summary.consistency === null ? '' : `Consistency ${Math.round(d.summary.consistency * 100)}%.`}`, items: confirmed.slice(0, 12).map((f) => ({ label: `${f.name}: ${f.original}`, detail: `${f.category}${f.approved ? ` → ${f.approved}` : ''} · ${f.detail}`, sources: f.locations.slice(0, 3).map((l) => ({ file: l.file, line: l.line })), href: `#/gv-drift?c=confirmed` })), method: 'Governance drift detection against the active design system and the governance rules.', caveats: [scanCaveat] }
  }

  // Where is a component used: a component name in the question
  const named = scan.components.filter((c) => c.name.length > 2 && new RegExp(`\\b${c.name}\\b`).test(q)).sort((a, b) => b.name.length - a.name.length || b.usageCount - a.usageCount)
  if (named.length && hasPhrase(q, ['where', 'used', 'usages', 'uses', 'who uses', 'which files', 'which pages'])) {
    const c = named[0]
    const byFile = new Map<string, number[]>()
    for (const u of c.usages) byFile.set(u.file, [...(byFile.get(u.file) ?? []), u.line])
    const others = named.filter((x) => x.name === c.name && x.id !== c.id)
    return { question: 'where-used', title: `Where ${c.name} is used`, summary: `${c.name} (${c.file}) is rendered ${plural(c.usageCount, 'time')} in ${plural(byFile.size, 'file')} across ${plural(c.modules.length, 'module')}.${others.length ? ` ${plural(others.length, 'other component')} share the name: ${others.map((o) => o.file).join(', ')}.` : ''}`, items: [...byFile].sort((a, b) => b[1].length - a[1].length).slice(0, 15).map(([file, lines]) => ({ label: file, detail: plural(lines.length, 'usage'), sources: lines.slice(0, 5).map((line) => ({ file, line })) })), method: 'Usage sites the scan linked to this component through its imports.', caveats: [scanCaveat] }
  }

  if (role) {
    const all = componentsWithRole(scan, classes, role.role)
    const label = role.role
    const modules = modulesInQuestion(q, scan, [role.phrase.toLowerCase(), label])
    if (modules.length) {
      const ids = new Set(modules.map((m) => m.id))
      const rows = all.map(({ c, how }) => ({ c, how, uses: c.usages.filter((u) => ids.has(u.module)) })).filter((r) => r.uses.length || ids.has(r.c.module)).sort((a, b) => b.uses.length - a.uses.length)
      return {
        question: 'in-module', title: `${label.charAt(0).toUpperCase() + label.slice(1)} components in ${modules.map((m) => m.name).join(', ')}`,
        summary: rows.length ? `${plural(rows.length, `${label} component`)} ${rows.length === 1 ? 'is' : 'are'} used in ${modules.map((m) => m.name).join(', ')}; ${rows[0].c.name} the most (${plural(rows[0].uses.length, 'usage')}).` : `No ${label} component is used in ${modules.map((m) => m.name).join(', ')}.`,
        items: rows.slice(0, 12).map((r) => ({ label: r.c.name, detail: `${plural(r.uses.length, 'usage')} here · ${r.how} · defined in ${r.c.file}`, sources: [at(r.c), ...r.uses.slice(0, 3).map((u) => ({ file: u.file, line: u.line }))], href: inventoryHref(r.c.id) })),
        method: `Components recognised as ${label} by the classifier, their markup or their name, filtered to usage sites in the matching module${modules.length === 1 ? '' : 's'} (${modules.map((m) => m.path).join(', ')}).`,
        caveats: [scanCaveat, 'The module was matched by name; check it is the one you meant.'],
      }
    }
    // "in the dashboard" with no module of that name: match usage sites by file path instead, and say so
    const place = /\b(?:in|on|inside|within)\s+(?:the\s+)?([a-z][a-z0-9-]{2,})\b/i.exec(q)?.[1]?.toLowerCase()
    const placeNote = place && !['codebase', 'product', 'app', 'repo', 'repository', 'project', 'scan', 'system', 'design'].includes(place) ? place : null
    if (placeNote) {
      const rows = all.map(({ c, how }) => ({ c, how, uses: c.usages.filter((u) => u.file.toLowerCase().includes(placeNote)) })).filter((r) => r.uses.length || r.c.file.toLowerCase().includes(placeNote)).sort((a, b) => b.uses.length - a.uses.length)
      if (rows.length) {
        return {
          question: 'in-module', title: `${label.charAt(0).toUpperCase() + label.slice(1)} components in files matching “${placeNote}”`,
          summary: `No module is called “${placeNote}”, so I matched file paths instead: ${plural(rows.length, `${label} component`)} ${rows.length === 1 ? 'is' : 'are'} used in or defined under paths containing “${placeNote}”; ${rows[0].c.name} the most (${plural(rows[0].uses.length, 'usage')}).`,
          items: rows.slice(0, 12).map((r) => ({ label: r.c.name, detail: `${r.uses.length ? `${plural(r.uses.length, 'usage')} in matching files` : 'defined under a matching path, not used there'} · ${r.how} · defined in ${r.c.file}`, sources: [at(r.c), ...r.uses.slice(0, 3).map((u) => ({ file: u.file, line: u.line }))], href: inventoryHref(r.c.id) })),
          method: `No module name matched “${placeNote}”; usage sites and definitions were filtered to file paths containing it.`,
          caveats: [scanCaveat, `Path matching is a fallback: check the files are the “${placeNote}” you meant.`],
        }
      }
    }
    const rows = [...all].sort((a, b) => b.c.usageCount - a.c.usageCount)
    const top = rows[0]
    const asksMost = hasPhrase(q, ['most', 'frequently', 'often', 'popular', 'common', 'top'])
    return {
      question: asksMost ? 'most-used' : 'list-role',
      title: asksMost ? `Most used ${label}` : `${label.charAt(0).toUpperCase() + label.slice(1)} components`,
      summary: top ? `${asksMost ? `${top.c.name} is the most used ${label}` : `${plural(rows.length, `${label} component`)}; the most used is ${top.c.name}`}: ${plural(top.c.usageCount, 'usage')} in ${plural(top.c.modules.length, 'module')}, defined in ${top.c.file}.${rows.length > 1 ? ` Next: ${rows.slice(1, 3).map((r) => `${r.c.name} (${r.c.usageCount})`).join(', ')}.` : ''}` : `No component in the scan looks like a ${label}.`,
      items: rows.slice(0, 12).map((r) => itemFor(r.c, `${plural(r.c.usageCount, 'usage')} · ${r.how} · ${r.c.modules.length ? r.c.modules.slice(0, 3).join(', ') : r.c.module}`)),
      method: `Components recognised as ${label} by the classifier's kind, their markup or their name, ranked by static usage count.`,
      caveats: [...(placeNote ? [`Nothing in the scan matched “${placeNote}” as a module or a file path, so this covers the whole codebase.`] : []), scanCaveat],
    }
  }

  if (hasPhrase(q, ['how many components', 'summary', 'overview', 'what is in the codebase', 'scan stats', 'codebase'])) {
    const top = [...scan.components].sort((a, b) => b.usageCount - a.usageCount).slice(0, 8)
    return { question: 'summary', title: 'Codebase summary', summary: `${plural(scan.components.length, 'component')} in ${plural(scan.stats.files, 'file')} and ${plural(scan.modules.length, 'module')}; ${plural(scan.duplicates.length, 'duplicate group')}, ${plural(scan.unused.length, 'unused candidate')}.`, items: top.map((c) => itemFor(c, `${plural(c.usageCount, 'usage')} · most used`)), method: 'Counts from the scan.', caveats: [scanCaveat] }
  }
  return null
}
