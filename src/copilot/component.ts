/**
 * Prompt to component: reads a description with keyword and phrase rules (no language model), turns it into a
 * structured spec, and builds an editable component from the Component Generator's own templates, gallery
 * styles and factory. Every extracted field keeps the phrase it came from, and words the rules did not use
 * are reported, so the result can be checked against the prompt.
 */
import { addSize, addVariant, createComponent, defaultSizesFor, refreshDocs, renameComponent, setContent, setStates, setVariantState, setVariantStyle, uniqueSlug } from '../component-generator/engine/componentFactory'
import { createNode, DISABLED_STYLE, FOCUS_RING, LOADING_STYLE, findNode, flatten } from '../component-generator/engine/componentComposer'
import { validateComponent } from '../component-generator/engine/componentValidator'
import { galleryItemById } from '../component-generator/gallery'
import { templateById } from '../component-generator/templates'
import { childButtonStates, childButtonStyle } from '../component-generator/templates/buttonTemplates'
import { ICON_NAMES, type ComponentDefinition, type GenCategory, type IconName, type StateName, type StyleProps } from '../component-generator/types/component.types'
import { knownTokenPaths, tokenRefsIn } from '../component-generator/utils/tokenResolver'
import type { DesignSystem } from '../types/designSystem'
import { newId } from '../utils/id'
import { findPhrase, leftoverWords, type Evidence } from './text'

export type BaseKind =
  | 'button' | 'icon-button' | 'input' | 'search' | 'select' | 'dropdown' | 'menu' | 'textarea' | 'checkbox' | 'toggle'
  | 'card' | 'tabs' | 'badge' | 'alert' | 'toast' | 'modal' | 'table' | 'avatar' | 'pagination' | 'breadcrumb' | 'sidebar' | 'progress' | 'empty-state'

export type Shape = 'pill' | 'rounded' | 'square'
export type Look = 'filled' | 'outline' | 'ghost' | 'soft' | 'elevated' | 'glass' | 'gradient' | 'minimal' | 'underline' | 'solid'
export type Feature = 'search' | 'multi-select' | 'clear' | 'icon' | 'label' | 'helper-text' | 'tooltip' | 'floating-label' | 'clickable' | 'close'

export const BASE_LABEL: Record<BaseKind, string> = {
  button: 'Button', 'icon-button': 'Icon button', input: 'Text field', search: 'Search field', select: 'Select', dropdown: 'Dropdown', menu: 'Menu dropdown', textarea: 'Textarea',
  checkbox: 'Checkbox', toggle: 'Toggle', card: 'Card', tabs: 'Tabs', badge: 'Badge', alert: 'Alert', toast: 'Toast', modal: 'Modal', table: 'Data table', avatar: 'Avatar',
  pagination: 'Pagination', breadcrumb: 'Breadcrumb', sidebar: 'Sidebar navigation', progress: 'Progress bar', 'empty-state': 'Empty state',
}

const BASE_CATEGORY: Record<BaseKind, GenCategory> = {
  button: 'buttons', 'icon-button': 'buttons', input: 'inputs', search: 'inputs', select: 'inputs', dropdown: 'inputs', menu: 'navigation', textarea: 'inputs', checkbox: 'inputs', toggle: 'inputs',
  card: 'cards', tabs: 'navigation', badge: 'data-display', alert: 'feedback', toast: 'feedback', modal: 'feedback', table: 'data-display', avatar: 'data-display',
  pagination: 'navigation', breadcrumb: 'navigation', sidebar: 'navigation', progress: 'feedback', 'empty-state': 'feedback',
}

/** Order matters: the first base whose phrase appears wins, so specific words come before general ones */
const BASE_WORDS: Array<[BaseKind, string[]]> = [
  ['icon-button', ['icon button', 'icon-button']],
  ['empty-state', ['empty state', 'empty-state', 'zero state', 'blank state']],
  ['menu', ['menu button', 'actions menu', 'action menu', 'context menu', 'kebab menu', 'overflow menu']],
  ['dropdown', ['dropdown', 'drop-down', 'drop down', 'combobox', 'combo box', 'autocomplete', 'picker', 'multi-select', 'multiselect', 'multi select']],
  ['select', ['select', 'selector', 'select box']],
  ['search', ['search bar', 'search field', 'search input', 'search box', 'searchbar']],
  ['textarea', ['textarea', 'text area', 'multiline', 'multi-line', 'comment box']],
  ['checkbox', ['checkbox', 'check box', 'tick box']],
  ['toggle', ['toggle', 'switch']],
  ['input', ['text field', 'textfield', 'input', 'field', 'text box', 'textbox', 'form field']],
  ['button', ['button', 'cta', 'call to action']],
  ['card', ['card', 'tile', 'panel']],
  ['tabs', ['tabs', 'tab bar', 'segmented control', 'tab']],
  ['badge', ['badge', 'chip', 'tag', 'pill label', 'status label']],
  ['alert', ['alert', 'banner', 'callout', 'notice']],
  ['toast', ['toast', 'snackbar', 'notification']],
  ['modal', ['modal', 'dialog', 'popup', 'pop-up', 'confirmation']],
  ['table', ['table', 'data grid', 'datagrid', 'grid of rows']],
  ['avatar', ['avatar', 'profile picture', 'user photo']],
  ['pagination', ['pagination', 'pager', 'page numbers']],
  ['breadcrumb', ['breadcrumb', 'breadcrumbs']],
  ['sidebar', ['sidebar', 'side nav', 'side navigation', 'navigation', 'nav bar', 'navbar']],
  ['progress', ['progress bar', 'progress', 'loader bar']],
]

const SHAPE_WORDS: Array<[Shape, string[]]> = [
  ['pill', ['pill', 'pill-shaped', 'capsule', 'fully rounded', 'round']],
  ['rounded', ['rounded', 'rounded corners', 'soft corners', 'curved']],
  ['square', ['square', 'sharp', 'sharp corners', 'no radius', 'rectangular', 'boxy']],
]

const LOOK_WORDS: Array<[Look, string[]]> = [
  ['outline', ['outline', 'outlined', 'bordered', 'stroke']],
  ['ghost', ['ghost', 'transparent', 'borderless']],
  ['soft', ['soft', 'tonal', 'subtle', 'muted']],
  ['elevated', ['elevated', 'raised', 'shadow', 'floating']],
  ['glass', ['glass', 'glassy', 'frosted', 'glassmorphism']],
  ['gradient', ['gradient']],
  ['minimal', ['minimal', 'minimalist', 'clean', 'flat']],
  ['underline', ['underline', 'underlined', 'line input']],
  ['filled', ['filled', 'solid fill']],
  ['solid', ['solid', 'bold']],
]

const FEATURE_WORDS: Array<[Feature, string[]]> = [
  ['search', ['search', 'searchable', 'filter', 'filterable', 'type to filter', 'type-ahead', 'typeahead']],
  ['multi-select', ['multi-select', 'multiselect', 'multi select', 'multiple selection', 'select multiple', 'multiple options', 'checkboxes']],
  ['clear', ['clear button', 'clear all', 'clearable', 'reset button', 'clear']],
  ['floating-label', ['floating label', 'floating labels']],
  ['helper-text', ['helper text', 'hint', 'help text', 'description']],
  ['tooltip', ['tooltip', 'hover hint']],
  ['clickable', ['clickable', 'interactive', 'hoverable', 'selectable card']],
  ['close', ['close button', 'dismissible', 'dismissable', 'closable']],
  ['icon', ['icon', 'with an icon']],
]

const VARIANT_WORDS = ['primary', 'secondary', 'tertiary', 'danger', 'destructive', 'success', 'warning', 'info', 'neutral', 'ghost', 'outline', 'subtle', 'link', 'invalid', 'error', 'compact', 'default']

const SIZE_WORDS: Array<[string, string[]]> = [
  ['xs', ['extra small', 'extra-small', 'xs', 'tiny']],
  ['sm', ['small', 'sm', 'compact size']],
  ['md', ['medium', 'md', 'regular size']],
  ['lg', ['large', 'lg', 'big']],
  ['xl', ['extra large', 'extra-large', 'xl', 'huge']],
]

const STATE_WORDS: Array<[StateName | 'error', string[]]> = [
  ['disabled', ['disabled', 'inactive']],
  ['loading', ['loading', 'spinner', 'busy']],
  ['hover', ['hover']],
  ['focus', ['focus', 'focused', 'keyboard focus']],
  ['active', ['pressed', 'active state']],
  ['error', ['error state', 'invalid', 'validation error', 'error']],
]

export interface ComponentSpec {
  prompt: string
  name: string
  base: BaseKind
  category: GenCategory
  shape: Shape | null
  look: Look | null
  features: Feature[]
  /** Variant names asked for, as written */
  variants: string[]
  /** Size ids (`xs` … `xl`) */
  sizes: string[]
  /** States asked for beyond the defaults */
  states: Array<StateName | 'error'>
  /** Quoted text, used as the visible label */
  label?: string
  icon?: IconName
  /** Options listed after "options" or "items" */
  items?: string[]
  evidence: Evidence[]
  /** Words in the prompt that no rule used */
  unused: string[]
  /** How sure the parser is that it found the component kind */
  baseCertain: boolean
}

const titleWord = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)

/** Read a component description into a spec. `null` when it does not describe a component kind the rules know */
export function parseComponentPrompt(prompt: string): ComponentSpec | null {
  const evidence: Evidence[] = []
  const used: string[] = []
  const take = (field: string, value: string, phrase: string) => { evidence.push({ field, value, phrase }); used.push(phrase) }

  let base: BaseKind | null = null
  for (const [kind, words] of BASE_WORDS) {
    const hit = findPhrase(prompt, words)
    if (hit) { base = kind; take('Component', BASE_LABEL[kind], hit); break }
  }
  const features: Feature[] = []
  for (const [f, words] of FEATURE_WORDS) {
    const hit = findPhrase(prompt, words)
    if (hit && !(f === 'icon' && /icon button/i.test(hit))) { features.push(f); take('Feature', f, hit) }
  }
  // A select that searches or picks several values is a dropdown composition, not a native select
  if (base === 'select' && (features.includes('search') || features.includes('multi-select'))) base = 'dropdown'
  if (!base && (features.includes('multi-select'))) { base = 'dropdown'; evidence.push({ field: 'Component', value: 'Dropdown', phrase: 'multi-select' }) }
  if (!base) return null

  let shape: Shape | null = null
  for (const [s, words] of SHAPE_WORDS) { const hit = findPhrase(prompt, words); if (hit) { shape = s; take('Shape', s, hit); break } }
  let look: Look | null = null
  for (const [l, words] of LOOK_WORDS) {
    const hit = findPhrase(prompt, words)
    // "outline" and "ghost" in a list of variants are variants, not the overall look
    if (hit && !new RegExp(`${hit}[\\w\\s,]*variants?`, 'i').test(prompt)) { look = l; take('Visual style', l, hit); break }
  }

  // Variants: "primary, secondary and danger variants", or variant words next to "variant(s)"
  const variants: string[] = []
  const list = /((?:[a-z-]+\s*,\s*)*[a-z-]+(?:\s*,?\s*(?:and|or|&)\s*[a-z-]+)?)\s+(?:variants?|styles?|types?|versions?)\b/i.exec(prompt)
  if (list) {
    for (const w of list[1].split(/\s*(?:,|\band\b|\bor\b|&)\s*/i).map((s) => s.trim().toLowerCase()).filter(Boolean)) {
      if (VARIANT_WORDS.includes(w) && !variants.includes(w)) variants.push(w)
    }
    if (variants.length) take('Variants', variants.join(', '), list[0])
  }

  const sizes: string[] = []
  const sizePhrase = /((?:[a-z-]+\s*,\s*)*[a-z-]+(?:\s*,?\s*(?:and|or|&)\s*[a-z-]+)?)\s+sizes?\b/i.exec(prompt)
  const sizeText = sizePhrase?.[1] ?? ''
  for (const [id, words] of SIZE_WORDS) { const hit = findPhrase(sizeText, words); if (hit) sizes.push(id) }
  const count = /\b(two|three|four|five|2|3|4|5)\s+sizes\b/i.exec(prompt)
  if (!sizes.length && count) {
    const n = { two: 2, three: 3, four: 4, five: 5 }[count[1].toLowerCase() as 'two'] ?? Number(count[1])
    sizes.push(...(['sm', 'md', 'lg', 'xs', 'xl'].slice(0, n)))
    take('Sizes', sizes.join(', '), count[0])
  } else if (sizes.length && sizePhrase) take('Sizes', sizes.join(', '), sizePhrase[0])

  const states: Array<StateName | 'error'> = []
  for (const [s, words] of STATE_WORDS) { const hit = findPhrase(prompt, words); if (hit && !(s === 'active' && base === 'dropdown')) { states.push(s); take('State', s, hit) } }

  const quoted = /["“'‘]([^"”'’]{1,40})["”'’]/.exec(prompt)
  const label = quoted?.[1]
  if (label && quoted) take('Label', label, quoted[0])

  let icon: IconName | undefined
  for (const name of ICON_NAMES) {
    const phrase = name.replace(/-/g, ' ')
    const hit = findPhrase(prompt, [`${phrase} icon`, `${name} icon`])
    if (hit) { icon = name; take('Icon', name, hit); if (!features.includes('icon')) features.push('icon'); break }
  }

  let items: string[] | undefined
  const opts = /(?:options|items|choices)\s*(?:like|such as|:|for|of)?\s*([^.;]+)/i.exec(prompt)
  if (opts) {
    const parts = opts[1].split(/\s*(?:,|\band\b|\bor\b)\s*/).map((s) => s.trim().replace(/^["“']|["”']$/g, '')).filter((s) => s && s.length <= 30 && !/(button|clear|search|select)/i.test(s))
    if (parts.length >= 2) { items = parts.slice(0, 8).map(titleWord); take('Options', items.join(', '), opts[0]) }
  }

  const describing = [shape === 'pill' ? 'Pill' : shape === 'rounded' ? 'Rounded' : '', features.includes('search') && base === 'dropdown' ? 'Searchable' : '', features.includes('multi-select') ? 'multi-select' : '', BASE_LABEL[base].toLowerCase()].filter(Boolean).join(' ')
  const name = titleWord(describing.trim())

  return {
    prompt, name, base, category: BASE_CATEGORY[base], shape, look, features, variants, sizes, states, label, icon, items, evidence,
    unused: leftoverWords(prompt, used),
    baseCertain: evidence.some((e) => e.field === 'Component' && !/^multi[- ]?select$/i.test(e.phrase)),
  }
}

// ── Building ──────────────────────────────────────────────────────────────────

/** Which gallery style or template a base and look start from */
function startingPoint(spec: ComponentSpec): { galleryId?: string; templateId?: string } {
  const { base, look, shape, features } = spec
  switch (base) {
    case 'button':
      if (shape === 'pill') return { galleryId: 'btn-pill' }
      if (shape === 'square') return { galleryId: 'btn-square' }
      return { galleryId: ({ outline: 'btn-outline', ghost: 'btn-ghost', soft: 'btn-soft', gradient: 'btn-gradient', glass: 'btn-glass', elevated: 'btn-raised' } as Partial<Record<Look, string>>)[look ?? 'filled'], templateId: 'primary-button' }
    case 'icon-button': return { templateId: 'icon-button' }
    case 'input':
      if (features.includes('floating-label')) return { galleryId: 'input-floating' }
      if (shape === 'pill' || shape === 'rounded') return { galleryId: 'input-rounded' }
      return { galleryId: ({ filled: 'input-filled', underline: 'input-underline', outline: 'input-outlined' } as Partial<Record<Look, string>>)[look ?? 'outline'], templateId: 'text-field' }
    case 'search': return { templateId: 'search-field' }
    case 'select': return { templateId: 'select-field' }
    case 'menu': return { templateId: 'dropdown-menu' }
    case 'textarea': return { templateId: 'textarea-field' }
    case 'checkbox': return { templateId: 'checkbox-row' }
    case 'toggle': return { templateId: 'toggle-row' }
    case 'card': {
      const p = spec.prompt.toLowerCase()
      if (/profile|user card|team member/.test(p)) return { templateId: 'profile-card' }
      if (/product|shop|price tag/.test(p)) return { templateId: 'product-card' }
      if (/pricing|plan/.test(p)) return { templateId: 'pricing-card' }
      if (/stat|metric|kpi/.test(p)) return { templateId: 'statistic-card' }
      if (features.includes('clickable')) return { galleryId: 'card-interactive' }
      return { galleryId: ({ elevated: 'card-elevated', glass: 'card-glass', gradient: 'card-gradient', outline: 'card-bordered', minimal: 'card-minimal' } as Partial<Record<Look, string>>)[look ?? 'minimal'], templateId: 'basic-card' }
    }
    case 'tabs': return /segment/i.test(spec.prompt) ? { galleryId: 'nav-segmented' } : shape === 'pill' ? { galleryId: 'nav-pill' } : { templateId: 'tabs' }
    case 'badge': return { galleryId: ({ solid: 'badge-solid', outline: 'badge-outline' } as Partial<Record<Look, string>>)[look ?? 'soft'], templateId: 'badge' }
    case 'alert': return { galleryId: ({ solid: 'alert-solid' } as Partial<Record<Look, string>>)[look ?? 'soft'], templateId: 'alert' }
    case 'toast': return { templateId: 'toast' }
    case 'modal': return { galleryId: 'modal-confirm' }
    case 'table': return { templateId: 'data-table' }
    case 'avatar': return /group|stack/i.test(spec.prompt) ? { galleryId: 'avatar-group' } : { templateId: 'avatar-status' }
    case 'pagination': return { templateId: 'pagination' }
    case 'breadcrumb': return { templateId: 'breadcrumb' }
    case 'sidebar': return { templateId: 'sidebar-nav' }
    case 'progress': return { templateId: 'progress' }
    case 'empty-state': return { templateId: 'empty-state' }
    case 'dropdown': return {}
  }
}

/** Trigger, panel, optional search, options (checkboxes when several can be picked) and an optional clear action */
function buildDropdown(spec: ComponentSpec, ds?: DesignSystem): ComponentDefinition {
  const multi = spec.features.includes('multi-select')
  const options = spec.items ?? ['Design', 'Engineering', 'Marketing', 'Sales', 'Support']
  const radius = spec.shape === 'pill' ? '{radius.full}' : spec.shape === 'square' ? '{radius.none}' : spec.shape === 'rounded' ? '{radius.lg}' : '{input.radius}'
  const panelRadius = spec.shape === 'square' ? '{radius.none}' : spec.shape ? '{radius.lg}' : '{menu.radius}'
  const children = []
  if (spec.features.includes('search')) {
    children.push(createNode('input', { name: 'Search', content: { label: '', placeholder: 'Search options…', icon: 'search', iconPlacement: 'left' }, a11y: { label: 'Search options' }, style: { base: { width: '100%', radius: panelRadius === '{radius.none}' ? '{radius.none}' : '{radius.md}' } } }))
  }
  const optionNodes = options.map((o, i) => multi
    ? createNode('checkbox', { name: o, content: { label: o, value: i === 0 }, style: { base: { padding: '{spacing.1} {spacing.2}', radius: '{radius.sm}', width: '100%' } }, states: { hover: { background: '{color.background.muted}' }, focus: { shadow: FOCUS_RING } } })
    : createNode('button', { name: o, content: { label: o, iconPlacement: 'none' }, style: { base: { ...childButtonStyle('ghost'), width: '100%', justify: 'start', radius: '{radius.sm}' } }, states: childButtonStates('ghost') }))
  const list = createNode('stack', { name: 'Options', a11y: { role: multi ? 'group' : 'listbox', label: 'Options' }, style: { base: { direction: 'column', gap: '0', align: 'stretch', width: '100%' } }, children: optionNodes })
  children.push(list)
  const search = children.find((c) => c.name === 'Search')
  if (spec.features.includes('clear')) {
    const clear = createNode('button', {
      name: 'Clear', content: { label: multi ? 'Clear selection' : 'Clear', icon: 'x', iconPlacement: 'left' },
      style: { base: childButtonStyle('ghost') }, states: childButtonStates('ghost'),
      // In the preview this empties the search text; clearing checked options is up to the code that uses the component
      interactions: search ? [{ id: newId('ix'), trigger: 'click', type: 'set-value', target: search.id, payload: { value: '' } }] : [],
    })
    const footer = createNode('stack', { name: 'Footer', style: { base: { direction: 'row', justify: 'end', width: '100%', padding: '{spacing.1} 0 0', borderWidth: '0', borderColor: '{color.border.subtle}' } }, children: [clear] })
    children.push(footer)
  }
  const panel = createNode('dropdown', {
    name: 'Panel', hidden: true, a11y: { label: 'Options panel' },
    style: { base: { direction: 'column', display: 'flex', gap: '{spacing.2}', padding: '{spacing.2}', width: '100%', maxWidth: '{container.sm}', background: '{color.surface.overlay}', borderWidth: '{border.default}', borderStyle: 'solid', borderColor: '{color.border.default}', radius: panelRadius, shadow: '{menu.shadow}' } },
    children,
  })
  const trigger = createNode('button', {
    name: 'Trigger', content: { label: spec.label ?? (multi ? '1 selected' : 'Choose an option'), icon: 'chevron-down', iconPlacement: 'right' },
    style: { base: { ...childButtonStyle('outline'), width: '100%', maxWidth: '{container.sm}', justify: 'space-between', radius, minHeight: '{input.height-md}', typography: 'body' } },
    states: childButtonStates('outline'),
    interactions: [{ id: newId('ix'), trigger: 'click', type: 'open-dropdown', target: panel.id }],
  })
  const root = createNode('stack', { name: spec.name, style: { base: { direction: 'column', align: 'stretch', gap: '{spacing.1}', width: '100%', maxWidth: '{container.sm}' } }, children: [trigger, panel] })
  return createComponent({
    name: spec.name, category: 'inputs', root,
    variants: [{ name: 'Default', style: {} }],
    sizes: [{ name: 'sm', style: { gap: '{spacing.1}' } }, { name: 'md', style: { gap: '{spacing.1}' } }, { name: 'lg', style: { gap: '{spacing.2}' } }],
    states: ['default', 'hover', 'focus', 'disabled'],
    props: [
      { name: 'placeholder', type: 'string', default: trigger.content.label ?? '', bind: `${trigger.id}.content.label`, description: 'Text on the closed trigger' },
      ...(search ? [{ name: 'searchPlaceholder', type: 'string' as const, default: 'Search options…', bind: `${search.id}.content.placeholder`, description: 'Placeholder of the search field' }] : []),
    ],
    tags: ['dropdown', ...(multi ? ['multi-select'] : []), ...(search ? ['search'] : []), ...(spec.features.includes('clear') ? ['clear'] : []), 'copilot'],
    description: `${multi ? 'Pick several options' : 'Pick one option'} from a panel opened by the trigger${search ? ', with a search field to narrow the list' : ''}${spec.features.includes('clear') ? ' and an action that clears it' : ''}.`,
  }, ds)
}

/** Style of an added variant, for the variant names that have an obvious meaning on a control */
function variantStyle(name: string): StyleProps | null {
  switch (name) {
    case 'primary': return childButtonStyle('primary')
    case 'secondary': case 'neutral': return childButtonStyle('secondary')
    case 'ghost': case 'link': case 'tertiary': return childButtonStyle('ghost')
    case 'outline': return childButtonStyle('outline')
    case 'danger': case 'destructive': case 'error': return { background: '{color.feedback.error}', color: '{color.text.on-error}', borderColor: '{color.feedback.error}' }
    case 'subtle': return { background: '{color.interactive.primary-subtle}', color: '{color.text.link}', borderColor: 'transparent' }
    case 'invalid': return { borderColor: '{color.feedback.error}' }
    default: return null
  }
}

const SYNONYM: Record<string, string> = { danger: 'destructive', error: 'destructive', tertiary: 'ghost', default: 'primary' }
const sameVariant = (a: string, b: string) => { const n = (s: string) => SYNONYM[s.toLowerCase()] ?? s.toLowerCase(); return n(a) === n(b) || n(a).startsWith(n(b)) || n(b).startsWith(n(a)) }

export interface BuildNote { kind: 'info' | 'assumption' | 'limit'; text: string }

/** Build the component the spec describes. Notes say what was assumed or could not be honoured. */
export function buildComponent(spec: ComponentSpec, ds: DesignSystem, existingSlugs: string[] = []): { def: ComponentDefinition; notes: BuildNote[]; from: string } {
  const notes: BuildNote[] = []
  const start = startingPoint(spec)
  let def: ComponentDefinition
  let from: string
  const gallery = start.galleryId ? galleryItemById(start.galleryId) : undefined
  const template = start.templateId ? templateById(start.templateId) : undefined
  if (spec.base === 'dropdown') { def = buildDropdown(spec, ds); from = 'Copilot dropdown composition (trigger, panel, options)' }
  else if (gallery) { def = gallery.build(); from = `Gallery style “${gallery.name}”` }
  else if (template) { def = template.build(); from = `Template “${template.name}”` }
  else { def = createComponent({ name: spec.name, category: spec.category, kind: 'box' }, ds); from = 'Empty component' }
  def = renameComponent(def, spec.name, existingSlugs)
  def = { ...def, slug: uniqueSlug(spec.name, existingSlugs), tags: [...new Set([...def.tags, 'copilot'])] }

  // Shape: radius on the default variant (the dropdown sets it on its trigger already)
  if (spec.shape && spec.base !== 'dropdown') {
    const radius = spec.shape === 'pill' ? '{radius.full}' : spec.shape === 'square' ? '{radius.none}' : '{radius.lg}'
    for (const v of def.variants) def = setVariantStyle(def, v.id, 'base', { radius })
  }

  // Variants: keep the ones asked for that exist, add the rest
  if (spec.variants.length) {
    const keep = def.variants.filter((v) => spec.variants.some((w) => sameVariant(v.name, w)))
    const missing = spec.variants.filter((w) => !def.variants.some((v) => sameVariant(v.name, w)))
    if (keep.length) def = { ...def, variants: keep, defaultVariantId: keep[0].id }
    for (const w of missing) {
      const before = def.variants.map((v) => v.id)
      def = addVariant(def, titleWord(w), def.defaultVariantId)
      const added = def.variants.find((v) => !before.includes(v.id))
      const look = variantStyle(w)
      if (added && look) def = setVariantStyle(def, added.id, 'base', look)
      else notes.push({ kind: 'assumption', text: `“${titleWord(w)}” starts as a copy of ${def.variants[0].name}; the rules have no style for it. Adjust it in the builder.` })
    }
    if (!keep.length && def.variants.length > missing.length) def = { ...def, variants: def.variants.slice(-missing.length), defaultVariantId: def.variants[def.variants.length - missing.length].id }
  }

  // Sizes: keep the ones asked for
  if (spec.sizes.length) {
    const keep = def.sizes.filter((s) => spec.sizes.includes(s.name))
    if (keep.length) def = { ...def, sizes: keep, defaultSizeId: (keep.find((s) => s.name === 'md') ?? keep[0]).id }
    const lost = spec.sizes.filter((s) => !def.sizes.some((x) => x.name === s))
    if (lost.length) notes.push({ kind: 'limit', text: `Sizes ${lost.join(', ')} are not defined for this kind of component.` })
  }

  // States
  const wanted = spec.states.filter((s): s is StateName => s !== 'error')
  const states = [...new Set([...def.states, ...wanted])]
  if (states.length !== def.states.length) def = setStates(def, states)
  const main = def.variants[0]
  if (wanted.includes('disabled') && !main.states.disabled) def = setVariantState(def, main.id, 'disabled', DISABLED_STYLE)
  if (wanted.includes('loading') && !main.states.loading) def = setVariantState(def, main.id, 'loading', LOADING_STYLE)
  if (wanted.includes('focus') && !main.states.focus) def = setVariantState(def, main.id, 'focus', { shadow: FOCUS_RING })
  if (spec.states.includes('error') && !def.variants.some((v) => /invalid|error/i.test(v.name))) {
    const before = def.variants.map((v) => v.id)
    def = addVariant(def, 'Invalid', main.id)
    const added = def.variants.find((v) => !before.includes(v.id))
    if (added) def = setVariantStyle(def, added.id, 'base', { borderColor: '{color.feedback.error}' })
    notes.push({ kind: 'info', text: 'The error state is an “Invalid” variant with an error border, the way the generator models validation.' })
  }

  // Content: label, icon, options, tooltip on the main node
  const target = mainNode(def)
  if (target) {
    if (spec.label && spec.base !== 'dropdown') def = setContent(def, target.id, target.kind === 'card' || target.kind === 'alert' ? { title: spec.label } : { label: spec.label })
    if (spec.icon && spec.base !== 'dropdown') def = setContent(def, target.id, { icon: spec.icon, iconPlacement: spec.base === 'icon-button' ? 'only' : 'left' })
    if (spec.items && spec.base !== 'dropdown' && ['tabs', 'breadcrumb', 'select', 'menu'].includes(target.kind)) def = setContent(def, target.id, { items: spec.items })
    if (spec.features.includes('tooltip') && (target.kind === 'button' || target.kind === 'icon-button')) def = setContent(def, target.id, { tooltip: spec.label ?? 'More information' })
  }
  if (spec.features.includes('search') && !['dropdown', 'search', 'input'].includes(spec.base)) notes.push({ kind: 'limit', text: `Search is only built into dropdowns and fields; it was not added to a ${BASE_LABEL[spec.base].toLowerCase()}.` })
  if (spec.features.includes('multi-select') && spec.base !== 'dropdown') notes.push({ kind: 'limit', text: 'Multi-select is only built for dropdowns.' })
  if (spec.features.includes('clear') && spec.base !== 'dropdown') notes.push({ kind: 'limit', text: 'A clear action is only built for dropdowns.' })
  if (spec.look && spec.base === 'dropdown') notes.push({ kind: 'limit', text: `The “${spec.look}” look is not applied to dropdowns; the trigger uses the outline look.` })
  if (!spec.baseCertain) notes.push({ kind: 'assumption', text: `No component word was found, so this was read as a ${BASE_LABEL[spec.base].toLowerCase()} from “multi-select”.` })

  def = refreshDocs({ ...def, description: def.description }, ds)
  return { def, notes, from }
}

/** The node a label or icon belongs on: the root, or the first interactive or titled child */
function mainNode(def: ComponentDefinition) {
  const all = flatten(def.root)
  return ['button', 'icon-button', 'input', 'select', 'textarea', 'tabs', 'badge', 'alert', 'toast', 'card', 'breadcrumb', 'menu'].includes(def.root.kind)
    ? def.root
    : all.find((n) => ['button', 'icon-button', 'input', 'select', 'textarea', 'checkbox', 'toggle', 'tabs', 'badge', 'heading', 'breadcrumb', 'menu'].includes(n.kind)) ?? def.root
}

export interface TokenDependency { path: string; known: boolean }

/** Design tokens the component reads, and whether the active system defines each */
export function componentTokenDependencies(def: ComponentDefinition, ds: DesignSystem): TokenDependency[] {
  const known = new Set(knownTokenPaths(ds))
  return tokenRefsIn(def).sort().map((path) => ({ path, known: known.has(path) }))
}

/** Plain-language summary of a built component's structure for the proposal */
export function describeComponent(def: ComponentDefinition) {
  const nodes = flatten(def.root)
  const interactions = nodes.flatMap((n) => (n.interactions ?? []).map((i) => {
    const target = i.target ? findNode(def.root, i.target)?.name ?? i.target : n.name
    const what = { 'open-dropdown': `opens ${target}`, 'set-value': `clears ${target}`, 'toggle-pressed': 'toggles pressed', 'toggle-checked': 'toggles checked', 'switch-tab': 'switches tab', 'open-dialog': `opens ${target}`, 'expand-collapse': `expands ${target}`, 'focus-field': `focuses ${target}`, 'submit-form': 'submits', none: 'nothing' }[i.type]
    return `${n.name ?? n.kind} ${i.trigger === 'click' ? 'click' : i.trigger} ${what}`
  }))
  return {
    nodes: nodes.map((n) => `${n.name ?? n.kind} (${n.kind}${n.hidden ? ', starts hidden' : ''})`),
    variants: def.variants.map((v) => v.name),
    sizes: def.sizes.map((s) => s.name),
    states: def.states,
    props: def.props.map((p) => `${p.name}: ${p.type}`),
    interactions,
  }
}

export { validateComponent }

// ── Changing an existing component ────────────────────────────────────────────

export type Modification =
  | { kind: 'shape'; shape: Shape; phrase: string }
  | { kind: 'add-variant'; name: string; phrase: string }
  | { kind: 'add-size'; size: string; phrase: string }
  | { kind: 'add-state'; state: StateName | 'error'; phrase: string }
  | { kind: 'label'; label: string; phrase: string }
  | { kind: 'rename'; name: string; phrase: string }

/** Edits to a component in focus: "make it pill shaped", "add a danger variant", "add a large size", "add a loading state", "rename it to Filter menu" */
export function parseModification(prompt: string): Modification[] {
  const out: Modification[] = []
  const rename = /\b(?:rename|call)\s+(?:it|this)?\s*(?:to|as)?\s*["“']?([A-Za-z][\w -]{1,40}?)["”']?\s*$/i.exec(prompt.trim())
  if (rename) return [{ kind: 'rename', name: rename[1].trim(), phrase: rename[0] }]
  for (const [s, words] of SHAPE_WORDS) { const hit = findPhrase(prompt, words); if (hit) { out.push({ kind: 'shape', shape: s, phrase: hit }); break } }
  const variants = /\b(?:add|create|include)\s+(?:an?\s+)?((?:[a-z-]+\s*,\s*)*[a-z-]+(?:\s*,?\s*(?:and|or)\s*[a-z-]+)?)\s+variants?\b/i.exec(prompt)
  if (variants) for (const w of variants[1].split(/\s*(?:,|\band\b|\bor\b)\s*/i).map((s) => s.trim().toLowerCase()).filter((w) => VARIANT_WORDS.includes(w))) out.push({ kind: 'add-variant', name: w, phrase: variants[0] })
  const sizes = /\b(?:add|create|include)\s+(?:an?\s+)?([a-z -]+?)\s+sizes?\b/i.exec(prompt)
  if (sizes) for (const [id, words] of SIZE_WORDS) if (findPhrase(sizes[1], words)) out.push({ kind: 'add-size', size: id, phrase: sizes[0] })
  const states = /\b(?:add|create|include|support)\s+(?:an?\s+)?([a-z ,-]+?)\s+states?\b/i.exec(prompt)
  if (states) for (const [s, words] of STATE_WORDS) if (findPhrase(states[1], words)) out.push({ kind: 'add-state', state: s, phrase: states[0] })
  const label = /\b(?:label|text)\s+(?:to|as|=|:)\s*["“']([^"”']{1,40})["”']/i.exec(prompt)
  if (label) out.push({ kind: 'label', label: label[1], phrase: label[0] })
  return out
}

/** Apply edits to a copy of the component; the original is untouched */
export function applyModifications(original: ComponentDefinition, mods: Modification[], ds: DesignSystem, existingSlugs: string[] = []): { def: ComponentDefinition; notes: BuildNote[] } {
  let def = structuredClone(original)
  const notes: BuildNote[] = []
  for (const m of mods) {
    switch (m.kind) {
      case 'shape': {
        const radius = m.shape === 'pill' ? '{radius.full}' : m.shape === 'square' ? '{radius.none}' : '{radius.lg}'
        const target = flatten(def.root).find((n) => n.kind === 'button' && n.interactions?.some((i) => i.type === 'open-dropdown'))
        if (target) def = updateNodeStyle(def, target.id, { radius })
        else for (const v of def.variants) def = setVariantStyle(def, v.id, 'base', { radius })
        break
      }
      case 'add-variant': {
        if (def.variants.some((v) => sameVariant(v.name, m.name))) { notes.push({ kind: 'info', text: `${titleWord(m.name)} already exists.` }); break }
        const before = def.variants.map((v) => v.id)
        def = addVariant(def, titleWord(m.name), def.defaultVariantId)
        const added = def.variants.find((v) => !before.includes(v.id))
        const look = variantStyle(m.name)
        if (added && look) def = setVariantStyle(def, added.id, 'base', look)
        else notes.push({ kind: 'assumption', text: `${titleWord(m.name)} starts as a copy of the default variant.` })
        break
      }
      case 'add-size': {
        if (def.sizes.some((s) => s.name === m.size)) { notes.push({ kind: 'info', text: `Size ${m.size} already exists.` }); break }
        const style = defaultSizesFor(def.root.kind).find((s) => s.name === m.size)?.style ?? {}
        def = addSize(def, m.size, style)
        break
      }
      case 'add-state': {
        if (m.state === 'error') { notes.push({ kind: 'limit', text: 'Error is modelled as an “Invalid” variant; ask for an invalid variant instead.' }); break }
        if (!def.states.includes(m.state)) def = setStates(def, [...def.states, m.state])
        const v = def.variants.find((x) => x.id === def.defaultVariantId) ?? def.variants[0]
        const style = m.state === 'disabled' ? DISABLED_STYLE : m.state === 'loading' ? LOADING_STYLE : m.state === 'focus' ? { shadow: FOCUS_RING } : null
        if (style && m.state !== 'default' && !v.states[m.state]) def = setVariantState(def, v.id, m.state, style)
        break
      }
      case 'label': def = setContent(def, mainNode(def).id, { label: m.label }); break
      case 'rename': def = renameComponent(def, m.name, existingSlugs.filter((s) => s !== original.slug)); break
    }
  }
  return { def: refreshDocs(def, ds), notes }
}

function updateNodeStyle(def: ComponentDefinition, nodeId: string, patch: StyleProps): ComponentDefinition {
  const next = structuredClone(def)
  const node = findNode(next.root, nodeId)
  if (node) node.style = { ...node.style, base: { ...(node.style?.base ?? {}), ...patch } }
  return next
}

/** Property-level differences between two versions of a component, for the proposal */
export function componentChanges(before: ComponentDefinition, after: ComponentDefinition): Array<{ what: string; before: string; after: string }> {
  const rows: Array<{ what: string; before: string; after: string }> = []
  const list = (xs: string[]) => xs.join(', ') || '—'
  if (before.name !== after.name) rows.push({ what: 'Name', before: before.name, after: after.name })
  const vb = before.variants.map((v) => v.name), va = after.variants.map((v) => v.name)
  if (list(vb) !== list(va)) rows.push({ what: 'Variants', before: list(vb), after: list(va) })
  const sb = before.sizes.map((s) => s.name), sa = after.sizes.map((s) => s.name)
  if (list(sb) !== list(sa)) rows.push({ what: 'Sizes', before: list(sb), after: list(sa) })
  if (list(before.states) !== list(after.states)) rows.push({ what: 'States', before: list(before.states), after: list(after.states) })
  const nb = new Map(flatten(before.root).map((n) => [n.id, n]))
  for (const n of flatten(after.root)) {
    const o = nb.get(n.id)
    if (!o) { rows.push({ what: `Node ${n.name ?? n.kind}`, before: '—', after: 'added' }); continue }
    for (const k of new Set([...Object.keys(o.style?.base ?? {}), ...Object.keys(n.style?.base ?? {})]) as Set<keyof StyleProps>) {
      const b = JSON.stringify(o.style?.base?.[k] ?? null), a = JSON.stringify(n.style?.base?.[k] ?? null)
      if (b !== a) rows.push({ what: `${n.name ?? n.kind} · ${k}`, before: JSON.parse(b) ?? '—', after: JSON.parse(a) ?? '—' })
    }
    if (o.content.label !== n.content.label) rows.push({ what: `${n.name ?? n.kind} · label`, before: o.content.label ?? '—', after: n.content.label ?? '—' })
  }
  for (const v of after.variants) {
    const o = before.variants.find((x) => x.id === v.id)
    if (!o) continue
    for (const k of new Set([...Object.keys(o.style.base), ...Object.keys(v.style.base)]) as Set<keyof StyleProps>) {
      const b = JSON.stringify(o.style.base[k] ?? null), a = JSON.stringify(v.style.base[k] ?? null)
      if (b !== a) rows.push({ what: `${v.name} variant · ${k}`, before: JSON.parse(b) ?? '—', after: JSON.parse(a) ?? '—' })
    }
    for (const s of ['disabled', 'loading', 'focus'] as const) if (!o.states[s] && v.states[s]) rows.push({ what: `${v.name} variant · ${s} state`, before: '—', after: 'added' })
  }
  return rows
}
