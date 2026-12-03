/**
 * Governance rules: the standards product code is checked against. Defaults come from the approved
 * design system, so a fresh workspace checks the product against its own system; every list can be
 * edited, and every rule turned off or made a warning.
 */
import type { DesignSystem, Theme } from '../types/designSystem'
import { flattenTokens } from '../engine/resolve'
import { componentCatalog } from '../engine/componentCatalog'
import { parseColour, primaryFamily } from './values'

export type RuleId = 'colors' | 'spacing' | 'radius' | 'typography' | 'shadows' | 'buttonVariants' | 'naming'
export type Severity = 'error' | 'warning'

interface RuleBase { enabled: boolean; severity: Severity }

export interface GovernanceRules {
  $format: 'dsg-governance-rules'
  version: 1
  /** Design system the defaults were taken from */
  systemId: string
  updatedAt: string
  /** px per rem when reading rem values */
  remBase: number
  colors: RuleBase & { values: string[] }
  spacing: RuleBase & { values: number[] }
  radius: RuleBase & { values: number[] }
  typography: RuleBase & { fontSizes: number[]; fontWeights: number[]; fontFamilies: string[] }
  shadows: RuleBase & { values: string[] }
  buttonVariants: RuleBase & { variants: string[]; sizes: string[] }
  naming: RuleBase & {
    /** `pascal` requires PascalCase component names; `custom` uses `pattern` */
    style: 'pascal' | 'custom'
    pattern: string
    /** Words a component name must not contain, e.g. `New`, `Old`, `Copy`, `Temp` */
    bannedWords: string[]
  }
}

export const RULE_LABEL: Record<RuleId, string> = {
  colors: 'Approved colour palette',
  spacing: 'Approved spacing scale',
  radius: 'Approved radius values',
  typography: 'Approved typography',
  shadows: 'Approved shadows',
  buttonVariants: 'Approved button variants',
  naming: 'Component naming convention',
}

export const RULE_HELP: Record<RuleId, string> = {
  colors: 'Colours in color, background, border, ring and outline declarations must be one of these, or a token.',
  spacing: 'Padding, margin and gap must be one of these values in px, or a token. 0 and auto are always allowed.',
  radius: 'Border radius must be one of these values in px, or a token. 9999 stands for a pill.',
  typography: 'Font sizes in px, weights and family names components may use.',
  shadows: 'Box shadows must match one of these, compared with lengths in px and colours as hex.',
  buttonVariants: 'Values a button component\'s variant and size props may take.',
  naming: 'How component names must be written.',
}

const uniqNum = (xs: number[]): number[] => [...new Set(xs.filter((n) => Number.isFinite(n)).map((n) => Math.round(n * 100) / 100))].sort((a, b) => a - b)
const uniq = (xs: string[]): string[] => [...new Set(xs.map((x) => x.trim()).filter(Boolean))]

/** Rules taken from a design system: its palette (scales and the theme's semantic colours), spacing, radius, type scale, shadows and button variants */
export function rulesFromSystem(ds: DesignSystem, theme: Theme): GovernanceRules {
  const colours: string[] = []
  for (const t of flattenTokens(ds, theme)) if (t.type === 'color') { const c = parseColour(t.resolved); if (c) colours.push(c.hex) }
  for (const th of ds.themes) for (const t of flattenTokens(ds, th)) if (t.type === 'color' && t.group.startsWith('Semantic')) { const c = parseColour(t.resolved); if (c) colours.push(c.hex) }
  const button = componentCatalog().find((c) => c.id === 'button')
  const lower = (xs: string[]) => xs.map((x) => x.toLowerCase().replace(/\s+/g, '-'))
  return {
    $format: 'dsg-governance-rules',
    version: 1,
    systemId: ds.id,
    updatedAt: new Date().toISOString(),
    remBase: 16,
    colors: { enabled: true, severity: 'error', values: uniq(colours) },
    spacing: { enabled: true, severity: 'error', values: uniqNum([0, ...ds.spacing.map((s) => s.value)]) },
    radius: { enabled: true, severity: 'error', values: uniqNum([0, ...ds.radius.map((r) => r.value)]) },
    typography: {
      enabled: true,
      severity: 'warning',
      fontSizes: uniqNum(ds.typography.styles.map((s) => s.fontSize)),
      fontWeights: uniqNum(ds.typography.styles.map((s) => s.fontWeight)),
      fontFamilies: uniq([ds.typography.heading, ds.typography.body, ds.typography.mono].map((f) => primaryFamily(f.stack) ?? f.family)),
    },
    shadows: { enabled: true, severity: 'warning', values: uniq(['none', ...ds.shadows.map((s) => s.value)]) },
    buttonVariants: { enabled: true, severity: 'warning', variants: uniq(lower(button?.variants ?? ['primary', 'secondary', 'ghost', 'destructive'])), sizes: uniq(lower(button?.sizes ?? ['sm', 'md', 'lg'])) },
    naming: { enabled: true, severity: 'warning', style: 'pascal', pattern: '^[A-Z][A-Za-z0-9]*$', bannedWords: ['New', 'Old', 'Copy', 'Temp', 'Tmp', 'Test'] },
  }
}

/** Problems with a rule set the user edited; an empty list means it can be saved */
export function validateRules(r: GovernanceRules): string[] {
  const out: string[] = []
  if (!(r.remBase > 0 && r.remBase <= 64)) out.push('Pixels per rem must be between 1 and 64.')
  const bad = r.colors.values.filter((v) => !parseColour(v))
  if (bad.length) out.push(`Not colours: ${bad.slice(0, 5).join(', ')}${bad.length > 5 ? '…' : ''}`)
  for (const [label, xs] of [['Spacing', r.spacing.values], ['Radius', r.radius.values], ['Font sizes', r.typography.fontSizes]] as const) {
    if (xs.some((n) => !Number.isFinite(n) || n < 0)) out.push(`${label} must be numbers of 0 or more.`)
  }
  if (r.typography.fontWeights.some((w) => !Number.isInteger(w) || w < 1 || w > 1000)) out.push('Font weights must be whole numbers from 1 to 1000.')
  if (r.naming.style === 'custom') {
    try { new RegExp(r.naming.pattern) } catch { out.push('The naming pattern is not a valid regular expression.') }
  }
  return out
}

/** A component name checked against the naming rule; undefined when it passes */
export function namingProblem(name: string, rule: GovernanceRules['naming']): string | undefined {
  if (rule.style === 'pascal') {
    if (!/^[A-Z][A-Za-z0-9]*$/.test(name)) return /[-_]/.test(name) ? 'contains - or _; component names should be PascalCase' : /^[a-z]/.test(name) ? 'starts with a lower-case letter; component names should be PascalCase' : 'is not PascalCase'
  } else {
    let re: RegExp
    try { re = new RegExp(rule.pattern) } catch { return undefined }
    if (!re.test(name)) return `does not match ${rule.pattern}`
  }
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_-]+/).map((w) => w.toLowerCase())
  const banned = rule.bannedWords.find((b) => words.includes(b.toLowerCase()))
  if (banned) return `contains "${banned}", which the naming rule does not allow`
  if (endsInNumber(name)) return NUMBER_SUFFIX
  return undefined
}

const NUMBER_SUFFIX = 'ends in a number, which often marks a copy'
const endsInNumber = (name: string) => /[A-Za-z]\d+$/.test(name) && !/(H[1-6]|V\d|2D|3D)$/.test(name)
/** A trailing number is a hint (Step3, Mail360 are real names), not a rule violation: report it as possible */
export const namingIsHeuristic = (problem: string) => problem === NUMBER_SUFFIX

/** Readable list for a rule's values, as shown in the editor */
export const listText = (xs: Array<string | number>): string => xs.join(', ')
export function parseNumberList(text: string): number[] { return uniqNum(text.split(/[\s,]+/).filter(Boolean).map(Number)) }
export function parseTextList(text: string, sep: RegExp = /[\n,]+/): string[] { return uniq(text.split(sep)) }
