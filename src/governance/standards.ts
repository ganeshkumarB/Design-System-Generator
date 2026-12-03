/**
 * The approved values a product value is judged against, built from the governance rules, with the
 * design token that holds each value when the approved design system has one. One judge decides,
 * for every family, whether a value is approved, a possible deviation, or a confirmed violation.
 */
import type { DesignSystem, Theme } from '../types/designSystem'
import { flattenTokens } from '../engine/resolve'
import type { GovernanceRules } from './rules'
import type { ValueFamily } from './collect'
import {
  CLOSE_COLOUR, SAME_COLOUR, TAILWIND_PALETTE, TAILWIND_TEXT, formatPx, hasUnresolvedVar, isNeutral, labDistance, nearest, normaliseShadow,
  parseColour, parseLength, parseWeight, primaryFamily, tailwindName, toLab,
} from './values'

/** An approved value, and the design token that holds it when there is one */
export interface Approved { display: string; token?: string; cssVar?: string }

export type Verdict =
  /** The value is on the approved list */
  | { kind: 'ok'; match: Approved; assumption?: string }
  /** Close to an approved value, or depends on configuration the scan cannot see */
  | { kind: 'possible'; match?: Approved; detail: string; assumption?: string }
  /** Not approved, and not close to anything that is */
  | { kind: 'violation'; nearest?: Approved; detail: string; assumption?: string }
  /** Written through a theme name (`bg-primary`), so it follows a token */
  | { kind: 'token'; name: string }
  /** Nothing to judge: a keyword, a variable defined outside the scan, a gradient, a percentage */
  | { kind: 'skip'; reason: string }

interface ColourEntry extends Approved { hex: string; lab: [number, number, number] }
interface PxEntry extends Approved { px: number }

export interface Standards {
  rules: GovernanceRules
  colours: ColourEntry[]
  spacing: PxEntry[]
  radius: PxEntry[]
  fontSizes: PxEntry[]
  fontWeights: Array<Approved & { weight: number }>
  families: Array<Approved & { family: string }>
  shadows: Array<Approved & { norm: string }>
  /** Product tokens by name with their resolved values, for Tailwind theme names */
  productTokens: Map<string, string>
  /** The project configures Tailwind, so its default scale may not apply */
  tailwindConfig: boolean
}

const firstBy = <T,>(xs: T[], key: (x: T) => string): Map<string, T> => { const m = new Map<string, T>(); for (const x of xs) if (!m.has(key(x))) m.set(key(x), x); return m }

export function buildStandards(rules: GovernanceRules, ds: DesignSystem | null, theme: Theme | null, productTokens: Map<string, string> = new Map(), tailwindConfig = false): Standards {
  const flat = ds && theme ? flattenTokens(ds, theme) : []
  const colourTokens = new Map<string, { path: string; cssVar: string }>()
  // Semantic names first: `color.text.primary` says more than `color.neutral.900`
  for (const t of [...flat.filter((t) => t.type === 'color' && t.group.startsWith('Semantic')), ...flat.filter((t) => t.type === 'color' && !t.group.startsWith('Semantic'))]) {
    const c = parseColour(t.resolved)
    if (c && !colourTokens.has(c.hex)) colourTokens.set(c.hex, { path: t.path, cssVar: t.cssVar })
  }
  const pxTokens = (prefix: RegExp) => firstBy(flat.filter((t) => prefix.test(t.path)).map((t) => ({ px: parseLength(t.resolved)?.px, path: t.path, cssVar: t.cssVar })).filter((t) => t.px !== undefined), (t) => String(t.px))
  const spacingTok = pxTokens(/^spacing\./)
  const radiusTok = pxTokens(/^radius\./)
  const sizeTok = pxTokens(/^text\.[^.]+\.size$/)
  const weightTok = firstBy(flat.filter((t) => /^text\.[^.]+\.weight$/.test(t.path)), (t) => t.resolved)
  const shadowTok = firstBy(flat.filter((t) => t.path.startsWith('shadow.')), (t) => normaliseShadow(t.resolved, rules.remBase))
  const familyTok = firstBy(flat.filter((t) => t.path.startsWith('font.')).map((t) => ({ ...t, family: (primaryFamily(t.resolved) ?? '').toLowerCase() })), (t) => t.family)

  const px = (values: number[], tokens: Map<string, { path: string; cssVar: string }>): PxEntry[] => values.map((v) => { const t = tokens.get(String(v)); return { px: v, display: v >= 9999 ? 'pill (9999px)' : formatPx(v), ...(t ? { token: t.path, cssVar: t.cssVar } : {}) } })
  return {
    rules,
    colours: rules.colors.values.flatMap((v) => { const c = parseColour(v); if (!c) return []; const t = colourTokens.get(c.hex); return [{ hex: c.hex, lab: toLab(c.hex), display: c.hex, ...(t ? { token: t.path, cssVar: t.cssVar } : {}) }] }),
    spacing: px(rules.spacing.values, spacingTok),
    radius: px(rules.radius.values, radiusTok),
    fontSizes: px(rules.typography.fontSizes, sizeTok),
    fontWeights: rules.typography.fontWeights.map((w) => { const t = weightTok.get(String(w)); return { weight: w, display: String(w), ...(t ? { token: t.path, cssVar: t.cssVar } : {}) } }),
    families: rules.typography.fontFamilies.map((f) => { const t = familyTok.get(f.toLowerCase()); return { family: f.toLowerCase(), display: f, ...(t ? { token: t.path, cssVar: t.cssVar } : {}) } }),
    shadows: rules.shadows.values.map((s) => { const norm = normaliseShadow(s, rules.remBase); const t = shadowTok.get(norm); return { norm, display: s, ...(t ? { token: t.path, cssVar: t.cssVar } : {}) } }),
    productTokens,
    tailwindConfig,
  }
}

export const TW_DEFAULT = 'Tailwind\'s default scale'
export const TW_CONFIGURED = 'Tailwind\'s default scale; the project has a Tailwind config that may change it'

function judgeColour(s: Standards, value: string): Verdict {
  const tw = tailwindName(value)
  if (tw) {
    const def = s.productTokens.get(`--color-${tw.name}`) ?? s.productTokens.get(`--${tw.name}`)
    if (def !== undefined) return { kind: 'token', name: s.productTokens.has(`--color-${tw.name}`) ? `--color-${tw.name}` : `--${tw.name}` }
    if (TAILWIND_PALETTE.test(tw.name)) return { kind: 'possible', detail: `Tailwind palette colour ${tw.name}. It is not a theme token, and its exact value comes from Tailwind's palette, which the scan does not read.` }
    if (/^(white|black)$/.test(tw.name)) return judgeColour(s, tw.name)
    if (/^(transparent|current|inherit)$/.test(tw.name)) return { kind: 'skip', reason: 'keyword' }
    if (tw.name.startsWith('[')) return judgeColour(s, tw.name.slice(1, -1))
    return { kind: 'token', name: tw.name }
  }
  const c = parseColour(value)
  if (!c) return { kind: 'skip', reason: 'not a plain colour' }
  if (!s.colours.length) return { kind: 'skip', reason: 'no approved palette' }
  const lab = toLab(c.hex)
  let best: ColourEntry | undefined
  let bestD = Infinity
  for (const a of s.colours) { const d = labDistance(lab, a.lab); if (d < bestD) { bestD = d; best = a } }
  const alpha = c.alpha < 1 ? ` at ${Math.round(c.alpha * 100)}% opacity` : ''
  if (bestD <= SAME_COLOUR) return { kind: 'ok', match: best! }
  if (bestD <= CLOSE_COLOUR) return { kind: 'possible', match: best, detail: `${c.hex}${alpha} is close to the approved ${best!.display} but not the same colour` }
  return { kind: 'violation', nearest: best, detail: `${c.hex}${alpha} is not in the approved palette; the closest approved colour is ${best!.display}` }
}

function judgeLength(s: Standards, family: 'spacing' | 'radius' | 'font-size', value: string): Verdict {
  const list = family === 'spacing' ? s.spacing : family === 'radius' ? s.radius : s.fontSizes
  const label = family === 'spacing' ? 'spacing scale' : family === 'radius' ? 'radius values' : 'type scale'
  let px: number | undefined
  let assumption: string | undefined
  const tw = tailwindName(value)
  if (tw) {
    const m = /^text-(.+)$/.exec(tw.name)
    if (!m || !Object.hasOwn(TAILWIND_TEXT, m[1])) return { kind: 'token', name: tw.name }
    px = TAILWIND_TEXT[m[1]]
    assumption = s.tailwindConfig ? TW_CONFIGURED : TW_DEFAULT
  } else {
    if (family === 'radius' && /^50%$/.test(value.trim())) return { kind: 'skip', reason: 'circle' }
    const len = parseLength(value, s.rules.remBase)
    if (!len) return { kind: 'skip', reason: 'not a length the scale can judge' }
    if (len.relative) return { kind: 'skip', reason: len.assumption ?? 'relative length' }
    px = len.px
    assumption = len.assumption
  }
  if (!list.length) return { kind: 'skip', reason: `no approved ${label}` }
  if (family === 'radius' && px >= 999) {
    const pill = list.find((a) => a.px >= 999)
    return pill ? { kind: 'ok', match: pill } : { kind: 'possible', detail: `A pill radius (${formatPx(px)}) and the approved radius values have no pill`, assumption }
  }
  // A non-zero value is never told to become 0: 0 removes the spacing rather than correcting it
  const candidates = px > 0 && list.some((a) => a.px > 0) ? list.filter((a) => a.px > 0) : list
  const near = nearest(candidates.map((a) => a.px), px)!
  const match = list.find((a) => a.px === near.value)!
  if (near.diff < 0.5) return { kind: 'ok', match, assumption }
  const shown = formatPx(px)
  const fromTailwind = assumption?.startsWith('Tailwind')
  const detail = `${shown}${fromTailwind ? ` (${value.slice(3)})` : ''} is not on the approved ${label}; the nearest approved value is ${match.display}`
  if (fromTailwind && s.tailwindConfig) return { kind: 'possible', match, detail, assumption }
  return { kind: 'violation', nearest: match, detail, assumption }
}

/** Judges one value of a family against the standards */
export function judge(s: Standards, family: ValueFamily, raw: string): Verdict {
  const value = raw.trim()
  if (isNeutral(value)) return { kind: 'skip', reason: 'keyword' }
  if (hasUnresolvedVar(value)) return { kind: 'skip', reason: 'variable not defined in the scan' }
  switch (family) {
    case 'color': return judgeColour(s, value)
    case 'spacing': case 'radius': case 'font-size': return /%|vw|vh|vmin|vmax|calc\(|clamp\(|min\(|max\(|ch$|ex$/.test(value) ? { kind: 'skip', reason: 'relative or computed length' } : judgeLength(s, family, value)
    case 'font-weight': {
      const w = parseWeight(value)
      if (w === undefined) return { kind: 'skip', reason: 'not a font weight' }
      if (!s.fontWeights.length) return { kind: 'skip', reason: 'no approved weights' }
      const hit = s.fontWeights.find((a) => a.weight === w)
      if (hit) return { kind: 'ok', match: hit }
      const near = [...s.fontWeights].sort((a, b) => Math.abs(a.weight - w) - Math.abs(b.weight - w))[0]
      return { kind: 'violation', nearest: near, detail: `Weight ${w} is not an approved weight; the nearest is ${near.display}` }
    }
    case 'font-family': {
      if (value.startsWith('tw:')) return { kind: 'token', name: value.slice(3) }
      const f = primaryFamily(value)
      if (!f) return { kind: 'skip', reason: 'generic family only' }
      if (!s.families.length) return { kind: 'skip', reason: 'no approved families' }
      const hit = s.families.find((a) => a.family === f.toLowerCase())
      if (hit) return { kind: 'ok', match: hit }
      return { kind: 'violation', nearest: s.families[0], detail: `"${f}" is not an approved font family (${s.families.map((a) => a.display).join(', ')})` }
    }
    case 'shadow': {
      if (value.startsWith('tw:shadow')) return { kind: 'possible', detail: `Tailwind shadow ${value.slice(3)}; its value comes from Tailwind's theme, not the approved shadows` }
      if (!s.shadows.length) return { kind: 'skip', reason: 'no approved shadows' }
      const norm = normaliseShadow(value, s.rules.remBase)
      const hit = s.shadows.find((a) => a.norm === norm)
      if (hit) return { kind: 'ok', match: hit }
      return { kind: 'violation', detail: 'This shadow is not one of the approved shadows' }
    }
  }
}

/** The approved value a verdict points at, for display */
export const approvedOf = (v: Verdict): Approved | undefined => (v.kind === 'ok' ? v.match : v.kind === 'possible' ? v.match : v.kind === 'violation' ? v.nearest : undefined)

/** Whether a family's rule is switched on */
export function familyEnabled(rules: GovernanceRules, family: ValueFamily): boolean {
  switch (family) {
    case 'color': return rules.colors.enabled
    case 'spacing': return rules.spacing.enabled
    case 'radius': return rules.radius.enabled
    case 'shadow': return rules.shadows.enabled
    default: return rules.typography.enabled
  }
}

export function familySeverity(rules: GovernanceRules, family: ValueFamily) {
  switch (family) {
    case 'color': return rules.colors.severity
    case 'spacing': return rules.spacing.severity
    case 'radius': return rules.radius.severity
    case 'shadow': return rules.shadows.severity
    default: return rules.typography.severity
  }
}
