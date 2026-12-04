/**
 * Which CSS variables of the library previews (styles/preview.css) each slot of an imported component
 * stands in for. Used to draw approximations and to find the library's own value for a slot.
 */
import type { ComponentSlotKey } from '../../../types/designSystem'

export type VarMap = Partial<Record<ComponentSlotKey, string[]>>

const SURFACE: VarMap = {
  background: ['--ds-color-surface-default'], text: ['--ds-color-text-primary'], border: ['--ds-color-border-default'],
  hover: ['--ds-color-background-muted'], radius: ['--ds-radius-md'], shadow: ['--ds-shadow-sm'],
}
/** Which library variables each slot stands in for, per library component */
export function varsFor(catalogType: string): VarMap {
  switch (catalogType) {
    case 'primary-button': case 'icon-button':
      return { background: ['--ds-color-interactive-primary'], text: ['--ds-color-text-on-primary'], hover: ['--ds-color-interactive-primary-hover'], radius: ['--ds-button-radius'], padding: ['--ds-button-padding-x'], shadow: ['--ds-shadow-xs'] }
    case 'destructive-button':
      return { background: ['--ds-color-feedback-error'], text: ['--ds-color-text-on-error'], hover: ['--ds-color-feedback-error-hover'], radius: ['--ds-button-radius'], padding: ['--ds-button-padding-x'] }
    case 'secondary-button':
      return { background: ['--ds-color-surface-default'], text: ['--ds-color-text-primary'], border: ['--ds-color-border-default'], hover: ['--ds-color-interactive-neutral'], radius: ['--ds-button-radius'], padding: ['--ds-button-padding-x'] }
    case 'tertiary-button':
      return { background: ['--ds-color-interactive-primary-subtle'], text: ['--ds-color-text-link'], hover: ['--ds-color-interactive-primary-subtle-hover'], radius: ['--ds-button-radius'], padding: ['--ds-button-padding-x'] }
    case 'ghost-button':
      return { text: ['--ds-color-text-secondary'], hover: ['--ds-color-interactive-neutral'], radius: ['--ds-button-radius'], padding: ['--ds-button-padding-x'] }
    case 'text-input': case 'search-input': case 'textarea': case 'select': case 'date-input':
      return { ...SURFACE, radius: ['--ds-input-radius'], padding: ['--ds-control-px'], shadow: ['--ds-shadow-xs'] }
    case 'card': return { ...SURFACE, radius: ['--ds-card-radius'], padding: ['--ds-card-padding'], shadow: ['--ds-card-shadow'] }
    case 'table': return { ...SURFACE, radius: ['--ds-table-radius'], padding: ['--ds-spacing-4'] }
    case 'tabs': return { text: ['--ds-color-text-secondary'], border: ['--ds-color-border-default'], hover: ['--ds-color-background-muted'], padding: ['--ds-control-px'] }
    case 'badge': return { background: ['--ds-color-background-muted'], text: ['--ds-color-text-secondary'], radius: ['--ds-badge-radius'] }
    case 'dialog': case 'modal': return { ...SURFACE, radius: ['--ds-dialog-radius'], shadow: ['--ds-dialog-shadow'] }
    case 'dropdown-menu': return { ...SURFACE, radius: ['--ds-menu-radius'], shadow: ['--ds-menu-shadow'] }
    case 'tooltip': return { background: ['--ds-color-background-inverse'], text: ['--ds-color-text-inverse'], radius: ['--ds-tooltip-radius'] }
    default: return SURFACE
  }
}

