/**
 * Token references inside component styles. A value is either a whole
 * `{path}` reference, a literal, or a literal with embedded references such as
 * `0 0 0 2px {color.focus.ring}` or `calc({sizing.control-sm} - 4px)`.
 * Every helper here replaces each `{path}` occurrence, not only whole-string refs.
 */
import type { DesignSystem, Theme } from '../../types/designSystem'
import { resolvePath, buildTokenIndex } from '../../engine/tokenModel'
import { getTheme, toVarName } from '../../engine/resolve'
import type { ComponentDefinition, ComponentNode, GradientValue, ResponsiveStyle, StateOverrides, StyleProps } from '../types/component.types'

const REF_GLOBAL = /\{([a-z0-9.-]+)\}/gi
const REF_WHOLE = /^\{([a-z0-9.-]+)\}$/i

/** True when the whole value is a single `{path}` reference */
export function isTokenRef(value: string): boolean {
  return REF_WHOLE.test(value.trim())
}

/** `{radius.md}` → `radius.md`; null for literals (including values with embedded refs) */
export function refPath(value: string): string | null {
  const m = REF_WHOLE.exec(value.trim())
  return m ? m[1] : null
}

/** True when the value contains at least one `{path}` anywhere */
export function hasTokenRef(value: string): boolean {
  REF_GLOBAL.lastIndex = 0
  return REF_GLOBAL.test(value)
}

/** Every distinct `{path}` inside one value, in order of appearance */
export function refsInValue(value: string): string[] {
  const out: string[] = []
  for (const m of value.matchAll(REF_GLOBAL)) if (!out.includes(m[1])) out.push(m[1])
  return out
}

/** Replace every `{path}` occurrence with `fn(path)`; literals pass through */
export function replaceRefs(value: string, fn: (path: string) => string): string {
  return value.replace(REF_GLOBAL, (_, path: string) => fn(path))
}

/** `{color.interactive.primary}` → `var(--color-interactive-primary)`; embedded refs are replaced in place */
export function tokenToCssVar(value: string): string {
  return replaceRefs(value, (p) => `var(--${toVarName(p)})`)
}

/** Resolve every `{path}` to its CSS value for the theme; unknown paths are left as written so validation can see them */
export function resolveTokenValue(ds: DesignSystem, theme: Theme, value: string): string {
  return replaceRefs(value, (p) => resolvePath(ds, theme, p)?.resolved ?? `{${p}}`)
}

const JUSTIFY: Record<NonNullable<StyleProps['justify']>, string> = { start: 'flex-start', center: 'center', end: 'flex-end', 'space-between': 'space-between', 'space-around': 'space-around' }
const ALIGN: Record<NonNullable<StyleProps['align']>, string> = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch', baseline: 'baseline' }

/** Simple one-to-one CSS properties, in output order */
const DIRECT: Array<[keyof StyleProps, string]> = [
  ['display', 'display'], ['direction', 'flex-direction'], ['width', 'width'], ['height', 'height'], ['minHeight', 'min-height'], ['maxWidth', 'max-width'],
  ['flex', 'flex'], ['padding', 'padding'], ['margin', 'margin'], ['background', 'background'], ['color', 'color'],
  ['borderWidth', 'border-width'], ['borderColor', 'border-color'], ['borderStyle', 'border-style'], ['radius', 'border-radius'], ['shadow', 'box-shadow'],
  ['fontWeight', 'font-weight'], ['textAlign', 'text-align'], ['gap', 'gap'], ['opacity', 'opacity'], ['cursor', 'cursor'],
  ['outline', 'outline'], ['outlineOffset', 'outline-offset'], ['transform', 'transform'], ['transition', 'transition'], ['textDecoration', 'text-decoration'],
]

/** True for a gradient with a known type and at least two stops that each carry a colour */
export function isGradient(value: unknown): value is GradientValue {
  if (typeof value !== 'object' || value === null) return false
  const g = value as Partial<GradientValue>
  return (g.type === 'linear' || g.type === 'radial') && Array.isArray(g.stops) && g.stops.length >= 2 && g.stops.every((s) => !!s && typeof s.color === 'string' && s.color.trim() !== '')
}

/** `linear-gradient(135deg, a, b 60%)` with every stop colour passed through `map`; empty string when the gradient is unusable */
export function gradientToCss(gradient: GradientValue, map: (v: string) => string): string {
  if (!isGradient(gradient)) return ''
  const stops = gradient.stops.map((s) => (typeof s.position === 'number' && Number.isFinite(s.position) ? `${map(s.color.trim())} ${Math.max(0, Math.min(100, s.position))}%` : map(s.color.trim())))
  if (gradient.type === 'radial') return `radial-gradient(circle at center, ${stops.join(', ')})`
  const angle = typeof gradient.angle === 'number' && Number.isFinite(gradient.angle) ? gradient.angle : 135
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`
}

/**
 * Merge one style layer over another the way the generated CSS cascades: later keys win, and a later
 * `background` without its own gradient clears an earlier gradient (the shorthand resets `background-image`).
 */
export function layerStyle(under: StyleProps, over: StyleProps | undefined): StyleProps {
  if (!over) return under
  const out: StyleProps = { ...under, ...over }
  if (over.background !== undefined && over.backgroundGradient === undefined) delete out.backgroundGradient
  return out
}

interface TypographyCss { 'font-family'?: string; 'font-size': string; 'font-weight': string; 'line-height': string; 'letter-spacing': string; 'text-transform'?: string }

/** Font slot guess when no design system is available (heading ids start with `h` or `display`) */
const guessSlot = (id: string): 'heading' | 'body' => (/^(h\d|display)/.test(id) ? 'heading' : 'body')

function typographyCss(id: string, ds: DesignSystem | undefined, theme: Theme | undefined, vars: boolean): TypographyCss | null {
  const style = ds?.typography.styles.find((s) => s.id === id)
  if (vars) {
    const slot = style?.font ?? guessSlot(id)
    const out: TypographyCss = { 'font-family': `var(--font-${slot})`, 'font-size': `var(--text-${id}-size)`, 'font-weight': `var(--text-${id}-weight)`, 'line-height': `var(--text-${id}-line-height)`, 'letter-spacing': `var(--text-${id}-letter-spacing)` }
    if (style?.textTransform === 'uppercase') out['text-transform'] = 'uppercase'
    return out
  }
  if (!style || !ds || !theme) return null
  const out: TypographyCss = { 'font-family': ds.typography[style.font].stack, 'font-size': `${style.fontSize}px`, 'font-weight': String(style.fontWeight), 'line-height': String(style.lineHeight), 'letter-spacing': `${style.letterSpacing}em` }
  if (style.textTransform === 'uppercase') out['text-transform'] = 'uppercase'
  return out
}

function toCss(style: StyleProps, map: (v: string) => string, ds: DesignSystem | undefined, theme: Theme | undefined, vars: boolean): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, prop] of DIRECT) {
    const v = style[key]
    if (v === undefined || v === '') continue
    out[prop] = map(String(v))
  }
  if (style.backgroundGradient) {
    const g = gradientToCss(style.backgroundGradient, map)
    if (g) out['background-image'] = g
  }
  if (style.backdropFilter) {
    out['-webkit-backdrop-filter'] = map(style.backdropFilter)
    out['backdrop-filter'] = map(style.backdropFilter)
  }
  if ((style.borderWidth !== undefined || style.borderColor !== undefined) && style.borderStyle === undefined) out['border-style'] = 'solid'
  if (style.justify) out['justify-content'] = JUSTIFY[style.justify]
  if (style.align) out['align-items'] = ALIGN[style.align]
  if (style.wrap !== undefined) out['flex-wrap'] = style.wrap ? 'wrap' : 'nowrap'
  if (style.gridColumns !== undefined && style.gridColumns > 0) out['grid-template-columns'] = `repeat(${Math.floor(style.gridColumns)}, minmax(0, 1fr))`
  if (style.iconSize !== undefined) {
    const v = map(String(style.iconSize))
    out['--cg-icon-size'] = v
    if (style.width === undefined) out.width = v
    if (style.height === undefined) out.height = v
  }
  if (style.typography) {
    const t = typographyCss(style.typography, ds, theme, vars)
    if (t) for (const [k, v] of Object.entries(t)) if (v !== undefined && (k !== 'font-weight' || style.fontWeight === undefined)) out[k] = v
  }
  return out
}

/** One side of a 1 to 4 value box shorthand (`padding`, `margin`); spaces inside `calc()` do not split */
export function boxSide(value: string | undefined, side: 'top' | 'right' | 'bottom' | 'left'): string | undefined {
  if (!value) return undefined
  const parts: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of value.trim()) {
    if (ch === '(') depth++
    if (ch === ')') depth = Math.max(0, depth - 1)
    if (/\s/.test(ch) && depth === 0) { if (cur) parts.push(cur); cur = '' } else cur += ch
  }
  if (cur) parts.push(cur)
  if (parts.length === 0) return undefined
  const [t, r = t, b = t, l = r] = parts
  return { top: t, right: r, bottom: b, left: l }[side]
}

/** Kebab-case CSS property map with every token resolved to its value for the theme */
export function resolveStyle(ds: DesignSystem, theme: Theme, style: StyleProps): Record<string, string> {
  return toCss(style, (v) => resolveTokenValue(ds, theme, v), ds, theme, false)
}

/**
 * Same map as `resolveStyle` but tokens become `var(--…)` for generated CSS.
 * Pass `ds` so typography picks the right font slot; without it the slot is guessed from the style id.
 */
export function styleToCssDeclarations(style: StyleProps, opts: { vars: true; ds?: DesignSystem }): Record<string, string> {
  return toCss(style, tokenToCssVar, opts.ds, opts.ds ? getTheme(opts.ds) : undefined, true)
}

function refsInStyle(style: StyleProps | undefined, out: string[]) {
  if (!style) return
  for (const v of Object.values(style)) {
    if (typeof v === 'string') { for (const p of refsInValue(v)) if (!out.includes(p)) out.push(p) }
    else if (isGradient(v)) for (const stop of v.stops) for (const p of refsInValue(stop.color)) if (!out.includes(p)) out.push(p)
  }
}
function refsInResponsive(style: Partial<ResponsiveStyle> | undefined, out: string[]) {
  if (!style) return
  refsInStyle(style.base, out); refsInStyle(style.md, out); refsInStyle(style.lg, out)
}
function refsInStates(states: StateOverrides | undefined, out: string[]) {
  if (!states) return
  for (const s of Object.values(states)) refsInStyle(s, out)
}
function refsInNode(node: ComponentNode, out: string[]) {
  refsInResponsive(node.style, out)
  refsInStates(node.states, out)
  for (const c of node.children ?? []) refsInNode(c, out)
}

/** Every distinct `{path}` used by variants, sizes and nodes, in order of first appearance */
export function tokenRefsIn(def: ComponentDefinition): string[] {
  const out: string[] = []
  for (const v of def.variants) { refsInResponsive(v.style, out); refsInStates(v.states, out) }
  for (const s of def.sizes) refsInStyle(s.style, out)
  refsInNode(def.root, out)
  return out
}

/** Referenced paths the design system does not define (for the active theme) */
export function missingTokenRefs(def: ComponentDefinition, ds: DesignSystem): string[] {
  const theme = getTheme(ds)
  return tokenRefsIn(def).filter((p) => resolvePath(ds, theme, p) === null)
}

/** Every token path the system defines, for suggestions and pickers */
export function knownTokenPaths(ds: DesignSystem): string[] {
  return buildTokenIndex(ds, getTheme(ds)).map((e) => e.path)
}

function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1))
      last = tmp
    }
  }
  return prev[b.length]
}

/** Closest existing token path to an unknown one, preferring paths in the same group (`color.…`, `spacing.…`) */
export function nearestTokenPath(path: string, candidates: string[]): string | null {
  if (candidates.length === 0) return null
  const head = path.split('.')[0]
  let best: string | null = null
  let bestScore = Infinity
  for (const c of candidates) {
    const score = levenshtein(path, c) + (c.split('.')[0] === head ? 0 : 3)
    if (score < bestScore) { bestScore = score; best = c }
  }
  return best
}
