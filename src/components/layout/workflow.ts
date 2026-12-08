import type { RouteId } from '../../hooks/useHashRoute'
import { NAV_ITEMS, navItem, navTarget, type NavItem } from './navigation'

/**
 * The seven steps of building a design system, and the pages that belong to each. The sidebar lists them in this
 * order and opens the current one. Nothing in the app records that a step is finished, so nothing claims it is.
 */
export const WORKFLOW: { id: string; label: string; routes: RouteId[] }[] = [
  { id: 'setup', label: 'Set up', routes: ['generate', 'templates', 'analyze-web', 'analyze-image', 'analyses', 'analysis', 'extracted'] },
  { id: 'foundations', label: 'Foundations', routes: ['colors', 'typography', 'spacing'] },
  { id: 'tokens', label: 'Tokens', routes: ['tokens'] },
  // Playground sits beside Build Components, before the generator's own section
  { id: 'components', label: 'Components', routes: ['components', 'playground', 'cg-gallery', 'cg-builder', 'cg-library', 'cg-composition', 'cg-export'] },
  { id: 'theming', label: 'Themes', routes: ['themes'] },
  { id: 'document', label: 'Review & document', routes: ['guidelines', 'accessibility', 'intelligence'] },
  { id: 'export', label: 'Export', routes: ['handoff', 'code-studio', 'css', 'json', 'tailwind', 'code', 'docs'] },
]

/** Pages about the workspace rather than one step of the build */
export const WORKSPACE_ROUTES: RouteId[] = ['home', 'overview', 'activity', 'systems']
/** Settings live at the foot of the sidebar, apart from the work */
export const SETTINGS_ROUTES: RouteId[] = ['project', 'settings']

/** Index of the step a route belongs to, or -1 for workspace and settings pages */
export const stageOf = (route: RouteId) => WORKFLOW.findIndex((s) => s.routes.includes(navTarget(route)))

/** A step's pages that have a sidebar entry (results pages such as one analysis do not) */
export const stepPages = (i: number): NavItem[] => WORKFLOW[i].routes.filter((r) => NAV_ITEMS.some((n) => n.id === r)).map(navItem)

/** Last page visited in each step for this tab, so a step returns to where the user was */
const lastInStep = new Map<string, RouteId>()
export function rememberStep(route: RouteId) {
  const i = stageOf(route)
  if (i >= 0) lastInStep.set(WORKFLOW[i].id, navTarget(route))
}
export const stepEntry = (i: number): RouteId => lastInStep.get(WORKFLOW[i].id) ?? stepPages(i)[0].id
