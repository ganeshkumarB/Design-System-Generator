import type { DesignSystem } from '../../types/designSystem'
import { contrastLevel, contrastRatio, type ContrastLevel } from '../../engine/color'
import { semanticColor } from '../../engine/resolve'

/** Which token a semantic colour must read against, and the WCAG floor that applies */
export interface Counterpart {
  token: string
  /** 4.5 for text, 3 for UI boundaries and large text, 0 when WCAG sets no requirement (disabled states) */
  min: number
}

const STATUS = ['success', 'warning', 'error', 'info'] as const

/**
 * Pick the partner a token is judged against. Text reads against the canvas,
 * status text against its tinted background, fills against the label on them,
 * borders against the surface they outline (3:1).
 */
export function counterpartFor(name: string): Counterpart {
  const [group, role = ''] = name.split('.')
  if (group === 'text') {
    if (role === 'on-primary') return { token: 'interactive.primary', min: 4.5 }
    if (role === 'on-error') return { token: 'feedback.error', min: 4.5 }
    if (role === 'inverse') return { token: 'background.inverse', min: 4.5 }
    if (role === 'disabled') return { token: 'disabled.bg', min: 0 }
    const status = STATUS.find((s) => s === role)
    if (status) return { token: `feedback.${status}-bg`, min: 4.5 }
    return { token: 'background.canvas', min: 4.5 }
  }
  if (group === 'interactive' && role.startsWith('primary') && !role.includes('subtle')) return { token: 'text.on-primary', min: 4.5 }
  if (group === 'interactive' && role.includes('subtle')) return { token: 'text.link', min: 4.5 }
  // Neutral hover and pressed fills sit under their own label; the fill itself is not a boundary (no 1.4.11 floor)
  if (group === 'interactive' && role.startsWith('neutral')) return { token: 'surface.default', min: 0 }
  if (group === 'feedback') {
    const status = STATUS.find((s) => role.startsWith(s))
    if (status && role.endsWith('-bg')) return { token: `text.${status}`, min: 4.5 }
    // Alert borders are decorative tint on an already-tinted surface; the icon and text carry the meaning
    if (status && role.endsWith('-border')) return { token: `feedback.${status}-bg`, min: 0 }
    if (role === 'error-hover' || role === 'error') return { token: 'text.on-error', min: 4.5 }
    return { token: 'surface.default', min: 3 }
  }
  // Only boundaries that identify a control need 3:1 (WCAG 1.4.11); dividers, card edges and inverse-panel borders are decorative
  if (group === 'border') return { token: role === 'inverse' ? 'background.inverse' : 'surface.default', min: role === 'strong' ? 3 : 0 }
  if (group === 'focus') return { token: role === 'ring' ? 'background.canvas' : 'focus.ring', min: 3 }
  // WCAG 1.4.3 exempts inactive controls; the pair is shown for information only
  if (group === 'disabled') return { token: role === 'text' ? 'disabled.bg' : 'surface.default', min: 0 }
  if (group === 'background') return { token: role === 'inverse' ? 'text.inverse' : 'text.primary', min: 4.5 }
  if (group === 'surface') return { token: 'text.primary', min: 4.5 }
  return { token: 'surface.default', min: 3 }
}

export interface AuditPair {
  id: string
  label: string
  a: string
  b: string
  min: number
}

/** The pairs the Theme Builder audits. Order is the order chips appear in. */
export const AUDIT_PAIRS: AuditPair[] = [
  { id: 'text-primary', label: 'Body text', a: 'text.primary', b: 'background.canvas', min: 4.5 },
  { id: 'text-secondary', label: 'Secondary text', a: 'text.secondary', b: 'background.canvas', min: 4.5 },
  { id: 'text-tertiary', label: 'Tertiary text', a: 'text.tertiary', b: 'background.canvas', min: 4.5 },
  { id: 'text-link', label: 'Links', a: 'text.link', b: 'background.canvas', min: 4.5 },
  { id: 'primary-fill', label: 'Primary button', a: 'interactive.primary', b: 'text.on-primary', min: 4.5 },
  { id: 'error-fill', label: 'Destructive button', a: 'feedback.error', b: 'text.on-error', min: 4.5 },
  { id: 'error', label: 'Error text', a: 'text.error', b: 'feedback.error-bg', min: 4.5 },
  { id: 'success', label: 'Success text', a: 'text.success', b: 'feedback.success-bg', min: 4.5 },
  { id: 'warning', label: 'Warning text', a: 'text.warning', b: 'feedback.warning-bg', min: 4.5 },
  { id: 'info', label: 'Info text', a: 'text.info', b: 'feedback.info-bg', min: 4.5 },
  { id: 'border', label: 'Input border (strong)', a: 'border.strong', b: 'surface.default', min: 3 },
]

export interface AuditResult extends AuditPair {
  ratio: number
  level: ContrastLevel
  passes: boolean
  hexA: string
  hexB: string
}

export function auditTheme(ds: DesignSystem, themeId: string): AuditResult[] {
  return AUDIT_PAIRS.map((p) => {
    const hexA = semanticColor(ds, p.a, themeId)
    const hexB = semanticColor(ds, p.b, themeId)
    const ratio = safeRatio(hexA, hexB)
    return { ...p, ratio, level: contrastLevel(ratio), passes: ratio >= p.min, hexA, hexB }
  })
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

/** Keywords such as `transparent` cannot be measured; report 1:1 so they surface as a fail rather than crash */
export function safeRatio(a: string, b: string): number {
  if (!HEX.test(a) || !HEX.test(b)) return 1
  return contrastRatio(a, b)
}

export const formatRatio = (ratio: number) => `${ratio.toFixed(2)}:1`

/** Badge tone for a ratio against a floor: pass at the floor, best-effort otherwise */
export function ratioTone(ratio: number, min: number): 'success' | 'warning' | 'danger' | 'neutral' {
  if (min === 0) return 'neutral'
  if (ratio >= min) return 'success'
  if (ratio >= 3) return 'warning'
  return 'danger'
}

export function ratioLabel(ratio: number, min: number): string {
  if (min === 0) return 'No minimum'
  if (min <= 3) return ratio >= 3 ? 'Pass 3:1' : 'Fail 3:1'
  return contrastLevel(ratio)
}
