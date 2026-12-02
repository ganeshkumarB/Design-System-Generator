/**
 * Machine-applicable fixes. `applyFix` is pure: it returns a new system and
 * never mutates its input. Each fix touches exactly one value.
 */
import type { DesignSystem } from '../../types/designSystem'
import { resolveTokenValue } from '../../engine/resolve'
import type { Fix } from '../types/audit.types'

export function applyFix(ds: DesignSystem, fix: Fix): DesignSystem {
  switch (fix.kind) {
    case 'set-semantic':
      return { ...ds, themes: ds.themes.map((t) => (t.id === fix.themeId ? { ...t, semantic: { ...t.semantic, [fix.token]: fix.to } } : t)) }
    case 'set-shade':
      return { ...ds, colors: ds.colors.map((f) => (f.id === fix.familyId ? { ...f, scale: { ...f.scale, [fix.shade]: fix.to } } : f)) }
    case 'set-type-style':
      return { ...ds, typography: { ...ds.typography, styles: ds.typography.styles.map((s) => (s.id === fix.styleId ? { ...s, [fix.prop]: fix.to } : s)) } }
    case 'set-spacing':
      return { ...ds, spacing: ds.spacing.map((s) => (s.id === fix.id ? { ...s, value: fix.to } : s)) }
    case 'remove-spacing':
      return { ...ds, spacing: ds.spacing.filter((s) => s.id !== fix.id) }
    case 'set-radius':
      return { ...ds, radius: ds.radius.map((r) => (r.id === fix.id ? { ...r, value: fix.to } : r)) }
    case 'set-shadow':
      return { ...ds, shadows: ds.shadows.map((s) => (s.id === fix.id ? { ...s, value: fix.to } : s)) }
    case 'set-component-token':
      return { ...ds, componentTokens: ds.componentTokens.map((c) => (c.id === fix.id ? { ...c, value: fix.to } : c)) }
    case 'set-custom-token':
      return { ...ds, customTokens: ds.customTokens.map((c) => (c.id === fix.id ? { ...c, value: fix.to } : c)) }
    case 'remove-custom-token':
      return { ...ds, customTokens: ds.customTokens.filter((c) => c.id !== fix.id) }
  }
}

/** One-line human description of what the fix will change */
export function describeFix(fix: Fix): string {
  switch (fix.kind) {
    case 'set-semantic': return `Set ${fix.token} to ${fix.to} (was ${fix.from}) in the ${fix.themeId} theme`
    case 'set-shade': return `Set ${fix.familyId}.${fix.shade} to ${fix.to} (was ${fix.from})`
    case 'set-type-style': return `Set ${fix.styleId} ${fix.prop} to ${fix.to} (was ${fix.from})`
    case 'set-spacing': return `Set spacing ${fix.id} to ${fix.to}px (was ${fix.from}px)`
    case 'remove-spacing': return `Remove spacing ${fix.id} (${fix.value}px)`
    case 'set-radius': return `Set radius ${fix.id} to ${fix.to}px (was ${fix.from}px)`
    case 'set-shadow': return `Set shadow ${fix.id} to ${fix.to}`
    case 'set-component-token': return `Set ${fix.id} to ${fix.to} (was ${fix.from})`
    case 'set-custom-token': return `Set ${fix.id} to ${fix.to} (was ${fix.from})`
    case 'remove-custom-token': return `Remove custom token ${fix.name}`
  }
}

export interface FixPreview {
  current: string
  proposed: string
  /** Resolved CSS values when the raw values are references */
  currentResolved?: string
  proposedResolved?: string
}

/** Before/after values for the UI, with resolved colours for semantic fixes */
export function fixPreview(ds: DesignSystem, fix: Fix): FixPreview {
  switch (fix.kind) {
    case 'set-semantic':
      return { current: fix.from, proposed: fix.to, currentResolved: resolveTokenValue(fix.from, ds.colors), proposedResolved: resolveTokenValue(fix.to, ds.colors) }
    case 'set-shade':
    case 'set-shadow':
    case 'set-component-token':
    case 'set-custom-token':
      return { current: fix.from, proposed: fix.to }
    case 'set-type-style':
      return fix.prop === 'fontSize' ? { current: `${fix.from}px`, proposed: `${fix.to}px` } : { current: String(fix.from), proposed: String(fix.to) }
    case 'set-spacing':
    case 'set-radius':
      return { current: `${fix.from}px`, proposed: `${fix.to}px` }
    case 'remove-spacing':
      return { current: `${fix.value}px`, proposed: '(removed)' }
    case 'remove-custom-token':
      return { current: ds.customTokens.find((c) => c.id === fix.id)?.value ?? fix.name, proposed: '(removed)' }
  }
}
