/**
 * Unified component intelligence: lines up components found in the product
 * codebase with the design system's own components and the gallery styles,
 * explains how alike they are, and lists token differences. It recommends;
 * it never changes product code or the design system.
 */
import type { DesignSystem, Theme } from '../types/designSystem'
import type { ScanResult, ScannedComponent } from './types'
import { flattenTokens } from '../engine/resolve'
import { hexToOklch, isValidHex, normalizeHex } from '../engine/color'

export type ComponentRole =
  | 'button' | 'input' | 'select' | 'checkbox' | 'radio' | 'toggle' | 'card' | 'dialog' | 'tabs' | 'table' | 'badge' | 'avatar'
  | 'alert' | 'tooltip' | 'pagination' | 'dropdown' | 'navigation' | 'breadcrumb' | 'progress' | 'skeleton'

export const ROLE_LABEL: Record<ComponentRole, string> = {
  button: 'Button', input: 'Input', select: 'Select', checkbox: 'Checkbox', radio: 'Radio', toggle: 'Toggle', card: 'Card', dialog: 'Dialog',
  tabs: 'Tabs', table: 'Table', badge: 'Badge', avatar: 'Avatar', alert: 'Alert', tooltip: 'Tooltip', pagination: 'Pagination', dropdown: 'Dropdown',
  navigation: 'Navigation', breadcrumb: 'Breadcrumb', progress: 'Progress', skeleton: 'Skeleton',
}

/** Words in a component name that identify what it is. Order matters: the first role with a matching word wins. */
const ROLE_WORDS: Array<[ComponentRole, string[]]> = [
  ['breadcrumb', ['breadcrumb', 'breadcrumbs']],
  ['pagination', ['pagination', 'pager', 'paginator']],
  ['checkbox', ['checkbox', 'check']],
  ['radio', ['radio']],
  ['toggle', ['toggle', 'switch']],
  ['tooltip', ['tooltip', 'popover', 'hint']],
  ['dropdown', ['dropdown', 'menu', 'combobox', 'autocomplete']],
  ['select', ['select', 'picker', 'listbox']],
  ['dialog', ['dialog', 'modal', 'drawer', 'sheet', 'lightbox']],
  ['tabs', ['tabs', 'tab', 'tablist', 'segmented']],
  ['table', ['table', 'datagrid', 'grid', 'datatable']],
  ['badge', ['badge', 'tag', 'chip', 'pill', 'label', 'status']],
  ['avatar', ['avatar']],
  ['alert', ['alert', 'banner', 'toast', 'notification', 'snackbar', 'callout']],
  ['progress', ['progress', 'spinner', 'loader', 'loading']],
  ['skeleton', ['skeleton', 'placeholder', 'shimmer']],
  ['navigation', ['nav', 'navbar', 'navigation', 'sidebar', 'sidenav', 'topbar', 'header', 'appbar']],
  ['input', ['input', 'textfield', 'textbox', 'textarea', 'field', 'search']],
  ['card', ['card', 'tile', 'panel', 'widget']],
  ['button', ['button', 'btn', 'cta', 'fab']],
]

/** `PrimaryIconButton` → [primary, icon, button]; `data-grid` → [data, grid] */
export function nameWords(name: string): string[] {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).map((w) => w.toLowerCase()).filter(Boolean)
}

export function roleFromName(name: string): ComponentRole | null {
  const words = nameWords(name)
  // The last word names the thing (`CardButton` is a button, `ButtonCard` a card), so check from the end
  for (let i = words.length - 1; i >= 0; i--) {
    for (const [role, list] of ROLE_WORDS) if (list.includes(words[i])) return role
  }
  return null
}

const ELEMENT_ROLE: Array<[string, ComponentRole]> = [['table', 'table'], ['dialog', 'dialog'], ['select', 'select'], ['textarea', 'input'], ['input', 'input'], ['nav', 'navigation'], ['button', 'button']]

/** Role from the HTML a component renders: only when one element clearly dominates a small component */
export function roleFromElements(elements: Record<string, number>): ComponentRole | null {
  const total = Object.values(elements).reduce((n, c) => n + c, 0)
  if (!total || total > 6) return null
  for (const [tag, role] of ELEMENT_ROLE) if (elements[tag]) return role
  return null
}

export interface RoleEvidence { role: ComponentRole; from: 'name' | 'elements' | 'both' }

export function inferRole(c: Pick<ScannedComponent, 'name' | 'elements'>): RoleEvidence | null {
  const byName = roleFromName(c.name)
  const byElements = roleFromElements(c.elements)
  if (byName && byElements === byName) return { role: byName, from: 'both' }
  if (byName) return { role: byName, from: 'name' }
  if (byElements) return { role: byElements, from: 'elements' }
  return null
}

export type CandidateSource = 'design-system' | 'gallery' | 'custom'
/** A component the design system can offer in place of a product component */
export interface DsCandidate {
  id: string
  name: string
  source: CandidateSource
  category?: string
  variants: string[]
  /** Where to open it in the app */
  href: string
  role?: ComponentRole | null
}

export interface SimilarityIndicator {
  key: 'role' | 'name' | 'variants' | 'elements'
  label: string
  /** 0–1 */
  score: number
  detail: string
}

export interface TokenDifference {
  kind: 'hard-coded-colour' | 'unknown-variable' | 'matching-variable'
  value: string
  count: number
  /** Closest design token for a hard-coded colour */
  nearest?: { path: string; cssVar: string; hex: string; distance: number; verdict: 'same' | 'close' | 'different' }
}

export type RecommendationAction = 'adopt' | 'align-tokens' | 'review' | 'no-equivalent'

export interface Recommendation {
  /** Stable for a component, so a review decision survives re-scans */
  id: string
  componentId: string
  name: string
  file: string
  usageCount: number
  modules: string[]
  role: RoleEvidence | null
  equivalent: DsCandidate | null
  alternatives: DsCandidate[]
  /** 0–1, weighted from the indicators; 0 when there is no equivalent */
  similarity: number
  indicators: SimilarityIndicator[]
  tokenDifferences: TokenDifference[]
  action: RecommendationAction
  summary: string
}

export interface Consolidation {
  id: string
  role: ComponentRole
  /** Product component ids that play the same role */
  components: string[]
  totalUsages: number
  target: DsCandidate | null
  reason: string
}

export interface Intelligence {
  recommendations: Recommendation[]
  consolidations: Consolidation[]
  coverage: { components: number; withEquivalent: number; noEquivalent: number; hardCodedColours: number; unknownVariables: number }
}

const WEIGHTS = { role: 0.45, name: 0.2, variants: 0.2, elements: 0.15 }

const jaccard = (a: string[], b: string[]) => {
  if (!a.length || !b.length) return 0
  const A = new Set(a)
  const B = new Set(b)
  let both = 0
  for (const x of A) if (B.has(x)) both++
  return both / (A.size + B.size - both)
}

const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '')
/** Common spellings of the same variant across codebases and the design system */
const VARIANT_SYNONYMS: Record<string, string> = { sm: 'small', md: 'medium', lg: 'large', xs: 'extrasmall', xl: 'extralarge', danger: 'destructive', error: 'destructive', default: 'primary', solid: 'primary', outlined: 'outline', text: 'ghost', link: 'ghost', tertiary: 'ghost' }
/** A variant value in a comparable spelling: `sm` and `small` meet, as do `danger` and `destructive` */
export const variantKey = (v: string) => { const n = norm(v); return VARIANT_SYNONYMS[n] ?? n }

const ROLE_ELEMENTS: Partial<Record<ComponentRole, string[]>> = { button: ['button', 'a'], input: ['input', 'textarea', 'label'], select: ['select'], table: ['table'], dialog: ['dialog'], navigation: ['nav', 'a'], checkbox: ['input'], radio: ['input'], card: ['div', 'article', 'section'], badge: ['span'], avatar: ['img', 'span'], tabs: ['button'], pagination: ['nav', 'button', 'a'], breadcrumb: ['nav', 'ol', 'a'] }

function compare(c: ScannedComponent, role: RoleEvidence, candidate: DsCandidate): { similarity: number; indicators: SimilarityIndicator[] } {
  const roleScore = role.from === 'elements' ? 0.6 : 1
  const cWords = nameWords(c.name)
  const nameScore = jaccard(cWords, nameWords(candidate.name))
  const scanned = [...new Set(c.variants.flatMap((v) => v.values).map(variantKey))]
  const offered = [...new Set(candidate.variants.map(variantKey))]
  const shared = scanned.filter((v) => offered.includes(v))
  const variantScore = scanned.length && offered.length ? shared.length / scanned.length : 0
  const expected = ROLE_ELEMENTS[role.role] ?? []
  const rendered = Object.keys(c.elements)
  const elementScore = expected.length && rendered.length ? (rendered.some((t) => expected.includes(t)) ? 1 : 0) : 0
  const indicators: SimilarityIndicator[] = [
    { key: 'role', label: 'Same kind of component', score: roleScore, detail: role.from === 'both' ? `Name and rendered HTML both say ${ROLE_LABEL[role.role].toLowerCase()}` : role.from === 'name' ? `The name says ${ROLE_LABEL[role.role].toLowerCase()}` : `It renders a ${ROLE_LABEL[role.role].toLowerCase()} element, the name does not say so` },
    { key: 'name', label: 'Name', score: nameScore, detail: nameScore ? `${c.name} and ${candidate.name} share ${cWords.filter((w) => nameWords(candidate.name).includes(w)).join(', ')}` : `${c.name} and ${candidate.name} share no words` },
    { key: 'variants', label: 'Variants', score: variantScore, detail: !scanned.length ? 'No variants were found in the product component' : !offered.length ? `${candidate.name} lists no variants` : `${shared.length} of ${scanned.length} product variants exist in ${candidate.name}` },
    { key: 'elements', label: 'Rendered HTML', score: elementScore, detail: !rendered.length ? 'The component renders other components only' : elementScore ? `Renders ${rendered.filter((t) => expected.includes(t)).join(', ')}` : `Renders ${rendered.slice(0, 4).join(', ')}, not what a ${ROLE_LABEL[role.role].toLowerCase()} usually renders` },
  ]
  const similarity = indicators.reduce((n, i) => n + i.score * WEIGHTS[i.key], 0)
  return { similarity, indicators }
}

interface DsColour { path: string; cssVar: string; hex: string; lab: [number, number, number] }

const toLab = (hex: string): [number, number, number] => { const { l, c, h } = hexToOklch(hex); const r = (h * Math.PI) / 180; return [l, c * Math.cos(r), c * Math.sin(r)] }
const expandHex = (v: string) => { const m = v.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i); return m && isValidHex(v.trim()) ? normalizeHex(v.trim()) : null }

/** Distances in OKLab: below 0.02 two colours are indistinguishable in a UI, below 0.06 they are plainly the same intent */
export const SAME_COLOUR = 0.02
export const CLOSE_COLOUR = 0.06

function tokenDifferences(c: ScannedComponent, colours: DsColour[], vars: Set<string>): TokenDifference[] {
  const out: TokenDifference[] = []
  for (const ref of c.tokenRefs) {
    if (ref.kind === 'hex-literal') {
      const hex = expandHex(ref.value)
      if (!hex) { out.push({ kind: 'hard-coded-colour', value: ref.value, count: ref.count }); continue }
      const lab = toLab(hex)
      let best: DsColour | null = null
      let bestD = Infinity
      for (const d of colours) {
        const dist = Math.hypot(lab[0] - d.lab[0], lab[1] - d.lab[1], lab[2] - d.lab[2])
        if (dist < bestD) { bestD = dist; best = d }
      }
      out.push({ kind: 'hard-coded-colour', value: ref.value, count: ref.count, nearest: best ? { path: best.path, cssVar: best.cssVar, hex: best.hex, distance: bestD, verdict: bestD <= SAME_COLOUR ? 'same' : bestD <= CLOSE_COLOUR ? 'close' : 'different' } : undefined })
    } else if (ref.kind === 'css-var') {
      const name = ref.value.startsWith('--') ? ref.value : `--${ref.value}`
      out.push({ kind: vars.has(name) ? 'matching-variable' : 'unknown-variable', value: name, count: ref.count })
    }
  }
  return out.sort((a, b) => b.count - a.count)
}

/** Similarity at or above which a match is called strong, given supporting evidence beyond the role */
export const ADOPT_THRESHOLD = 0.6
/** When candidates tie, the plain member of a family wins: "Primary button" before "Destructive button", "Text input" before "Date input" */
const GENERIC_WORDS = new Set(['primary', 'default', 'basic', 'text', 'standard'])
const genericRank = (name: string) => (nameWords(name).some((w) => GENERIC_WORDS.has(w)) ? 0 : 1)

const SOURCE_ORDER: Record<CandidateSource, number> = { 'design-system': 0, custom: 1, gallery: 2 }

export function buildIntelligence(scan: ScanResult, candidates: DsCandidate[], ds: DesignSystem, theme: Theme): Intelligence {
  const flat = flattenTokens(ds, theme)
  const vars = new Set(flat.map((t) => t.cssVar))
  const colours: DsColour[] = []
  for (const t of flat) {
    if (t.type !== 'color') continue
    const hex = expandHex(t.resolved)
    if (hex) colours.push({ path: t.path, cssVar: t.cssVar, hex, lab: toLab(hex) })
  }
  const withRole = candidates.map((c) => ({ ...c, role: c.role ?? roleFromName(c.name) ?? (c.category ? roleFromName(c.category.replace(/s$/i, '')) : null) }))

  const recommendations: Recommendation[] = []
  const byRole = new Map<ComponentRole, ScannedComponent[]>()
  for (const c of scan.components) {
    const role = inferRole(c)
    const diffs = tokenDifferences(c, colours, vars)
    const hardCoded = diffs.filter((d) => d.kind === 'hard-coded-colour').length
    let equivalent: DsCandidate | null = null
    let alternatives: DsCandidate[] = []
    let similarity = 0
    let indicators: SimilarityIndicator[] = []
    if (role) {
      byRole.set(role.role, [...(byRole.get(role.role) ?? []), c])
      const scored = withRole.filter((k) => k.role === role.role).map((k) => ({ k, ...compare(c, role, k) }))
        .sort((a, b) => b.similarity - a.similarity || SOURCE_ORDER[a.k.source] - SOURCE_ORDER[b.k.source] || genericRank(a.k.name) - genericRank(b.k.name) || nameWords(a.k.name).length - nameWords(b.k.name).length || a.k.name.localeCompare(b.k.name))
      if (scored.length) {
        equivalent = scored[0].k
        similarity = scored[0].similarity
        indicators = scored[0].indicators
        alternatives = scored.slice(1, 4).map((s) => s.k)
      }
    }
    // A strong match needs more than the role alone: the names must share a word, or the variants must line up
    const nameOrVariants = indicators.some((i) => (i.key === 'name' || i.key === 'variants') && i.score > 0)
    const action: RecommendationAction = equivalent ? (similarity >= ADOPT_THRESHOLD && nameOrVariants ? 'adopt' : 'review') : hardCoded ? 'align-tokens' : 'no-equivalent'
    const summary = equivalent
      ? action === 'adopt'
        ? `${c.name} does the job of ${equivalent.name}. Consider moving its ${c.usageCount} ${c.usageCount === 1 ? 'use' : 'uses'} to the design system component.`
        : `${c.name} may overlap with ${equivalent.name}, but the evidence is thin. Compare them before deciding.`
      : hardCoded
        ? `No design system equivalent was found. ${hardCoded} hard-coded ${hardCoded === 1 ? 'colour' : 'colours'} could use design tokens.`
        : role
          ? `The design system has no ${ROLE_LABEL[role.role].toLowerCase()} to offer yet.`
          : 'Could not tell what kind of component this is from its name or markup.'
    recommendations.push({ id: `rec:${c.id}`, componentId: c.id, name: c.name, file: c.file, usageCount: c.usageCount, modules: c.modules, role, equivalent, alternatives, similarity, indicators, tokenDifferences: diffs, action, summary })
  }
  recommendations.sort((a, b) => Number(!!b.equivalent) - Number(!!a.equivalent) || b.usageCount - a.usageCount || b.similarity - a.similarity || a.name.localeCompare(b.name))

  const consolidations: Consolidation[] = []
  for (const [role, list] of byRole) {
    if (list.length < 2) continue
    const target = withRole.filter((k) => k.role === role).sort((a, b) => SOURCE_ORDER[a.source] - SOURCE_ORDER[b.source])[0] ?? null
    const totalUsages = list.reduce((n, c) => n + c.usageCount, 0)
    consolidations.push({
      id: `con:${role}`,
      role,
      components: [...list].sort((a, b) => b.usageCount - a.usageCount).map((c) => c.id),
      totalUsages,
      target,
      reason: `${list.length} product components act as a ${ROLE_LABEL[role].toLowerCase()}${target ? `. ${target.name} could replace them where their behaviour matches.` : ', and the design system has none yet. The most used one is a candidate to promote.'}`,
    })
  }
  consolidations.sort((a, b) => b.components.length - a.components.length || b.totalUsages - a.totalUsages)

  return {
    recommendations,
    consolidations,
    coverage: {
      components: scan.components.length,
      withEquivalent: recommendations.filter((r) => r.equivalent).length,
      noEquivalent: recommendations.filter((r) => !r.equivalent).length,
      hardCodedColours: recommendations.reduce((n, r) => n + r.tokenDifferences.filter((d) => d.kind === 'hard-coded-colour').length, 0),
      unknownVariables: recommendations.reduce((n, r) => n + r.tokenDifferences.filter((d) => d.kind === 'unknown-variable').length, 0),
    },
  }
}

export type ReviewDecision = 'accepted' | 'dismissed'

/** Accepted recommendations as a plan someone can act on; nothing is applied by the app */
export function planMarkdown(scan: ScanResult, intel: Intelligence, decisions: Record<string, ReviewDecision>): string {
  const accepted = intel.recommendations.filter((r) => decisions[r.id] === 'accepted')
  const lines = [`# Component consolidation plan: ${scan.source.label}`, '', `Scan of ${new Date(scan.createdAt).toISOString().slice(0, 10)}. ${accepted.length} accepted ${accepted.length === 1 ? 'recommendation' : 'recommendations'} of ${intel.recommendations.filter((r) => r.equivalent).length} with a design system equivalent.`, '', 'These are reviewed suggestions. No product code was changed.', '']
  if (!accepted.length) lines.push('No recommendations have been accepted yet.')
  for (const r of accepted) {
    lines.push(`## ${r.name} → ${r.equivalent?.name ?? 'design tokens'}`, '', `- Source: \`${r.file}\``, `- Uses: ${r.usageCount}${r.modules.length ? ` (${r.modules.join(', ')})` : ''}`, `- Similarity: ${Math.round(r.similarity * 100)}%`)
    for (const i of r.indicators) lines.push(`  - ${i.label}: ${i.detail}`)
    const colours = r.tokenDifferences.filter((d) => d.kind === 'hard-coded-colour' && d.nearest && d.nearest.verdict !== 'different')
    if (colours.length) { lines.push('- Replace hard-coded colours:'); for (const d of colours) lines.push(`  - \`${d.value}\` → \`${d.nearest!.cssVar}\` (${d.nearest!.path})`) }
    lines.push('')
  }
  return lines.join('\n')
}
