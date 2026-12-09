import type { LucideIcon } from 'lucide-react'
import { Accessibility, BookOpen, Blocks, Braces, Code2, LayoutDashboard, Palette, PenTool, Ruler, Type } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { navTarget } from './navigation'

/**
 * The app has three modes. Generate is a one-time flow started from Home, so it has no sidebar
 * entry. Refine and Ship share one flat sidebar of ten items. An item can own more than one page;
 * those pages show as tabs at the top of the item, so the sidebar never lists pages under pages and
 * exactly one item is current at a time.
 */
export interface SidebarTab {
  route: RouteId
  label: string
  /** Name used in Back and Next links when the tab label alone is unclear */
  step?: string
  /** Not on the Back / Next path (sandboxes and deeper views) */
  optional?: boolean
}
export interface SidebarItem {
  id: string
  label: string
  icon: LucideIcon
  /** The item's pages, entry page first. More than one shows as tabs. */
  tabs: SidebarTab[]
  /** Shows the open issues count */
  issues?: boolean
}
export interface Mode { id: 'refine' | 'ship'; label: string; items: SidebarItem[] }

const one = (route: RouteId, label: string): SidebarTab[] => [{ route, label }]

export const MODES: Mode[] = [
  {
    id: 'refine',
    label: 'Refine',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard, tabs: one('overview', 'Overview') },
      { id: 'colours', label: 'Colours & themes', icon: Palette, tabs: [{ route: 'colors', label: 'Colours' }, { route: 'themes', label: 'Themes' }] },
      { id: 'typography', label: 'Typography', icon: Type, tabs: one('typography', 'Typography') },
      { id: 'spacing', label: 'Spacing & layout', icon: Ruler, tabs: one('spacing', 'Spacing & layout') },
      { id: 'tokens', label: 'Tokens', icon: Braces, tabs: one('tokens', 'Tokens') },
      { id: 'components', label: 'Components', icon: Blocks, tabs: [{ route: 'components', label: 'Choose', step: 'Choose components' }, { route: 'cg-gallery', label: 'Style', step: 'Style components' }, { route: 'playground', label: 'Playground', optional: true }] },
      { id: 'quality', label: 'Quality', icon: Accessibility, issues: true, tabs: [{ route: 'accessibility', label: 'Accessibility' }, { route: 'intelligence', label: 'Audit', optional: true }] },
    ],
  },
  {
    id: 'ship',
    label: 'Ship',
    items: [
      { id: 'figma', label: 'Figma', icon: PenTool, tabs: one('figma-export', 'Figma') },
      { id: 'code', label: 'Code', icon: Code2, tabs: one('handoff', 'Code') },
      { id: 'docs', label: 'Docs', icon: BookOpen, tabs: one('guidelines', 'Docs') },
    ],
  },
]

export const SIDEBAR_ITEMS = MODES.flatMap((m) => m.items)

/** Every page of Refine and Ship in order, for Back and Next */
const PATH: SidebarTab[] = SIDEBAR_ITEMS.flatMap((i) => i.tabs)

/** The next or previous page on the path, skipping optional pages. Optional pages still have a Back and Next. */
export function stepFrom(route: RouteId, dir: 1 | -1): SidebarTab | undefined {
  const id = navTarget(route)
  let i = PATH.findIndex((t) => t.route === id)
  if (i < 0) return undefined
  for (i += dir; i >= 0 && i < PATH.length; i += dir) if (!PATH[i].optional) return PATH[i]
  return undefined
}
export const stepLabel = (t: SidebarTab) => t.step ?? t.label

/** Pages about the workspace rather than the system being built */
export const WORKSPACE_ROUTES: RouteId[] = ['home']
/** Settings live at the foot of the sidebar, apart from the work */
export const SETTINGS_ROUTES: RouteId[] = ['project', 'settings']

/** The sidebar item a route belongs to, if any (Generate and workspace pages have none) */
export const itemOf = (route: RouteId): SidebarItem | undefined => {
  const id = navTarget(route)
  return SIDEBAR_ITEMS.find((i) => i.tabs.some((t) => t.route === id))
}

/** Last tab visited in each item for this tab, so an item returns to where the user was */
const lastTab = new Map<string, RouteId>()
export function rememberStep(route: RouteId) {
  const item = itemOf(route)
  if (item) lastTab.set(item.id, navTarget(route))
}
export const itemEntry = (item: SidebarItem): RouteId => lastTab.get(item.id) ?? item.tabs[0].route
