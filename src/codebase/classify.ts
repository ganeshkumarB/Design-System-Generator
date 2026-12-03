/**
 * Category classification of scanned components into the nine groups of the component taxonomy
 * (A Action … I Custom). Every category is earned from evidence in the source: the name, the HTML it
 * renders, ARIA roles and attributes, props, packages it renders, its children, its styles and where
 * it lives. A component whose evidence is weak or split between two categories stays unclassified
 * rather than being forced into one. People can correct any result; corrections are kept apart.
 */
import { labelFor } from '../analyzer/utils/confidenceCalculator'
import { nameWords } from './intelligence'
import type { ScanResult, ScannedComponent } from './types'

export type CategoryId = 'action' | 'navigation' | 'form' | 'data-display' | 'overlay' | 'feedback' | 'icon' | 'layout' | 'custom'

export interface CategoryInfo { id: CategoryId; letter: string; label: string; description: string }
export const CATEGORIES: CategoryInfo[] = [
  { id: 'action', letter: 'A', label: 'Action', description: 'Buttons, icon buttons and other controls that start an action' },
  { id: 'navigation', letter: 'B', label: 'Navigation', description: 'Navigation bars, sidebars, tabs, breadcrumbs, pagination, steppers and links' },
  { id: 'form', letter: 'C', label: 'Form', description: 'Inputs, selects, checkboxes, radios, switches, sliders, pickers and form containers' },
  { id: 'data-display', letter: 'D', label: 'Data display', description: 'Tables, lists, cards, badges, avatars, stats, charts and other read-only content' },
  { id: 'overlay', letter: 'E', label: 'Overlays', description: 'Dialogs, drawers, popovers, tooltips and dropdown menus' },
  { id: 'feedback', letter: 'F', label: 'Feedback', description: 'Alerts, toasts, banners, progress, spinners, skeletons and empty states' },
  { id: 'icon', letter: 'G', label: 'Icons', description: 'Icon components, logos and SVG illustrations' },
  { id: 'layout', letter: 'H', label: 'Layout', description: 'Containers, grids, stacks, sections, headers, footers and dividers' },
  { id: 'custom', letter: 'I', label: 'Custom', description: 'Pages and product-specific compositions of other components' },
]
export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]))
export const categoryLabel = (id: CategoryId) => { const c = CATEGORY_BY_ID.get(id)!; return `${c.letter} · ${c.label}` }

export type EvidenceSignal = 'name' | 'markup' | 'semantics' | 'props' | 'packages' | 'children' | 'structure' | 'styles'
export interface Evidence { signal: EvidenceSignal; detail: string; weight: number }
export interface CategoryScore { category: CategoryId; score: number; kind?: string; evidence: Evidence[] }

export interface Classification {
  componentId: string
  /** null when the evidence is too weak or split between categories */
  category: CategoryId | null
  /** What the component is within the category, when the evidence says: Button, Tabs, Select… */
  kind?: string
  confidence: { score: number; label: 'high' | 'medium' | 'low' }
  evidence: Evidence[]
  /** Other categories with some evidence, strongest first */
  alternatives: CategoryScore[]
  /** Why it is unclassified, when it is */
  uncertain?: string
  /** Set by a person; the evidence is still shown */
  manual?: boolean
  /** With `manual`: what the scan detected, which the evidence describes */
  detected?: CategoryId | null
}

/** Evidence for the leading category below this leaves the component unclassified */
export const ASSIGN_THRESHOLD = 0.45
/** Competing evidence that pulls confidence below this also leaves it unclassified */
const MIN_CONFIDENCE = 0.4
/** No signal type may carry more than this on its own */
const SIGNAL_CAP: Record<EvidenceSignal, number> = { name: 0.6, markup: 0.45, semantics: 0.45, props: 0.35, packages: 0.5, children: 0.2, structure: 0.6, styles: 0.2 }

// ── Name words ────────────────────────────────────────────────────────────────

type Word = [CategoryId, string]
const W = (category: CategoryId, kind: string, words: string[]): Array<[string, Word]> => words.map((w) => [w, [category, kind]])
const WORDS = new Map<string, Word>([
  ...W('overlay', 'Dropdown', ['dropdown', 'dropdownmenu', 'contextmenu', 'popupmenu']),
  ...W('overlay', 'Dialog', ['modal', 'dialog', 'lightbox', 'alertdialog', 'confirm', 'popconfirm']),
  ...W('overlay', 'Drawer', ['drawer', 'sheet', 'offcanvas', 'bottomsheet']),
  ...W('overlay', 'Popover', ['popover', 'popup', 'flyout']),
  ...W('overlay', 'Tooltip', ['tooltip', 'hint']),
  ...W('overlay', 'Overlay', ['overlay', 'backdrop']),
  ...W('action', 'Icon button', ['iconbutton', 'iconbtn']),
  ...W('action', 'Button', ['button', 'btn', 'cta', 'buttongroup']),
  ...W('action', 'Floating action button', ['fab']),
  ...W('action', 'Toolbar', ['toolbar', 'actionbar', 'actions']),
  ...W('navigation', 'Navigation', ['nav', 'navbar', 'navigation', 'navmenu', 'menubar', 'topbar', 'appbar', 'topnav']),
  ...W('navigation', 'Sidebar', ['sidebar', 'sidenav', 'sidemenu', 'leftnav']),
  ...W('navigation', 'Menu', ['menu', 'menuitem']),
  ...W('navigation', 'Tabs', ['tabs', 'tab', 'tablist', 'tabbar']),
  ...W('navigation', 'Segmented control', ['segmented', 'segment', 'segmentedcontrol']),
  ...W('navigation', 'Breadcrumb', ['breadcrumb', 'breadcrumbs']),
  ...W('navigation', 'Pagination', ['pagination', 'pager', 'paginator']),
  ...W('navigation', 'Stepper', ['stepper', 'steps', 'wizard']),
  ...W('navigation', 'Link', ['link', 'links', 'anchor', 'navlink', 'routerlink']),
  ...W('form', 'Combobox', ['combobox', 'autocomplete', 'typeahead', 'autosuggest']),
  ...W('form', 'Select', ['select', 'picker', 'multiselect', 'listbox', 'selector']),
  ...W('form', 'Input', ['input', 'textfield', 'textbox', 'textinput', 'field', 'formfield', 'formitem']),
  ...W('form', 'Textarea', ['textarea']),
  ...W('form', 'Checkbox', ['checkbox', 'check', 'checkboxgroup']),
  ...W('form', 'Radio', ['radio', 'radiogroup', 'radiobutton']),
  ...W('form', 'Switch', ['switch', 'toggle']),
  ...W('form', 'Slider', ['slider', 'range']),
  ...W('form', 'Date picker', ['datepicker', 'daterange', 'daterangepicker', 'calendar', 'timepicker']),
  ...W('form', 'File upload', ['upload', 'uploader', 'dropzone', 'fileinput', 'fileupload']),
  ...W('form', 'Search', ['search', 'searchbar', 'searchbox', 'searchinput', 'searchfield']),
  ...W('form', 'Form', ['form', 'fieldset', 'formgroup']),
  ...W('form', 'Rating', ['rating', 'stars']),
  ...W('form', 'Editor', ['editor', 'richtext', 'wysiwyg']),
  ...W('form', 'Colour picker', ['colorpicker', 'colourpicker', 'swatch']),
  ...W('data-display', 'Table', ['table', 'datatable', 'datagrid', 'grid_table']),
  ...W('data-display', 'List', ['list', 'listitem', 'listview']),
  ...W('data-display', 'Card', ['card', 'tile']),
  ...W('data-display', 'Badge', ['badge', 'tag', 'chip', 'pill', 'status', 'label', 'lozenge']),
  ...W('data-display', 'Avatar', ['avatar']),
  ...W('data-display', 'Stat', ['stat', 'statistic', 'kpi', 'metric', 'counter']),
  ...W('data-display', 'Chart', ['chart', 'graph', 'sparkline', 'heatmap']),
  ...W('data-display', 'Timeline', ['timeline', 'feed', 'activity']),
  ...W('data-display', 'Tree', ['tree', 'treeview']),
  ...W('data-display', 'Accordion', ['accordion', 'collapse', 'expander', 'disclosure']),
  ...W('data-display', 'Carousel', ['carousel', 'slideshow']),
  ...W('data-display', 'Image', ['image', 'img', 'thumbnail', 'picture', 'gallery']),
  ...W('data-display', 'Details', ['details', 'description', 'descriptions', 'property', 'properties', 'keyvalue']),
  ...W('feedback', 'Alert', ['alert', 'callout', 'notice', 'inlinemessage']),
  ...W('feedback', 'Toast', ['toast', 'snackbar', 'notification', 'notify', 'toaster']),
  ...W('feedback', 'Banner', ['banner']),
  ...W('feedback', 'Progress', ['progress', 'progressbar', 'meter']),
  ...W('feedback', 'Spinner', ['spinner', 'loader', 'loading']),
  ...W('feedback', 'Skeleton', ['skeleton', 'shimmer']),
  ...W('feedback', 'Empty state', ['empty', 'emptystate', 'nodata', 'zerostate', 'placeholder']),
  ...W('feedback', 'Result', ['result', 'error', 'errorpage', 'success']),
  ...W('icon', 'Icon', ['icon', 'icons', 'svg', 'glyph', 'svgicon']),
  ...W('icon', 'Logo', ['logo', 'brandmark', 'wordmark']),
  ...W('icon', 'Illustration', ['illustration']),
  ...W('layout', 'Layout', ['layout', 'shell', 'appshell', 'scaffold']),
  ...W('layout', 'Container', ['container', 'wrapper', 'wrap']),
  ...W('layout', 'Grid', ['grid', 'row', 'col', 'column', 'columns', 'masonry']),
  ...W('layout', 'Stack', ['stack', 'hstack', 'vstack', 'flex', 'box', 'cluster', 'center', 'inline']),
  ...W('layout', 'Section', ['section', 'region', 'pane', 'panel', 'splitpane', 'aside', 'main', 'content']),
  ...W('layout', 'Header', ['header', 'pageheader', 'titlebar']),
  ...W('layout', 'Footer', ['footer']),
  ...W('layout', 'Divider', ['divider', 'separator', 'hr', 'rule']),
  ...W('layout', 'Spacer', ['spacer', 'gap']),
  ...W('custom', 'Page', ['page', 'view', 'screen', 'route', 'dashboard']),
])

/** The word that names the component, from the end: `DropdownMenu` is a dropdown, `CardButton` a button */
function nameEvidence(name: string): CategoryScore[] {
  const words = nameWords(name)
  const out = new Map<CategoryId, CategoryScore>()
  const hit = (cat: CategoryId, kind: string, weight: number, detail: string) => {
    const cur = out.get(cat)
    if (cur) { cur.score += weight; cur.evidence.push({ signal: 'name', detail, weight }); return }
    out.set(cat, { category: cat, score: weight, kind, evidence: [{ signal: 'name', detail, weight }] })
  }
  let named = false
  for (let i = words.length - 1; i >= 0; i--) {
    const pair = i > 0 ? WORDS.get(words[i - 1] + words[i]) : undefined
    const single = WORDS.get(words[i])
    const w = pair ?? single
    if (!w) continue
    const term = pair ? `${words[i - 1]}${words[i]}` : words[i]
    if (!named) {
      hit(w[0], w[1], 0.5, `The name ends in “${term}”`)
      named = true
      if (pair) i--
    } else hit(w[0], w[1], 0.12, `The name also contains “${term}”`)
  }
  // Refinements the last word alone cannot give
  const action = out.get('action')
  if (action && words.includes('icon')) action.kind = 'Icon button'
  return [...out.values()]
}

// ── Other signals ─────────────────────────────────────────────────────────────

const ICON_PACKAGES = /^(lucide-react|lucide-vue(-next)?|react-icons(\/.*)?|@heroicons\/.*|@mui\/icons-material(\/.*)?|@material-ui\/icons(\/.*)?|@fortawesome\/.*|@tabler\/icons(-react|-vue)?|@phosphor-icons\/.*|phosphor-react|@iconify\/.*|@radix-ui\/react-icons|@ant-design\/icons(-vue)?|@element-plus\/icons-vue|vue-feather|feather-icons|react-feather|@primer\/octicons-react|@carbon\/icons-react|ionicons|@ionic\/.*icons.*|bootstrap-icons|react-bootstrap-icons|@mdi\/.*|vue-material-design-icons)$/
export const isIconPackage = (pkg: string) => ICON_PACKAGES.test(pkg)

const PACKAGE_HINTS: Array<[RegExp, CategoryId, string]> = [
  [/(dialog|modal|popover|tooltip|dropdown-menu|drawer|sheet|popper|floating-ui|tippy|context-menu|hover-card|alert-dialog)/, 'overlay', 'an overlay package'],
  [/(react-router|next\/link|vue-router|nuxt|navigation-menu|menubar|\/tabs$|breadcrumb)/, 'navigation', 'a navigation package'],
  [/(\/select$|checkbox|radio|switch|slider|react-hook-form|formik|final-form|vee-validate|datepicker|date-picker|day-picker|\/form$|\/input$|combobox|react-select|downshift|dropzone)/, 'form', 'a form package'],
  [/(toast|sonner|notistack|\/progress$|\/alert$|nprogress|react-loading|spinners)/, 'feedback', 'a feedback package'],
  [/(\/table$|data-grid|ag-grid|tanstack\/.*table|react-table|recharts|echarts|chart\.js|chartjs|apexcharts|nivo|visx|highcharts|victory)/, 'data-display', 'a data display package'],
]

const ELEMENT_RULES: Array<{ tags: string[]; category: CategoryId; kind: string; weight: number; detail: string }> = [
  { tags: ['dialog'], category: 'overlay', kind: 'Dialog', weight: 0.45, detail: 'Renders a <dialog>' },
  { tags: ['nav'], category: 'navigation', kind: 'Navigation', weight: 0.4, detail: 'Renders a <nav>' },
  { tags: ['table', 'thead', 'tbody', 'tr', 'td', 'th'], category: 'data-display', kind: 'Table', weight: 0.4, detail: 'Renders table markup' },
  { tags: ['progress', 'meter'], category: 'feedback', kind: 'Progress', weight: 0.4, detail: 'Renders a <progress> or <meter>' },
  { tags: ['select'], category: 'form', kind: 'Select', weight: 0.4, detail: 'Renders a native <select>' },
  { tags: ['textarea'], category: 'form', kind: 'Textarea', weight: 0.4, detail: 'Renders a <textarea>' },
  { tags: ['input'], category: 'form', kind: 'Input', weight: 0.35, detail: 'Renders an <input>' },
  { tags: ['form', 'fieldset'], category: 'form', kind: 'Form', weight: 0.3, detail: 'Renders a <form> or <fieldset>' },
  { tags: ['button'], category: 'action', kind: 'Button', weight: 0.35, detail: 'Renders a <button>' },
  { tags: ['hr'], category: 'layout', kind: 'Divider', weight: 0.3, detail: 'Renders an <hr>' },
]
const SVG_TAGS = new Set(['svg', 'path', 'g', 'circle', 'rect', 'polygon', 'polyline', 'line', 'ellipse', 'use', 'defs', 'symbol', 'title', 'lineargradient', 'stop', 'clippath', 'mask'])
const LANDMARK_TAGS = new Set(['div', 'section', 'main', 'aside', 'header', 'footer', 'article', 'span'])

const ROLE_RULES: Array<[RegExp, CategoryId, string, number]> = [
  [/^role=(dialog|alertdialog)$/, 'overlay', 'Dialog', 0.45],
  [/^aria-modal$/, 'overlay', 'Dialog', 0.35],
  [/^role=tooltip$/, 'overlay', 'Tooltip', 0.45],
  [/^role=(menu|menuitem|menuitemcheckbox|menuitemradio)$/, 'overlay', 'Dropdown', 0.3],
  [/^portal$/, 'overlay', 'Overlay', 0.25],
  [/^aria-haspopup$/, 'overlay', 'Dropdown', 0.15],
  [/^role=(tablist|tab|tabpanel)$/, 'navigation', 'Tabs', 0.4],
  [/^role=(navigation|menubar)$/, 'navigation', 'Navigation', 0.4],
  [/^aria-current$/, 'navigation', 'Navigation', 0.2],
  [/^role=link$/, 'navigation', 'Link', 0.25],
  [/^role=button$/, 'action', 'Button', 0.3],
  [/^aria-pressed$/, 'action', 'Toggle button', 0.2],
  [/^role=alert$/, 'feedback', 'Alert', 0.4],
  [/^role=(status|log|marquee)$/, 'feedback', 'Status', 0.25],
  [/^role=progressbar$/, 'feedback', 'Progress', 0.45],
  [/^role=(checkbox)$|^type=checkbox$/, 'form', 'Checkbox', 0.4],
  [/^role=(radio|radiogroup)$|^type=radio$/, 'form', 'Radio', 0.4],
  [/^role=switch$/, 'form', 'Switch', 0.4],
  [/^role=slider$|^type=range$/, 'form', 'Slider', 0.4],
  [/^role=(combobox)$/, 'form', 'Combobox', 0.4],
  [/^role=(listbox|option)$/, 'form', 'Select', 0.3],
  [/^role=(textbox|searchbox|spinbutton)$|^type=(search|text|email|password|number|tel|url)$/, 'form', 'Input', 0.35],
  [/^type=(date|time|datetime-local|month|week)$/, 'form', 'Date picker', 0.4],
  [/^type=file$/, 'form', 'File upload', 0.4],
  [/^role=(table|grid|row|cell|rowgroup|columnheader|treegrid)$/, 'data-display', 'Table', 0.35],
  [/^role=(list|listitem)$/, 'data-display', 'List', 0.15],
  [/^role=tree$/, 'data-display', 'Tree', 0.35],
  [/^role=img$/, 'icon', 'Icon', 0.15],
]

const propSet = (c: ScannedComponent): Set<string> => new Set(c.props.map((p) => p.name.replace(/^@/, '').toLowerCase()))
const anyOf = (props: Set<string>, names: string[]) => names.filter((n) => props.has(n))

function propEvidence(c: ScannedComponent): CategoryScore[] {
  const p = propSet(c)
  const out: CategoryScore[] = []
  const push = (category: CategoryId, matched: string[], min: number, weight: number, what: string, kind?: string) => {
    if (matched.length < min) return
    out.push({ category, score: weight, ...(kind ? { kind } : {}), evidence: [{ signal: 'props', detail: `${what}: ${matched.slice(0, 4).join(', ')}`, weight }] })
  }
  const form = anyOf(p, ['value', 'onchange', 'modelvalue', 'update:modelvalue', 'input', 'oninput', 'placeholder', 'checked', 'name', 'options', 'multiple', 'error', 'errormessage', 'helpertext', 'invalid', 'readonly', 'maxlength'])
  push('form', form, 2, form.length >= 3 ? 0.35 : 0.25, 'Takes form props')
  const open = anyOf(p, ['open', 'isopen', 'visible', 'show', 'opened', 'isvisible'])
  const close = anyOf(p, ['onclose', 'close', 'ondismiss', 'onopenchange', 'update:visible', 'update:open', 'closable', 'placement', 'trigger', 'anchor', 'anchorel', 'closeonesc', 'closeonclickoutside', 'backdrop', 'persistent'])
  if (open.length && close.length) push('overlay', [...open, ...close], 2, 0.35, 'Opens and closes')
  const click = anyOf(p, ['onclick', 'click'])
  const actionish = anyOf(p, ['loading', 'disabled', 'variant', 'size', 'type', 'icon', 'block', 'fullwidth'])
  if (click.length && actionish.length && form.length < 2) push('action', [...click, ...actionish], 2, 0.2, 'Handles clicks with button props')
  const nav = anyOf(p, ['items', 'links', 'routes', 'activekey', 'activetab', 'activeindex', 'current', 'to', 'href', 'collapsed', 'orientation', 'selectedkey', 'currentpage', 'totalpages', 'pagesize'])
  push('navigation', nav, 2, 0.25, 'Takes navigation props')
  const data = anyOf(p, ['columns', 'rows', 'data', 'datasource', 'records', 'sortby', 'sortable'])
  push('data-display', data, 1, data.length >= 2 ? 0.3 : 0.2, 'Takes data props', 'Table')
  const image = anyOf(p, ['src', 'alt', 'initials', 'fallback'])
  push('data-display', image, 2, 0.2, 'Takes image props', 'Image')
  const feedback = anyOf(p, ['message', 'severity', 'duration', 'autoclose', 'autohideduration', 'percent', 'percentage', 'indeterminate'])
  push('feedback', feedback, 1, feedback.length >= 2 ? 0.3 : 0.15, 'Takes feedback props')
  const layout = anyOf(p, ['gap', 'direction', 'align', 'justify', 'wrap', 'spacing', 'columns', 'cols', 'gutter'])
  if (p.has('children') || p.has('default')) push('layout', layout, 2, 0.3, 'Arranges its children')
  return out
}

/** The look alone hints only weakly: fixed positioning with a z-index suggests an overlay */
function styleEvidence(c: ScannedComponent): CategoryScore[] {
  const base = c.style?.decls.base
  if (!base) return []
  const fixed = base.position?.some((v) => v === 'fixed')
  if (fixed && base['z-index']) return [{ category: 'overlay', score: 0.2, evidence: [{ signal: 'styles', detail: 'Positioned fixed with a z-index', weight: 0.2 }] }]
  return []
}

const PAGE_PATH = /(^|\/)(pages|views|screens|routes|app)\//

function structureEvidence(c: ScannedComponent, moduleKind: string | undefined, children: Classification[]): CategoryScore[] {
  const out: CategoryScore[] = []
  const ev: Evidence[] = []
  let score = 0
  if (PAGE_PATH.test(c.file) && !/(^|\/)(components?|ui|shared|common)\//.test(c.file)) { score += 0.25; ev.push({ signal: 'structure', detail: 'Lives in a pages or views folder', weight: 0.25 }) }
  if (moduleKind === 'route') { score += 0.15; ev.push({ signal: 'structure', detail: 'Defined in a route module', weight: 0.15 }) }
  const cats = new Set(children.map((k) => k.category).filter(Boolean))
  if (c.dependencies.length >= 5 && cats.size >= 2) { score += 0.25; ev.push({ signal: 'children', detail: `Composes ${c.dependencies.length} project components from ${cats.size} categories`, weight: 0.25 }) }
  if (c.loc >= 250) { score += 0.1; ev.push({ signal: 'structure', detail: `${c.loc} lines long`, weight: 0.1 }) }
  if (score) out.push({ category: 'custom', score, kind: PAGE_PATH.test(c.file) ? 'Page' : 'Feature component', evidence: ev })
  // A wrapper takes after what it wraps: `SaveButton` rendering one Button
  const counts = new Map<string, number>()
  for (const k of children) if (k.category) counts.set(k.category, (counts.get(k.category) ?? 0) + 1)
  const top = [...counts].sort((a, b) => b[1] - a[1])[0]
  if (top && (children.length <= 2 || top[1] / children.length >= 0.6)) {
    const cat = top[0] as CategoryId
    const kind = children.find((k) => k.category === cat)?.kind
    out.push({ category: cat, score: 0.15, ...(kind ? { kind } : {}), evidence: [{ signal: 'children', detail: `Renders ${top[1] === 1 ? 'a' : top[1]} ${CATEGORY_BY_ID.get(cat)!.label.toLowerCase()} component${top[1] === 1 ? '' : 's'}`, weight: 0.15 }] })
  }
  return out
}

function markupEvidence(c: ScannedComponent): CategoryScore[] {
  const out: CategoryScore[] = []
  const tags = Object.keys(c.elements)
  const total = Object.values(c.elements).reduce((n, v) => n + v, 0)
  if (tags.length && tags.every((t) => SVG_TAGS.has(t.toLowerCase()))) {
    out.push({ category: 'icon', score: 0.45, kind: 'Icon', evidence: [{ signal: 'markup', detail: 'Renders only SVG', weight: 0.45 }] })
    return out
  }
  // Element signals describe what a small component is; a large one renders many things
  const small = total <= 12
  for (const r of ELEMENT_RULES) {
    const n = r.tags.reduce((s, t) => s + (c.elements[t] ?? 0), 0)
    if (!n) continue
    const weight = small ? r.weight : r.weight / 3
    out.push({ category: r.category, score: weight, kind: r.kind, evidence: [{ signal: 'markup', detail: small ? r.detail : `${r.detail} among ${total} elements`, weight }] })
  }
  if (small && tags.length === 1 && tags[0] === 'img') out.push({ category: 'data-display', score: 0.25, kind: 'Image', evidence: [{ signal: 'markup', detail: 'Renders a single <img>', weight: 0.25 }] })
  if (small && tags.length && tags.every((t) => LANDMARK_TAGS.has(t)) && c.props.some((p) => p.name === 'children' || p.name === 'default') && !c.dependencies.length) {
    out.push({ category: 'layout', score: 0.15, kind: 'Container', evidence: [{ signal: 'markup', detail: 'Wraps its children in plain containers', weight: 0.15 }] })
  }
  return out
}

function semanticEvidence(c: ScannedComponent): CategoryScore[] {
  const out: CategoryScore[] = []
  for (const s of c.semantics ?? []) {
    for (const [re, category, kind, weight] of ROLE_RULES) {
      if (!re.test(s)) continue
      out.push({ category, score: weight, kind, evidence: [{ signal: 'semantics', detail: s === 'portal' ? 'Renders into a portal' : `Uses ${s}`, weight }] })
      break
    }
  }
  return out
}

function packageEvidence(c: ScannedComponent): CategoryScore[] {
  const out: CategoryScore[] = []
  const icons = c.externalDependencies.filter((d) => isIconPackage(d.from))
  const html = Object.entries(c.elements).filter(([t]) => !SVG_TAGS.has(t.toLowerCase())).length
  if (icons.length && icons.length === c.externalDependencies.length && c.dependencies.length === 0 && html === 0 && icons.length <= 2) {
    out.push({ category: 'icon', score: 0.5, kind: 'Icon', evidence: [{ signal: 'packages', detail: `Renders only an icon from ${icons[0].from}`, weight: 0.5 }] })
  }
  for (const d of c.externalDependencies) {
    if (isIconPackage(d.from)) continue
    for (const [re, category, what] of PACKAGE_HINTS) {
      if (!re.test(d.from)) continue
      out.push({ category, score: 0.3, evidence: [{ signal: 'packages', detail: `Renders ${d.name} from ${d.from}, ${what}`, weight: 0.3 }] })
      break
    }
    // The package component's own name says what it is: `<Dialog>` from a UI kit
    const named = nameEvidence(d.name)[0]
    if (named && named.score >= 0.5) out.push({ category: named.category, score: 0.25, ...(named.kind ? { kind: named.kind } : {}), evidence: [{ signal: 'packages', detail: `Renders ${d.name} from ${d.from}`, weight: 0.25 }] })
  }
  return out
}

/** Sums the evidence per category, capping each signal type so one kind of evidence cannot decide alone */
function combine(parts: CategoryScore[]): CategoryScore[] {
  const by = new Map<CategoryId, { evidence: Evidence[]; kinds: Map<string, number> }>()
  for (const p of parts) {
    const cur = by.get(p.category) ?? { evidence: [] as Evidence[], kinds: new Map<string, number>() }
    cur.evidence.push(...p.evidence)
    if (p.kind) cur.kinds.set(p.kind, (cur.kinds.get(p.kind) ?? 0) + p.score)
    by.set(p.category, cur)
  }
  const out: CategoryScore[] = []
  for (const [category, { evidence, kinds }] of by) {
    const perSignal = new Map<EvidenceSignal, number>()
    for (const e of evidence) perSignal.set(e.signal, (perSignal.get(e.signal) ?? 0) + e.weight)
    let score = 0
    for (const [signal, w] of perSignal) score += Math.min(w, SIGNAL_CAP[signal])
    const kind = [...kinds].sort((a, b) => b[1] - a[1])[0]?.[0]
    out.push({ category, score: Math.min(1, Math.round(score * 100) / 100), ...(kind ? { kind } : {}), evidence: evidence.sort((a, b) => b.weight - a.weight) })
  }
  return out.sort((a, b) => b.score - a.score)
}

export function classifyComponent(c: ScannedComponent, moduleKind?: string, children: Classification[] = []): Classification {
  const scores = combine([
    ...nameEvidence(c.name), ...markupEvidence(c), ...semanticEvidence(c), ...propEvidence(c),
    ...packageEvidence(c), ...structureEvidence(c, moduleKind, children), ...styleEvidence(c),
  ])
  const [top, second] = scores
  const alternatives = scores.slice(1).filter((s) => s.score >= 0.15)
  if (!top) return { componentId: c.id, category: null, confidence: { score: 0, label: 'low' }, evidence: [], alternatives: [], uncertain: 'Nothing in the source points to a category' }
  const confidence = Math.max(0, Math.min(1, Math.round((top.score - 0.25 * (second?.score ?? 0)) * 100) / 100))
  let kind = top.kind
  const textual = c.props.some((p) => ['children', 'default', 'label', 'text', 'title'].includes(p.name))
  if (top.category === 'action' && kind === 'Button' && !textual && c.externalDependencies.some((d) => isIconPackage(d.from))) kind = 'Icon button'
  const result: Classification = { componentId: c.id, category: top.category, ...(kind ? { kind } : {}), confidence: { score: confidence, label: labelFor(confidence) }, evidence: top.evidence, alternatives }
  if (second && second.score >= 0.85 * top.score && top.score < 0.75) {
    return { ...result, category: null, uncertain: `The evidence is split between ${CATEGORY_BY_ID.get(top.category)!.label} and ${CATEGORY_BY_ID.get(second.category)!.label}`, alternatives: scores.filter((s) => s.score >= 0.15) }
  }
  if (top.score < ASSIGN_THRESHOLD || confidence < MIN_CONFIDENCE) {
    return { ...result, category: null, uncertain: `The evidence for ${CATEGORY_BY_ID.get(top.category)!.label} is too weak to assign it`, alternatives: scores.filter((s) => s.score >= 0.15) }
  }
  return result
}

/** Classifies every component; a second pass lets wrappers take after the components they render */
export function classifyScan(scan: Pick<ScanResult, 'components' | 'modules'>): Map<string, Classification> {
  const moduleKind = new Map(scan.modules.map((m) => [m.id, m.kind]))
  const first = new Map(scan.components.map((c) => [c.id, classifyComponent(c, moduleKind.get(c.module))]))
  const out = new Map<string, Classification>()
  for (const c of scan.components) {
    const children = c.dependencies.map((id) => first.get(id)).filter((k): k is Classification => !!k)
    out.set(c.id, children.length ? classifyComponent(c, moduleKind.get(c.module), children) : first.get(c.id)!)
  }
  return out
}

export type CategoryOverrides = Record<string, CategoryId | 'none'>

/** A person's correction replaces the category and keeps the evidence for reference */
export function withOverrides(map: Map<string, Classification>, overrides: CategoryOverrides): Map<string, Classification> {
  if (!Object.keys(overrides).length) return map
  const out = new Map(map)
  for (const [id, value] of Object.entries(overrides)) {
    const k = out.get(id)
    if (!k) continue
    out.set(id, { ...k, category: value === 'none' ? null : value, manual: true, detected: k.category ?? k.alternatives[0]?.category ?? null, ...(value === 'none' ? { uncertain: 'Marked as unclassified by you' } : { uncertain: undefined }), ...(value !== k.category && value !== 'none' ? { kind: undefined } : {}) })
  }
  return out
}

export function categoryCounts(map: Map<string, Classification>): Map<CategoryId | 'none', number> {
  const counts = new Map<CategoryId | 'none', number>()
  for (const k of map.values()) counts.set(k.category ?? 'none', (counts.get(k.category ?? 'none') ?? 0) + 1)
  return counts
}
