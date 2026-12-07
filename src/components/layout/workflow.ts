import type { RouteId } from '../../hooks/useHashRoute'

/**
 * The seven stages of building a design system, and the pages that belong to each. A step opens
 * its first page. The stepper shows where the user is; it does not claim a stage is finished,
 * because nothing in the app records that.
 */
export const WORKFLOW: { id: string; label: string; routes: RouteId[] }[] = [
  { id: 'setup', label: 'Set Up', routes: ['generate', 'templates', 'analyze-web', 'analyze-image', 'analyses', 'analysis', 'extracted', 'project'] },
  { id: 'foundations', label: 'Define Foundations', routes: ['colors', 'typography', 'spacing'] },
  { id: 'tokens', label: 'Manage Tokens', routes: ['tokens'] },
  { id: 'components', label: 'Build Components', routes: ['components', 'cg-gallery', 'cg-builder', 'cg-library', 'cg-composition', 'cg-export', 'playground'] },
  { id: 'theming', label: 'Theming', routes: ['themes'] },
  { id: 'document', label: 'Preview & Document', routes: ['guidelines', 'accessibility', 'intelligence'] },
  { id: 'export', label: 'Export', routes: ['handoff', 'code-studio', 'css', 'json', 'tailwind', 'code', 'docs'] },
]

export const stageOf = (route: RouteId) => WORKFLOW.findIndex((s) => s.routes.includes(route))
