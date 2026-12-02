import type { Category, ComponentDef } from './types'
import { BUTTON_DEFS } from './buttons'
import { INPUT_DEFS } from './inputs'
import { NAVIGATION_DEFS } from './navigation'
import { DATA_DISPLAY_DEFS } from './dataDisplay'
import { FEEDBACK_DEFS } from './feedback'

export { CATEGORIES } from './types'
export type { Category, ComponentDef, OptionDef, PlayProps, PreviewProps, PreviewState, PropValue, SizeDef, TokenUsage } from './types'

/** Every component in the studio, in rail order */
export const COMPONENTS: ComponentDef[] = [...BUTTON_DEFS, ...INPUT_DEFS, ...NAVIGATION_DEFS, ...DATA_DISPLAY_DEFS, ...FEEDBACK_DEFS]

export const DEFAULT_COMPONENT_ID = COMPONENTS[0].id

export function findComponent(id: string | null | undefined): ComponentDef | undefined {
  return id ? COMPONENTS.find((c) => c.id === id) : undefined
}

export function componentsIn(category: Category): ComponentDef[] {
  return COMPONENTS.filter((c) => c.category === category)
}

export function categoryName(category: Category): string {
  switch (category) {
    case 'buttons': return 'Buttons'
    case 'inputs': return 'Inputs'
    case 'navigation': return 'Navigation'
    case 'data-display': return 'Data display'
    case 'feedback': return 'Feedback'
  }
}
