/**
 * The components a design system can include, as the Build Components step offers them.
 * Entries the built-in library already implements point at it (`libraryId`) and take their
 * description from there, so nothing about those components is written twice.
 */
import { findComponent } from '../components/ui-library'
import type { ComponentStartingSet, ProductCategory } from '../types/designSystem'

export type CatalogCategory = 'actions' | 'navigation' | 'inputs' | 'feedback' | 'data-display' | 'layout' | 'media' | 'typography'

export const CATALOG_CATEGORIES: { id: CatalogCategory; name: string }[] = [
  { id: 'actions', name: 'Actions' },
  { id: 'navigation', name: 'Navigation' },
  { id: 'inputs', name: 'Inputs' },
  { id: 'feedback', name: 'Feedback' },
  { id: 'data-display', name: 'Data Display' },
  { id: 'layout', name: 'Layout' },
  { id: 'media', name: 'Media' },
  { id: 'typography', name: 'Typography' },
]

export interface CatalogEntry {
  id: string
  name: string
  category: CatalogCategory
  /** Built-in library component that implements it, when there is one */
  libraryId?: string
  /** Used when there is no library component to describe it */
  summary?: string
  /** Extra search words */
  keywords?: string
  /** What to search the style gallery for in the next step; defaults to the name */
  galleryQuery?: string
}

/**
 * In order of how commonly design systems include them, which is what "Popular" sorts by.
 * The order is a curated judgement, not usage data; the second block was added later and keeps its own order.
 */
export const CATALOG: CatalogEntry[] = [
  { id: 'button', name: 'Button', category: 'actions', libraryId: 'primary-button', keywords: 'action cta primary secondary' },
  { id: 'input', name: 'Input', category: 'inputs', libraryId: 'text-input', keywords: 'text field form' },
  { id: 'card', name: 'Card', category: 'data-display', libraryId: 'card', keywords: 'surface panel tile' },
  { id: 'checkbox', name: 'Checkbox', category: 'inputs', libraryId: 'checkbox' },
  { id: 'select', name: 'Select', category: 'inputs', libraryId: 'select', keywords: 'picker option' },
  { id: 'modal', name: 'Modal', category: 'feedback', libraryId: 'modal', keywords: 'overlay' },
  { id: 'tabs', name: 'Tabs', category: 'navigation', libraryId: 'tabs' },
  { id: 'badge', name: 'Badge', category: 'data-display', libraryId: 'badge', keywords: 'tag chip label status pill' },
  { id: 'alert', name: 'Alert', category: 'feedback', libraryId: 'alert', keywords: 'banner message notice' },
  { id: 'table', name: 'Table', category: 'data-display', libraryId: 'table', keywords: 'grid data rows' },
  { id: 'switch', name: 'Switch', category: 'inputs', libraryId: 'toggle', keywords: 'toggle' },
  { id: 'tooltip', name: 'Tooltip', category: 'feedback', libraryId: 'tooltip', keywords: 'hint' },
  { id: 'radio', name: 'Radio', category: 'inputs', libraryId: 'radio', keywords: 'option group' },
  { id: 'textarea', name: 'Textarea', category: 'inputs', libraryId: 'textarea', keywords: 'multiline text' },
  { id: 'avatar', name: 'Avatar', category: 'data-display', libraryId: 'avatar', keywords: 'user profile picture' },
  { id: 'toast', name: 'Toast', category: 'feedback', libraryId: 'toast', keywords: 'snackbar notification' },
  { id: 'dropdown', name: 'Dropdown', category: 'actions', libraryId: 'dropdown-menu', keywords: 'menu popup actions' },
  { id: 'icon-button', name: 'Icon Button', category: 'actions', libraryId: 'icon-button' },
  { id: 'pagination', name: 'Pagination', category: 'navigation', libraryId: 'pagination', keywords: 'pages' },
  { id: 'breadcrumb', name: 'Breadcrumb', category: 'navigation', libraryId: 'breadcrumb', keywords: 'path trail' },
  { id: 'dialog', name: 'Dialog', category: 'feedback', libraryId: 'dialog', keywords: 'confirm' },
  { id: 'progress-bar', name: 'Progress Bar', category: 'data-display', libraryId: 'progress-bar', keywords: 'loading meter', galleryQuery: 'progress' },
  { id: 'search-field', name: 'Search Field', category: 'inputs', libraryId: 'search-input', keywords: 'find', galleryQuery: 'search' },
  { id: 'date-picker', name: 'Date Picker', category: 'inputs', libraryId: 'date-input', keywords: 'calendar', galleryQuery: 'date' },
  { id: 'skeleton', name: 'Skeleton', category: 'data-display', libraryId: 'skeleton', keywords: 'loading placeholder' },
  { id: 'sidebar', name: 'Sidebar', category: 'layout', libraryId: 'sidebar-navigation', keywords: 'side navigation rail' },
  { id: 'link', name: 'Link', category: 'navigation', summary: 'Inline text that goes to another page or place.', keywords: 'anchor hyperlink' },
  { id: 'menu', name: 'Menu', category: 'navigation', summary: 'A list of actions or places opened from a trigger.', keywords: 'context actions' },
  { id: 'navigation-bar', name: 'Navigation Bar', category: 'navigation', summary: 'The app’s top bar with its main destinations.', keywords: 'navbar header top bar app bar', galleryQuery: 'navigation' },
  { id: 'slider', name: 'Slider', category: 'inputs', summary: 'Pick a value or range by dragging a handle.', keywords: 'range' },
  { id: 'file-upload', name: 'File Upload', category: 'inputs', summary: 'Choose or drop files to upload.', keywords: 'dropzone attachment', galleryQuery: 'upload' },
  { id: 'popover', name: 'Popover', category: 'feedback', summary: 'A small panel anchored to the element that opened it.', keywords: 'flyout' },
  { id: 'list', name: 'List', category: 'data-display', summary: 'Rows of related items with optional icons and actions.', keywords: 'items rows', galleryQuery: 'list item' },
  { id: 'accordion', name: 'Accordion', category: 'data-display', summary: 'Sections that expand and collapse.', keywords: 'collapse disclosure expand' },
  { id: 'container', name: 'Container', category: 'layout', summary: 'Centres content at a readable maximum width.', keywords: 'wrapper max width' },
  { id: 'grid', name: 'Grid', category: 'layout', summary: 'Columns and gutters for page layout.', keywords: 'columns layout' },
  { id: 'stack', name: 'Stack', category: 'layout', summary: 'Spaces children evenly in a row or column.', keywords: 'flex spacing' },
  { id: 'divider', name: 'Divider', category: 'layout', summary: 'A thin rule that separates content.', keywords: 'separator rule hr' },
  { id: 'image', name: 'Image', category: 'media', summary: 'A picture with aspect ratio, fit and loading state.', keywords: 'photo picture' },
  { id: 'video', name: 'Video', category: 'media', summary: 'A video player with poster and controls.', keywords: 'player media' },
  { id: 'icon', name: 'Icon', category: 'media', summary: 'A sized, coloured symbol from the icon set.', keywords: 'glyph symbol', galleryQuery: 'icon set' },
  { id: 'command-menu', name: 'Command Menu', category: 'navigation', summary: 'Search and run commands from the keyboard.', keywords: 'palette cmdk quick actions spotlight' },  // Added after the first 42: the rest of a full component set
  { id: 'spinner', name: 'Spinner', category: 'feedback', summary: 'Shows that something is loading.', keywords: 'loader loading activity indicator' },
  { id: 'chip', name: 'Chip', category: 'data-display', summary: 'A compact value people can select or remove.', keywords: 'tag pill filter token' },
  { id: 'heading', name: 'Heading', category: 'typography', summary: 'Titles at each level of the type scale.', keywords: 'title h1 h2 h3' },
  { id: 'text', name: 'Text', category: 'typography', summary: 'Body copy at each size and weight.', keywords: 'paragraph body copy' },
  { id: 'form-field', name: 'Form Field', category: 'inputs', summary: 'A label, control, hint and error message together.', keywords: 'label helper text validation' },
  { id: 'empty-state', name: 'Empty State', category: 'feedback', summary: 'What to show, and what to do, when there is no content yet.', keywords: 'blank zero no data' },
  { id: 'drawer', name: 'Drawer', category: 'feedback', summary: 'A panel that slides in from the edge of the screen.', keywords: 'sheet side panel offcanvas overlay' },
  { id: 'combobox', name: 'Combobox', category: 'inputs', summary: 'A text field that filters a list of options.', keywords: 'autocomplete typeahead' },
  { id: 'segmented-control', name: 'Segmented Control', category: 'inputs', summary: 'A few options as joined buttons, one of them on.', keywords: 'toggle group' },
  { id: 'stepper', name: 'Stepper', category: 'navigation', summary: 'The steps of a flow and where the user is.', keywords: 'steps wizard progress' },
  { id: 'button-group', name: 'Button Group', category: 'actions', summary: 'Related buttons joined in one row.', keywords: 'toolbar actions' },
  { id: 'banner', name: 'Banner', category: 'feedback', summary: 'A full-width message across the top of a page.', keywords: 'announcement notice strip' },
  { id: 'stat', name: 'Stat', category: 'data-display', summary: 'A key number with its label and change.', keywords: 'metric kpi figure' },
  { id: 'number-input', name: 'Number Input', category: 'inputs', summary: 'A number field with buttons to step up and down.', keywords: 'quantity counter spin' },
  { id: 'page-header', name: 'Page Header', category: 'layout', summary: 'The page title with its description and actions.', keywords: 'title toolbar' },
  { id: 'tag-input', name: 'Tag Input', category: 'inputs', summary: 'Type and add several values as tags.', keywords: 'multi select chips tokens' },
  { id: 'timeline', name: 'Timeline', category: 'data-display', summary: 'Events in order, one after another.', keywords: 'history activity feed' },
  { id: 'description-list', name: 'Description List', category: 'data-display', summary: 'Labels paired with their values.', keywords: 'key value details properties' },
  { id: 'split-button', name: 'Split Button', category: 'actions', summary: 'A main action with a menu of related ones.', keywords: 'menu button' },
  { id: 'time-picker', name: 'Time Picker', category: 'inputs', summary: 'Pick a time of day.', keywords: 'clock hour' },
  { id: 'code-block', name: 'Code Block', category: 'typography', summary: 'Formatted code with a copy button.', keywords: 'snippet pre monospace' },
  { id: 'kbd', name: 'Keyboard Key', category: 'typography', summary: 'A key or shortcut to press.', keywords: 'kbd shortcut hotkey' },
  { id: 'tree-view', name: 'Tree View', category: 'data-display', summary: 'Nested items that expand and collapse.', keywords: 'hierarchy folders outline' },
  { id: 'calendar', name: 'Calendar', category: 'data-display', summary: 'A month view with selectable days or events.', keywords: 'month schedule' },
  { id: 'chart', name: 'Chart', category: 'data-display', summary: 'Bars or lines that show data.', keywords: 'graph data visualization' },
  { id: 'carousel', name: 'Carousel', category: 'media', summary: 'Slides that move one at a time.', keywords: 'gallery slideshow' },
  { id: 'otp-input', name: 'Code Input', category: 'inputs', summary: 'Separate boxes for a one-time code.', keywords: 'otp pin verification' },
  { id: 'rating', name: 'Rating', category: 'inputs', summary: 'Give a score with stars.', keywords: 'stars review' },
  { id: 'color-picker', name: 'Color Picker', category: 'inputs', summary: 'Choose a colour from swatches or by value.', keywords: 'colour swatch hex' },
  { id: 'blockquote', name: 'Quote', category: 'typography', summary: 'A quotation set apart from the text.', keywords: 'blockquote citation testimonial' },
  { id: 'footer', name: 'Footer', category: 'navigation', summary: 'Links and details at the bottom of the page.', keywords: 'bottom links' },
  { id: 'bottom-navigation', name: 'Bottom Navigation', category: 'navigation', summary: 'Main destinations at the bottom of a phone screen.', keywords: 'tab bar mobile' },
  { id: 'skip-link', name: 'Skip Link', category: 'navigation', summary: 'Lets keyboard users jump straight to the main content.', keywords: 'accessibility bypass' },
]

const BY_ID = new Map(CATALOG.map((c) => [c.id, c]))
export const catalogEntry = (id: string): CatalogEntry | undefined => BY_ID.get(id)

export const categoryLabel = (id: CatalogCategory): string => CATALOG_CATEGORIES.find((c) => c.id === id)?.name ?? id

/** The library's description when the library implements it, else the entry's own summary */
export function describe(entry: CatalogEntry): string {
  return (entry.libraryId && findComponent(entry.libraryId)?.description) || entry.summary || ''
}

export type CatalogSort = 'popular' | 'alphabetical' | 'recent'

export const SORT_OPTIONS: { value: CatalogSort; label: string }[] = [
  { value: 'popular', label: 'Popular' },
  { value: 'alphabetical', label: 'Alphabetical' },
  { value: 'recent', label: 'Recently added' },
]

/**
 * "Recently added" puts the entries the built-in library does not implement yet first: they joined
 * the catalog after the library components did. Ties keep the popular order.
 */
export function sortEntries(list: CatalogEntry[], sort: CatalogSort): CatalogEntry[] {
  const rank = new Map(CATALOG.map((c, i) => [c.id, i]))
  const out = [...list]
  if (sort === 'alphabetical') out.sort((a, b) => a.name.localeCompare(b.name))
  else if (sort === 'recent') out.sort((a, b) => Number(!!a.libraryId) - Number(!!b.libraryId) || rank.get(a.id)! - rank.get(b.id)!)
  else out.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
  return out
}

/** Case-insensitive match on the name, keywords, category and description */
export function matchesQuery(entry: CatalogEntry, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return `${entry.name} ${entry.keywords ?? ''} ${categoryLabel(entry.category)} ${describe(entry)}`.toLowerCase().includes(q)
}

/** Known ids only, in catalog order, without repeats */
export function normaliseSelection(ids: readonly string[] | undefined): string[] {
  const set = new Set(ids ?? [])
  return CATALOG.filter((c) => set.has(c.id)).map((c) => c.id)
}

/** "1 component", "3 components" */
export const countOf = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Where a selection started: a set chosen in Build Components, then edited freely */
export type StartingSetId = ComponentStartingSet

export interface StartingSet {
  id: StartingSetId
  name: string
  summary: string
  ids: string[]
}

/**
 * Components a product of each type usually needs. A curated judgement, not usage data, and only SaaS has one so
 * far; other types are offered Essentials instead.
 */
const SUGGESTED: Partial<Record<ProductCategory, { label: string; ids: string[] }>> = {
  saas: {
    label: 'SaaS',
    ids: [
      'button', 'icon-button', 'dropdown', 'tabs', 'pagination', 'breadcrumb', 'menu', 'command-menu',
      'input', 'checkbox', 'select', 'switch', 'radio', 'textarea', 'search-field', 'date-picker', 'form-field', 'combobox',
      'modal', 'alert', 'tooltip', 'toast', 'dialog', 'empty-state', 'drawer', 'spinner',
      'card', 'badge', 'table', 'avatar', 'progress-bar', 'skeleton', 'stat', 'description-list',
      'sidebar', 'page-header',
    ],
  },
}

/** The most common components, by the Popular order */
export const ESSENTIALS_SIZE = 16

/** The sets Build Components offers to start from, for this product type */
export function startingSets(category?: ProductCategory): StartingSet[] {
  const suggested = category ? SUGGESTED[category] : undefined
  const sets: StartingSet[] = []
  if (suggested) {
    const ids = normaliseSelection(suggested.ids)
    sets.push({ id: 'suggested', name: `Suggested for ${suggested.label}`, summary: `${ids.length} picked for ${suggested.label} products, the type chosen in Set up.`, ids })
  }
  sets.push(
    { id: 'essentials', name: 'Essentials', summary: `The ${ESSENTIALS_SIZE} most common, in Popular order.`, ids: CATALOG.slice(0, ESSENTIALS_SIZE).map((c) => c.id) },
    { id: 'all', name: 'Everything', summary: `All ${CATALOG.length} components.`, ids: CATALOG.map((c) => c.id) },
    { id: 'empty', name: 'Start empty', summary: 'Pick them one by one.', ids: [] },
  )
  return sets
}

/** What changed since a starting set, in catalog order */
export function selectionDiff(base: readonly string[], current: readonly string[]): { added: string[]; removed: string[] } {
  const from = new Set(base)
  const to = new Set(current)
  return {
    added: CATALOG.filter((c) => to.has(c.id) && !from.has(c.id)).map((c) => c.id),
    removed: CATALOG.filter((c) => from.has(c.id) && !to.has(c.id)).map((c) => c.id),
  }
}
