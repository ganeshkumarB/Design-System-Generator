/**
 * Turns the components of a codebase scan into the components of an imported design system.
 *
 * Works only on the scan's data (names, props, markup, resolved styles); it never parses again and
 * never runs product code. Each component is matched to a library component by its classified kind,
 * its visual properties become component tokens mapped onto the system's tokens where the values
 * agree, and anything a person should look at (inline styles, missing interaction states, a near
 * twin, values off the scales, no library match) is listed as a reason for review.
 */
import type { ComponentSlot, ComponentSlotKey, ComponentToken, DesignSystem, ImportedComponent, ImportedState, ImportedStateId, TokenSource } from '../types/designSystem'
import { styleKey, type ScanResult, type ScannedComponent, type StyleState } from '../codebase/types'
import { classifyScan, type Classification } from '../codebase/classify'
import { inferRole, nameWords, type ComponentRole } from '../codebase/intelligence'
import { componentValues } from '../governance/collect'
import { CLOSE_COLOUR, colourInShorthand, labDistance, normaliseShadow, parseColour, parseLength, splitOutside, TAILWIND_TEXT, toLab } from '../governance/values'
import { TAILWIND_HEX } from '../codebase/tailwindPalette'
import { getTheme, resolveTokenValue } from './resolve'
import { contrastRatio } from './color'

// ── Catalog matching ─────────────────────────────────────────────────────────

/** Classifier kind → library component id */
const KIND_TO_CATALOG: Record<string, string> = {
  Button: 'primary-button', 'Floating action button': 'primary-button', 'Icon button': 'icon-button',
  Tabs: 'tabs', 'Segmented control': 'tabs', Breadcrumb: 'breadcrumb', Pagination: 'pagination', Sidebar: 'sidebar-navigation',
  Dropdown: 'dropdown-menu', Menu: 'dropdown-menu',
  Input: 'text-input', Search: 'search-input', Textarea: 'textarea', Select: 'select', Combobox: 'select', 'Date picker': 'date-input',
  Checkbox: 'checkbox', Radio: 'radio', Switch: 'toggle',
  Card: 'card', Badge: 'badge', Avatar: 'avatar', Table: 'table',
  Tooltip: 'tooltip', Alert: 'alert', Banner: 'alert', Toast: 'toast', Dialog: 'dialog',
  Progress: 'progress-bar', Skeleton: 'skeleton',
}

/** Used when the classifier left a component unclassified but its name or markup still says what it is */
const ROLE_TO_CATALOG: Partial<Record<ComponentRole, string>> = {
  button: 'primary-button', input: 'text-input', select: 'select', checkbox: 'checkbox', radio: 'radio', toggle: 'toggle', card: 'card',
  dialog: 'dialog', tabs: 'tabs', table: 'table', badge: 'badge', avatar: 'avatar', alert: 'alert', tooltip: 'tooltip',
  pagination: 'pagination', dropdown: 'dropdown-menu', breadcrumb: 'breadcrumb', progress: 'progress-bar', skeleton: 'skeleton',
}

export const CATALOG_IDS = [...new Set([...Object.values(KIND_TO_CATALOG), ...Object.values(ROLE_TO_CATALOG), 'secondary-button', 'tertiary-button', 'destructive-button', 'ghost-button'])]

/** A Button's name often says which button it is */
function buttonVariant(name: string): string {
  const w = nameWords(name)
  if (w.some((x) => ['destructive', 'danger', 'delete', 'remove'].includes(x))) return 'destructive-button'
  if (w.some((x) => ['secondary', 'outline', 'outlined'].includes(x))) return 'secondary-button'
  if (w.some((x) => ['tertiary'].includes(x))) return 'tertiary-button'
  if (w.some((x) => ['ghost', 'text', 'link', 'plain', 'subtle'].includes(x))) return 'ghost-button'
  return 'primary-button'
}

export function catalogTypeOf(c: Pick<ScannedComponent, 'name' | 'elements'>, k: Classification | undefined): string | null {
  const byKind = k?.kind ? KIND_TO_CATALOG[k.kind] : undefined
  const role = byKind ? undefined : inferRole(c)?.role
  const id = byKind ?? (role ? ROLE_TO_CATALOG[role] : undefined)
  if (!id) return null
  // The progress role covers spinners and loaders too, and the library has no spinner: a bar would misdraw them
  if (id === 'progress-bar' && !byKind && nameWords(c.name).some((w) => /^(spinner|spin|loader|loading)$/.test(w))) return null
  return id === 'primary-button' ? buttonVariant(c.name) : id
}

// ── States ───────────────────────────────────────────────────────────────────

const BUTTON_STATES: ImportedStateId[] = ['hover', 'focus', 'disabled']
const FIELD_STATES: ImportedStateId[] = ['focus', 'disabled']
/** Interaction states a component of each library type is expected to style */
export function expectedStates(catalogType: string | null): ImportedStateId[] {
  if (!catalogType) return []
  if (catalogType.endsWith('-button')) return BUTTON_STATES
  if (['text-input', 'search-input', 'textarea', 'select', 'date-input', 'checkbox', 'radio', 'toggle'].includes(catalogType)) return FIELD_STATES
  if (catalogType === 'tabs' || catalogType === 'pagination') return ['hover', 'focus']
  if (catalogType === 'table') return ['empty']
  return []
}

const hasDecls = (c: ScannedComponent, s: StyleState) => Object.keys(c.style?.decls[s] ?? {}).length > 0
const propMatches = (c: ScannedComponent, re: RegExp) => c.props.some((p) => re.test(p.name))

export function foundStates(c: ScannedComponent): Record<ImportedStateId, boolean> {
  return {
    hover: hasDecls(c, 'hover'),
    focus: hasDecls(c, 'focus'),
    disabled: hasDecls(c, 'disabled') || propMatches(c, /^(is)?disabled$/i),
    loading: propMatches(c, /^(is)?(loading|busy|pending)$/i),
    empty: propMatches(c, /^(empty|emptyState|emptyText|emptyMessage|emptyContent|noData|noDataText|noResults)$/i),
  }
}

// ── Values onto tokens ───────────────────────────────────────────────────────

export const SLOT_PROPS: Record<ComponentSlotKey, Array<[StyleState, string]>> = {
  background: [['base', 'background-color'], ['base', 'background']],
  text: [['base', 'color']],
  border: [['base', 'border-color'], ['base', 'border']],
  hover: [['hover', 'background-color'], ['hover', 'background']],
  padding: [['base', 'padding-x'], ['base', 'padding'], ['base', 'padding-y']],
  radius: [['base', 'border-radius']],
  shadow: [['base', 'box-shadow']],
  'font-size': [['base', 'font-size']],
}
export const SLOT_ORDER: ComponentSlotKey[] = ['background', 'text', 'border', 'hover', 'padding', 'radius', 'shadow', 'font-size']

const PLAIN_LENGTH = /^-?\d*\.?\d+(px|rem|em)?( -?\d*\.?\d+(px|rem|em)?){0,3}$/

/**
 * Whether a value can stand for a slot: a colour for colour slots, a plain length (or a Tailwind
 * utility) for sizes, a shadow. Unresolved variables, images, gradients and percentages are
 * left out: they say little about the component and draw badly (a 50% radius makes an input an oval).
 */
export function usableSlotValue(key: ComponentSlotKey, raw: string): boolean {
  const v = raw.trim()
  if (/var\(|url\(|gradient\(|\$|@/.test(v)) return false
  if (COLOUR_SLOTS.has(key)) return !!colourHex(v)
  if (key === 'shadow' || v.startsWith('tw:')) return true
  return PLAIN_LENGTH.test(v)
}

/**
 * Values from shared global utility classes (`.posrel`, `.clr8`, an icon's background) describe
 * whichever inner element uses them, not the component, so only the component's own styles, the
 * stylesheets it imports and inline styles count.
 */
export function isOwnValue(c: ScannedComponent, state: StyleState, prop: string, value: string): boolean {
  const at = c.style?.origins?.[styleKey(state, prop, value)]
  return at === undefined || c.style?.sources[at]?.kind !== 'global-class'
}

/** The component's own value for a slot, from the first property that has a usable one */
export function ownSlotValue(c: ScannedComponent, key: ComponentSlotKey): { state: StyleState; prop: string; raw: string } | undefined {
  // When the scan knows the outermost element, only rules that style it count: an inner list or icon is not the component's surface
  const root = c.style?.root ? new Set(c.style.root) : undefined
  // A root that is only a wrapper leaves the look to its direct children (the field inside `<div class="input-wrapper">`)
  const near = new Set(c.style?.near ?? [])
  const pick = (slot: ComponentSlotKey, allowed: (state: StyleState, prop: string, v: string) => boolean) => {
    for (const [state, prop] of SLOT_PROPS[slot]) {
      const raw = c.style?.decls[state]?.[prop]?.find((v) => allowed(state, prop, v) && usableSlotValue(slot, v))
      if (raw) return { state, prop, raw }
    }
    return undefined
  }
  // On the root a shared class is the component's look (a codebase styled with global LESS); elsewhere it is not trusted
  if (!root) return pick(key, (state, prop, v) => isOwnValue(c, state, prop, v))
  const onRoot = (state: StyleState, prop: string, v: string) => root.has(styleKey(state, prop, v))
  const fromRoot = pick(key, onRoot)
  if (fromRoot || !near.size) return fromRoot
  // Children stand in only for a root that is a pure wrapper; a root with a surface of its own is not mixed with its children
  const wrapper = ![...SURFACE_SLOTS].some((slot) => pick(slot, onRoot))
  return wrapper ? pick(key, (state, prop, v) => near.has(styleKey(state, prop, v))) : undefined
}

/** Slots found in a component's own styles; text unreadable on the detected background is dropped, as it most likely belongs to another element */
export function ownSlotValues(c: ScannedComponent): Array<{ key: ComponentSlotKey; state: StyleState; prop: string; raw: string }> {
  const out = SLOT_ORDER.flatMap((key) => { const v = ownSlotValue(c, key); return v ? [{ key, ...v }] : [] })
  const bg = out.find((v) => v.key === 'background'), text = out.find((v) => v.key === 'text')
  const bgHex = bg && colourHex(bg.raw), textHex = text && colourHex(text.raw)
  return bgHex && textHex && contrastRatio(textHex, bgHex) < 3 ? out.filter((v) => v.key !== 'text') : out
}

/** Slots that describe a component's surface; padding or font size alone would draw the system's own component */
export const SURFACE_SLOTS = new Set<ComponentSlotKey>(['background', 'text', 'border', 'radius', 'shadow'])
export const SLOT_LABEL: Record<ComponentSlotKey, string> = { background: 'Background', text: 'Text', border: 'Border', hover: 'Hover background', padding: 'Padding', radius: 'Radius', shadow: 'Shadow', 'font-size': 'Font size' }
const COLOUR_SLOTS = new Set<ComponentSlotKey>(['background', 'text', 'border', 'hover'])
/** Semantic groups preferred for each colour slot when two tokens are equally close */
const SLOT_GROUPS: Partial<Record<ComponentSlotKey, string[]>> = { background: ['surface', 'background', 'interactive'], hover: ['interactive', 'background', 'surface'], text: ['text'], border: ['border'] }
const KEYWORDS = /^(transparent|inherit|currentcolor|initial|unset|none)$/i

/** Hex of a colour as the scan recorded it: CSS colours, colours inside shorthands and Tailwind palette utilities */
export function colourHex(raw: string): string | undefined {
  const v = raw.trim()
  const tw = /^tw:(?:\[(.+)\]|([a-z]+(?:-\d+)?))(?:\/\d+)?$/.exec(v)
  if (tw) return tw[1] ? parseColour(tw[1].replace(/_/g, ' '))?.hex : TAILWIND_HEX[tw[2]]
  return parseColour(v)?.hex ?? colourInShorthand(v)?.colour.hex
}

/** Pixels of a length as the scan recorded it, including Tailwind arbitrary values and font-size utilities */
export function lengthPx(raw: string): number | undefined {
  const v = raw.trim()
  const text = /^tw:text-(.+)$/.exec(v)
  if (text) return Object.hasOwn(TAILWIND_TEXT, text[1]) ? TAILWIND_TEXT[text[1]] : undefined
  const bracket = /^tw:\[(.+)\]$/.exec(v)
  return parseLength(bracket ? bracket[1] : v)?.px
}

export interface TokenIndex {
  colours: Array<{ path: string; hex: string; group: string; lab: ReturnType<typeof toLab> }>
  spacing: Array<{ path: string; px: number }>
  radius: Array<{ path: string; px: number }>
  text: Array<{ path: string; px: number }>
  shadows: Array<{ path: string; id: string; norm: string }>
}

/** Every token a component value can be mapped onto, resolved for the system's first (light) theme */
export function tokenIndex(ds: DesignSystem): TokenIndex {
  const theme = ds.themes.find((t) => t.id === 'light') ?? getTheme(ds)
  const colours: TokenIndex['colours'] = []
  for (const [name, raw] of Object.entries(theme.semantic)) {
    const hex = parseColour(resolveTokenValue(raw, ds.colors))?.hex
    if (hex) colours.push({ path: `color.${name}`, hex, group: name.split('.')[0], lab: toLab(hex) })
  }
  for (const f of ds.colors) for (const [shade, hex] of Object.entries(f.scale)) colours.push({ path: `color.${f.id}.${shade}`, hex, group: 'palette', lab: toLab(hex) })
  return {
    colours,
    spacing: ds.spacing.map((s) => ({ path: `spacing.${s.name}`, px: s.value })),
    radius: ds.radius.map((r) => ({ path: `radius.${r.id}`, px: r.value })),
    text: ds.typography.styles.map((s) => ({ path: `text.${s.id}.size`, px: s.fontSize })),
    shadows: ds.shadows.map((s) => ({ path: `shadow.${s.id}`, id: s.id, norm: normaliseShadow(s.value) })),
  }
}

/** A code value mapped onto the system: `{token}` when one matches, otherwise a usable literal, with whether it matched */
export function mapValue(slot: ComponentSlotKey, raw: string, idx: TokenIndex): { value: string; mapped: boolean } {
  const v = raw.trim()
  if (COLOUR_SLOTS.has(slot)) {
    if (KEYWORDS.test(v)) return { value: v.toLowerCase(), mapped: true }
    const hex = colourHex(v)
    if (!hex) return { value: v, mapped: false }
    const lab = toLab(hex)
    const prefer = SLOT_GROUPS[slot] ?? []
    // Among tokens close enough to count as the same colour, the slot's own semantic group wins, then any
    // semantic token, then a raw palette shade; distance only decides within a tier
    const tier = (group: string) => (prefer.includes(group) ? 0 : group === 'palette' ? 2 : 1)
    let best: { path: string; tier: number; dist: number } | undefined
    for (const c of idx.colours) {
      const dist = labDistance(lab, c.lab)
      if (dist > CLOSE_COLOUR) continue
      const t = tier(c.group)
      if (!best || t < best.tier || (t === best.tier && dist < best.dist)) best = { path: c.path, tier: t, dist }
    }
    return best ? { value: `{${best.path}}`, mapped: true } : { value: hex, mapped: false }
  }
  if (slot === 'shadow') {
    if (KEYWORDS.test(v)) return { value: 'none', mapped: true }
    const tw = /^tw:shadow(?:-(.+))?$/.exec(v)
    if (tw) {
      const hit = idx.shadows.find((s) => s.id === (tw[1] ?? 'sm'))
      return hit ? { value: `{${hit.path}}`, mapped: true } : { value: v, mapped: false }
    }
    const norm = normaliseShadow(v)
    const hit = idx.shadows.find((s) => s.norm === norm)
    return hit ? { value: `{${hit.path}}`, mapped: true } : { value: v, mapped: false }
  }
  // Lengths: padding keeps its horizontal part, a radius of 999px or more is a pill
  const part = slot === 'padding' ? (splitOutside(v.replace(/^tw:\[(.+)\]$/, '$1'))[1] ?? splitOutside(v.replace(/^tw:\[(.+)\]$/, '$1'))[0] ?? v) : v
  const px = lengthPx(part)
  if (px === undefined) return { value: v, mapped: false }
  const list = slot === 'padding' ? idx.spacing : slot === 'radius' ? idx.radius : idx.text
  const hit = slot === 'radius' && px >= 999 ? list.find((x) => x.px >= 999) : list.find((x) => Math.abs(x.px - px) < 0.5)
  return hit ? { value: `{${hit.path}}`, mapped: true } : { value: `${Math.round(px * 100) / 100}px`, mapped: false }
}

// ── Detection ────────────────────────────────────────────────────────────────

export interface DetectResult {
  components: ImportedComponent[]
  /** One component token per slot, named `component.<id>.<slot>` */
  tokens: ComponentToken[]
  /** Components left out, with why */
  skipped: { pages: number; private: number }
}

export const slotToken = (componentId: string, slot: ComponentSlotKey) => `component.${componentId}.${slot}`

function slug(name: string): string {
  return nameWords(name).join('-') || 'component'
}

const pct = (n: number) => `${Math.round(n * 100)}%`

/**
 * Imports the exported components of a scan. Pages (components defined in route modules) are left
 * out: they are screens built from components, not parts of a design system.
 */
export function detectComponents(scan: ScanResult, ds: DesignSystem, classes: Map<string, Classification> = classifyScan(scan)): DetectResult {
  const moduleById = new Map(scan.modules.map((m) => [m.id, m]))
  const idx = tokenIndex(ds)
  const skipped = { pages: 0, private: 0 }
  const picked: ScannedComponent[] = []
  for (const c of scan.components) {
    if (!c.exported) { skipped.private++; continue }
    if (moduleById.get(c.module)?.kind === 'route' || classes.get(c.id)?.kind === 'Page') { skipped.pages++; continue }
    picked.push(c)
  }
  const pickedIds = new Set(picked.map((c) => c.id))
  const nameOf = new Map(scan.components.map((c) => [c.id, c.name]))
  const used = new Set<string>()
  const components: ImportedComponent[] = []
  const tokens: ComponentToken[] = []

  for (const c of picked) {
    let id = slug(c.name)
    for (let n = 2; used.has(id); n++) id = `${slug(c.name)}-${n}`
    used.add(id)
    const k = classes.get(c.id)
    // A low-confidence category is a guess; matching it to a library component would claim more than the code says
    const guess = !!k && k.confidence.label === 'low' && !k.manual
    const catalogType = guess ? null : catalogTypeOf(c, k)
    const reasons: string[] = []

    // States
    const found = foundStates(c)
    const expected = expectedStates(catalogType)
    const stateIds = (['hover', 'focus', 'disabled', 'loading', 'empty'] as ImportedStateId[]).filter((s) => found[s] || expected.includes(s))
    const states: ImportedState[] = stateIds.map((s) => ({ state: s, found: found[s] }))
    const missing = expected.filter((s) => !found[s])
    if (missing.length) reasons.push(`No ${missing.join(', ')} ${missing.length === 1 ? 'state was' : 'states were'} found; the system's ${missing.length === 1 ? 'one was' : 'ones were'} added`)

    // Slots
    const values = componentValues(c)
    const slots: ComponentSlot[] = []
    const unmapped: string[] = []
    for (const hit of ownSlotValues(c)) {
      const key = hit.key
      const { value, mapped } = mapValue(key, hit.raw, idx)
      const at = values.find((x) => x.state === hit.state && x.prop === hit.prop)
      const source: TokenSource | undefined = at ? { file: at.file, ...(at.line ? { line: at.line } : {}) } : { file: c.file, line: c.line }
      slots.push({ key, token: slotToken(id, key), detected: value, raw: hit.raw, source })
      tokens.push({ id: slotToken(id, key).replace(/\./g, '-'), name: slotToken(id, key), value, description: `${SLOT_LABEL[key]} of ${c.name} (${c.file})` })
      if (!mapped) unmapped.push(`${hit.raw.replace(/^tw:/, '')} (${SLOT_LABEL[key].toLowerCase()})`)
    }
    if (unmapped.length) reasons.push(`${unmapped.length === 1 ? '1 value is' : `${unmapped.length} values are`} not on the token scales: ${unmapped.join(', ')}`)

    // Inline styles cannot be reached by tokens
    const inline = c.style?.sources.filter((s) => s.kind === 'inline').reduce((n, s) => n + s.count, 0) ?? 0
    if (inline) reasons.push(`Uses inline styles (${inline} ${inline === 1 ? 'declaration' : 'declarations'} in style={…}), which tokens cannot reach`)

    // A near twin in the same import
    for (const g of scan.duplicates) {
      if (!g.components.includes(c.id) || (g.reason === 'same-name' && g.similarity < 0.8)) continue
      const twins = g.components.filter((x) => x !== c.id && pickedIds.has(x))
      if (twins.length) reasons.push(`Nearly identical to ${twins.map((t) => nameOf.get(t)).join(', ')} (${pct(g.similarity)} similar)`)
    }

    if (!catalogType && guess) reasons.push(`Its type is a low-confidence guess (${k?.kind ?? 'unclear'}, ${Math.round(k!.confidence.score * 100)}%); kept as Custom until a person sets its category`)
    else if (!catalogType) reasons.push(k?.kind ? `No library component for ${/^[aeiou]/i.test(k.kind) ? 'an' : 'a'} ${k.kind.toLowerCase()}; kept as Custom` : 'No matching library component; kept as Custom')

    const files = [...new Set(c.usages.map((u) => u.file))]
    const screens = [...new Set(c.usages.map((u) => moduleById.get(u.module)).filter((m) => m?.kind === 'route').map((m) => m!.name))]
    components.push({
      id, name: c.name, scanId: c.id, sourceFile: c.file, line: c.line,
      catalogType, ...(k?.kind ? { kind: k.kind } : {}),
      propNames: c.props.map((p) => p.name),
      variants: c.variants.map((v) => ({ prop: v.prop, values: v.values })),
      states, slots,
      usage: { count: c.usageCount, files, screens },
      status: reasons.length ? 'review' : 'ready',
      reasons,
    })
  }
  // Library matches first, most used first, so the review queue starts with what matters most
  components.sort((a, b) => Number(!a.catalogType) - Number(!b.catalogType) || b.usage.count - a.usage.count || a.name.localeCompare(b.name))
  return { components, tokens, skipped }
}

/** Screens a component is used on, or files when the scan found no route modules */
export function usageLabel(c: Pick<ImportedComponent, 'usage'>): string {
  const n = c.usage.screens.length
  if (n) return `used on ${n} ${n === 1 ? 'screen' : 'screens'}`
  const f = c.usage.files.length
  return f ? `used in ${f} ${f === 1 ? 'file' : 'files'}` : 'not used in the scanned code'
}
