/**
 * Local accessibility checks for the colour layer of a design system: WCAG 2.2
 * contrast for text, large text and UI boundaries in every theme, focus-ring and
 * disabled-state checks, and warnings where status colours are too alike to be
 * told apart. Colour checks are necessary, not sufficient: the report says so.
 */
import type { DesignSystem, Theme } from '../types/designSystem'
import { contrastRatio, firstShadeMeeting, hexToOklch } from './color'
import { parseReference, resolveTokenValue } from './resolve'
import { componentCatalog } from './componentCatalog'

export type A11yStatus = 'pass' | 'warn' | 'fail'
export type A11yKind = 'text' | 'large-text' | 'ui' | 'focus' | 'disabled' | 'semantic'

export interface A11ySuggestion {
  /** Semantic token to change */
  token: string
  /** New raw value, e.g. `neutral.700` */
  value: string
  resolved: string
  ratio: number
}

export interface A11yCheck {
  id: string
  kind: A11yKind
  label: string
  themeId: string
  fgToken: string
  bgToken: string
  fg: string
  bg: string
  /** Contrast ratio, or null for hue-distance checks */
  ratio: number | null
  required: number
  status: A11yStatus
  note: string
  suggestion?: A11ySuggestion
}

export interface ThemeA11y {
  themeId: string
  themeName: string
  mode: 'light' | 'dark'
  checks: A11yCheck[]
  counts: Record<A11yStatus, number>
}

export interface ComponentA11yWarning { componentId: string; componentName: string; issue: string }

export interface A11yReport {
  target: 'aa' | 'aaa'
  textMinimum: number
  themes: ThemeA11y[]
  components: ComponentA11yWarning[]
  counts: Record<A11yStatus, number>
  generatedAt: string
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i
const ratioOf = (a: string, b: string) => (HEX.test(a) && HEX.test(b) ? contrastRatio(a, b) : null)
const round = (n: number) => Math.round(n * 100) / 100

const TEXT_TOKENS = ['text.primary', 'text.secondary', 'text.tertiary', 'text.link']
const SURFACES = ['background.canvas', 'surface.default', 'surface.raised', 'background.subtle', 'background.muted']
const STATUS = ['success', 'warning', 'error', 'info'] as const

function hueDistance(a: string, b: string): number | null {
  if (!HEX.test(a) || !HEX.test(b)) return null
  const A = hexToOklch(a), B = hexToOklch(b)
  if (A.c < 0.03 || B.c < 0.03) return null
  const d = Math.abs(A.h - B.h) % 360
  return d > 180 ? 360 - d : d
}

/** Suggest the closest shade of the foreground token's family that meets `min` against `bg` */
function suggestShade(ds: DesignSystem, theme: Theme, fgToken: string, bg: string, min: number): A11ySuggestion | undefined {
  const raw = theme.semantic[fgToken]
  const ref = raw ? parseReference(raw) : null
  if (!ref) return undefined
  const family = ds.colors.find((c) => c.id === ref.family)
  if (!family) return undefined
  const dir = contrastRatio('#000000', bg) > contrastRatio('#ffffff', bg) ? 'light' : 'dark'
  const shade = firstShadeMeeting(family.scale, bg, min, dir)
  const hex = family.scale[shade]
  const ratio = contrastRatio(hex, bg)
  if (ratio < min || `${family.id}.${shade}` === raw) return undefined
  return { token: fgToken, value: `${family.id}.${shade}`, resolved: hex, ratio: round(ratio) }
}

export function auditAccessibility(ds: DesignSystem): A11yReport {
  const textMin = ds.input.accessibility === 'aaa' ? 7 : 4.5
  const themes = ds.themes.map((theme) => auditTheme(ds, theme, textMin))
  const counts: Record<A11yStatus, number> = { pass: 0, warn: 0, fail: 0 }
  for (const t of themes) for (const k of ['pass', 'warn', 'fail'] as const) counts[k] += t.counts[k]
  const components: ComponentA11yWarning[] = []
  for (const c of componentCatalog()) {
    const interactive = ['Buttons', 'Inputs', 'Navigation'].includes(c.category)
    if (!interactive) continue
    if (!c.states.includes('Focus')) components.push({ componentId: c.id, componentName: c.name, issue: 'No focus state is defined for review in the studio.' })
    if (!c.states.includes('Disabled')) components.push({ componentId: c.id, componentName: c.name, issue: 'No disabled state is defined for review in the studio.' })
    if (!c.tokens.includes('focus.ring')) components.push({ componentId: c.id, componentName: c.name, issue: 'Does not declare focus.ring among the tokens it reads.' })
  }
  return { target: ds.input.accessibility, textMinimum: textMin, themes, components, counts, generatedAt: new Date().toISOString() }
}

function auditTheme(ds: DesignSystem, theme: Theme, textMin: number): ThemeA11y {
  const checks: A11yCheck[] = []
  const color = (token: string) => (theme.semantic[token] === undefined ? null : resolveTokenValue(theme.semantic[token], ds.colors))
  let n = 0
  const push = (c: Omit<A11yCheck, 'id' | 'themeId'>) => checks.push({ ...c, id: `${theme.id}-${n++}`, themeId: theme.id })

  const textStatus = (ratio: number | null, min: number): { status: A11yStatus; note: string } => {
    if (ratio === null) return { status: 'warn', note: 'One side is not a measurable colour (keyword or alpha), so the ratio cannot be computed.' }
    if (ratio >= min) return { status: 'pass', note: ratio >= 7 ? 'Meets AAA.' : `Meets ${min === 7 ? 'AAA' : 'AA'} for normal text.` }
    if (ratio >= 3) return { status: 'warn', note: `Below ${min}:1 for normal text; acceptable only for large text (24px, or 19px bold).` }
    return { status: 'fail', note: 'Below 3:1: fails for text of any size.' }
  }
  const uiStatus = (ratio: number | null, min: number, exempt = false): { status: A11yStatus; note: string } => {
    if (ratio === null) return { status: 'warn', note: 'Not a measurable colour pair.' }
    if (ratio >= min) return { status: 'pass', note: `Meets ${min}:1 for non-text contrast (1.4.11).` }
    if (exempt) return { status: 'warn', note: 'Exempt from WCAG, but low contrast makes the element hard to perceive.' }
    return { status: 'fail', note: `Below ${min}:1 for non-text contrast (1.4.11).` }
  }

  // Text on surfaces
  for (const fgToken of TEXT_TOKENS) for (const bgToken of SURFACES) {
    const fg = color(fgToken), bg = color(bgToken)
    if (fg === null || bg === null) continue
    const ratio = ratioOf(fg, bg)
    const { status, note } = textStatus(ratio, textMin)
    push({ kind: 'text', label: `${fgToken} on ${bgToken}`, fgToken, bgToken, fg, bg, ratio: ratio === null ? null : round(ratio), required: textMin, status, note, suggestion: status !== 'pass' ? suggestShade(ds, theme, fgToken, bg, textMin) : undefined })
  }
  // Large text view of the primary pairs on the canvas
  for (const fgToken of TEXT_TOKENS) {
    const fg = color(fgToken), bg = color('background.canvas')
    if (fg === null || bg === null) continue
    const ratio = ratioOf(fg, bg)
    const { status, note } = uiStatus(ratio, 3)
    push({ kind: 'large-text', label: `${fgToken} as large text on background.canvas`, fgToken, bgToken: 'background.canvas', fg, bg, ratio: ratio === null ? null : round(ratio), required: 3, status, note: status === 'pass' ? 'Meets 3:1 for large text (24px, or 19px bold).' : note })
  }
  // Inverse and on-fill labels
  const pairs: Array<[string, string, string]> = [
    ['text.inverse', 'background.inverse', 'Tooltip and dark-panel text'],
    ['text.on-primary', 'interactive.primary', 'Primary button label'],
    ['text.on-primary', 'interactive.primary-hover', 'Primary button label on hover'],
    ['text.on-primary', 'interactive.primary-active', 'Primary button label when pressed'],
    ...STATUS.map((s): [string, string, string] => [`text.${s}`, `feedback.${s}-bg`, `${s[0].toUpperCase()}${s.slice(1)} badge and alert text`]),
  ]
  for (const [fgToken, bgToken, label] of pairs) {
    const fg = color(fgToken), bg = color(bgToken)
    if (fg === null || bg === null) continue
    const ratio = ratioOf(fg, bg)
    const { status, note } = textStatus(ratio, textMin)
    const suggestion = status !== 'pass' ? (fgToken === 'text.on-primary' ? suggestFill(ds, theme, bgToken, fg, textMin) : suggestShade(ds, theme, fgToken, bg, textMin)) : undefined
    push({ kind: 'text', label, fgToken, bgToken, fg, bg, ratio: ratio === null ? null : round(ratio), required: textMin, status, note, suggestion })
  }
  // Destructive button label
  for (const bgToken of ['feedback.error', 'feedback.error-hover']) {
    const onError = color('text.on-error') ?? color('text.on-primary')
    const err = color(bgToken)
    if (err === null || onError === null) continue
    const ratio = ratioOf(onError, err)
    const { status, note } = textStatus(ratio, textMin)
    push({ kind: 'text', label: `text.on-error on ${bgToken}`, fgToken: 'text.on-error', bgToken, fg: onError, bg: err, ratio: ratio === null ? null : round(ratio), required: textMin, status, note: `${note} Destructive button label.`, suggestion: status !== 'pass' ? suggestFill(ds, theme, bgToken, onError, textMin) : undefined })
  }

  // UI boundaries
  const ui: Array<[string, string, string, boolean]> = [
    ['border.strong', 'surface.default', 'Input and control borders', false],
    ['border.default', 'surface.default', 'Card and divider borders (decorative, exempt)', true],
    ['interactive.primary', 'background.canvas', 'Primary button against the canvas', false],
    ['interactive.primary', 'surface.default', 'Primary button on a card', false],
    ...STATUS.map((s): [string, string, string, boolean] => [`feedback.${s}`, `feedback.${s}-bg`, `${s[0].toUpperCase()}${s.slice(1)} icon on its background`, false]),
  ]
  for (const [fgToken, bgToken, label, exempt] of ui) {
    const fg = color(fgToken), bg = color(bgToken)
    if (fg === null || bg === null) continue
    const ratio = ratioOf(fg, bg)
    const { status, note } = uiStatus(ratio, 3, exempt)
    push({ kind: 'ui', label, fgToken, bgToken, fg, bg, ratio: ratio === null ? null : round(ratio), required: 3, status, note, suggestion: status === 'fail' ? suggestShade(ds, theme, fgToken, bg, 3) : undefined })
  }

  // Focus ring
  const ring = color('focus.ring'), offset = color('focus.ring-offset')
  for (const bgToken of ['background.canvas', 'surface.default', 'interactive.primary']) {
    const bg = color(bgToken)
    if (ring === null || bg === null) continue
    const ratio = ratioOf(ring, bg)
    const { status, note } = uiStatus(ratio, 3)
    push({ kind: 'focus', label: `focus.ring on ${bgToken}`, fgToken: 'focus.ring', bgToken, fg: ring, bg, ratio: ratio === null ? null : round(ratio), required: 3, status, note: status === 'pass' ? 'Focus indicator is visible against this surface (2.4.11, 2.4.13).' : `${note} A focus ring that disappears on this surface leaves keyboard users lost.`, suggestion: status === 'fail' ? suggestShade(ds, theme, 'focus.ring', bg, 3) : undefined })
  }
  if (ring !== null && offset !== null) {
    const same = ring.toLowerCase() === offset.toLowerCase()
    push({ kind: 'focus', label: 'focus.ring differs from focus.ring-offset', fgToken: 'focus.ring', bgToken: 'focus.ring-offset', fg: ring, bg: offset, ratio: ratioOf(ring, offset) === null ? null : round(ratioOf(ring, offset)!), required: 1.5, status: same ? 'fail' : 'pass', note: same ? 'Ring and offset are identical, so the two-layer focus indicator collapses into one.' : 'Ring and offset are distinct, so the indicator shows on any fill.' })
  }

  // Disabled (exempt from 1.4.3; still reported)
  const dText = color('disabled.text'), dBg = color('disabled.bg')
  if (dText !== null && dBg !== null) {
    const ratio = ratioOf(dText, dBg)
    const status: A11yStatus = ratio === null ? 'warn' : ratio >= 3 ? 'pass' : 'warn'
    push({ kind: 'disabled', label: 'disabled.text on disabled.bg', fgToken: 'disabled.text', bgToken: 'disabled.bg', fg: dText, bg: dBg, ratio: ratio === null ? null : round(ratio), required: 3, status, note: status === 'pass' ? 'Disabled text stays readable (WCAG exempts it, but users still need to read it).' : 'Below 3:1. WCAG 1.4.3 exempts inactive controls, yet labels this faint are unreadable for many; 3:1 is the recommended floor.' })
  }

  // Semantic: status colours should not rely on hue alone, but hues should still be distinct
  const statusHex = Object.fromEntries(STATUS.map((s) => [s, color(`feedback.${s}`)])) as Record<(typeof STATUS)[number], string | null>
  for (let i = 0; i < STATUS.length; i++) for (let j = i + 1; j < STATUS.length; j++) {
    const a = STATUS[i], b = STATUS[j]
    const ha = statusHex[a], hb = statusHex[b]
    if (!ha || !hb) continue
    const dist = hueDistance(ha, hb)
    if (dist === null) continue
    if (dist < 30) push({ kind: 'semantic', label: `feedback.${a} and feedback.${b} hues ${Math.round(dist)}° apart`, fgToken: `feedback.${a}`, bgToken: `feedback.${b}`, fg: ha, bg: hb, ratio: null, required: 30, status: dist < 15 ? 'fail' : 'warn', note: 'Status colours this close are indistinguishable for many users. Always pair status with an icon or label; consider moving one hue.' })
  }
  const primary = color('interactive.primary')
  if (primary && statusHex.error) {
    const dist = hueDistance(primary, statusHex.error)
    if (dist !== null && dist < 20) push({ kind: 'semantic', label: `interactive.primary and feedback.error hues ${Math.round(dist)}° apart`, fgToken: 'interactive.primary', bgToken: 'feedback.error', fg: primary, bg: statusHex.error, ratio: null, required: 20, status: 'warn', note: 'Primary and destructive actions could be confused by colour; rely on labels and position.' })
  }
  const hover = color('interactive.primary-hover')
  if (primary && hover && primary.toLowerCase() === hover.toLowerCase()) push({ kind: 'semantic', label: 'interactive.primary-hover equals interactive.primary', fgToken: 'interactive.primary-hover', bgToken: 'interactive.primary', fg: hover, bg: primary, ratio: null, required: 0, status: 'warn', note: 'Hover gives no visual feedback. Map the hover token one shade away.' })

  const counts: Record<A11yStatus, number> = { pass: 0, warn: 0, fail: 0 }
  for (const c of checks) counts[c.status]++
  return { themeId: theme.id, themeName: theme.name, mode: theme.mode, checks, counts }
}

/** For label-on-fill failures, move the fill instead of the label */
function suggestFill(ds: DesignSystem, theme: Theme, fillToken: string, label: string, min: number): A11ySuggestion | undefined {
  const raw = theme.semantic[fillToken]
  const ref = raw ? parseReference(raw) : null
  if (!ref) return undefined
  const family = ds.colors.find((c) => c.id === ref.family)
  if (!family) return undefined
  const dir = contrastRatio(label, '#000000') > contrastRatio(label, '#ffffff') ? 'dark' : 'light'
  const shade = firstShadeMeeting(family.scale, label, min, dir)
  const hex = family.scale[shade]
  const ratio = contrastRatio(hex, label)
  if (ratio < min || `${family.id}.${shade}` === raw) return undefined
  return { token: fillToken, value: `${family.id}.${shade}`, resolved: hex, ratio: round(ratio) }
}

/** Markdown summary of the report for sharing */
export function a11yReportMarkdown(ds: DesignSystem, report: A11yReport): string {
  const lines = [`# Accessibility audit · ${ds.name}`, '', `Target WCAG 2.2 ${report.target.toUpperCase()} · text minimum ${report.textMinimum}:1 · generated ${new Date(report.generatedAt).toLocaleString()}`, '', `**${report.counts.pass} pass · ${report.counts.warn} warnings · ${report.counts.fail} fail** across ${report.themes.length} themes.`, '', '> Colour contrast is one requirement among many. This report says nothing about keyboard operability, semantics, motion or content, so it is not a statement of WCAG compliance.', '']
  for (const t of report.themes) {
    lines.push(`## ${t.themeName} (${t.mode})`, '', `${t.counts.pass} pass · ${t.counts.warn} warn · ${t.counts.fail} fail`, '', '| Status | Check | Ratio | Required | Note |', '|---|---|---|---|---|')
    for (const c of t.checks) lines.push(`| ${c.status.toUpperCase()} | ${c.label} | ${c.ratio === null ? '—' : `${c.ratio}:1`} | ${c.required ? `${c.required}:1` : '—'} | ${c.note}${c.suggestion ? ` Suggest \`${c.suggestion.token}\` → \`${c.suggestion.value}\` (${c.suggestion.ratio}:1).` : ''} |`)
    lines.push('')
  }
  if (report.components.length) {
    lines.push('## Component state coverage', '', ...report.components.map((c) => `- **${c.componentName}**: ${c.issue}`), '')
  }
  return lines.join('\n')
}
