/**
 * CSS value reading for governance: colours to hex, lengths to px, shorthands into parts.
 * Values are read as text; nothing is computed by a browser. Where a conversion rests on an
 * assumption (1rem = 16px, Tailwind's default scale), the caller is told so it can say so.
 */
import { hexToOklch, hslToHex, isValidHex, normalizeHex, rgbToHex } from '../engine/color'

/** Values that carry no design decision of their own */
const NEUTRAL = /^(inherit|initial|unset|revert|revert-layer|auto|none|normal|0|0px|0rem|0em|currentcolor|transparent|fit-content|max-content|min-content)$/i

export const isNeutral = (v: string): boolean => NEUTRAL.test(v.trim())
export const hasUnresolvedVar = (v: string): boolean => /var\(|\$[\w-]/.test(v)

/** Split on whitespace outside parentheses: `0 1px rgba(0, 0, 0, .1)` → [`0`, `1px`, `rgba(0, 0, 0, .1)`] */
export function splitOutside(value: string, sep: RegExp = /\s/): string[] {
  const parts: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of value) {
    if (ch === '(') depth++
    else if (ch === ')') depth--
    if (depth === 0 && sep.test(ch)) { if (cur) parts.push(cur); cur = '' } else cur += ch
  }
  if (cur) parts.push(cur)
  return parts
}

// ── Colours ───────────────────────────────────────────────────────────────────

const NAMED: Record<string, string> = {
  white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff', gray: '#808080', grey: '#808080',
  orange: '#ffa500', yellow: '#ffff00', purple: '#800080', pink: '#ffc0cb', navy: '#000080', teal: '#008080', silver: '#c0c0c0',
}

export interface ParsedColour { hex: string; alpha: number }

const num = (s: string, scale = 1): number => (s.trim().endsWith('%') ? (parseFloat(s) / 100) * scale : parseFloat(s))

/** A colour literal as hex plus alpha; undefined for anything that is not a plain colour (keywords, gradients, variables) */
export function parseColour(raw: string): ParsedColour | undefined {
  const v = raw.trim().toLowerCase()
  if (Object.hasOwn(NAMED, v)) return { hex: NAMED[v], alpha: 1 }
  let m = /^#([0-9a-f]{3,8})$/.exec(v)
  if (m) {
    const h = m[1]
    if (h.length === 3 || h.length === 6) return isValidHex(v) ? { hex: normalizeHex(v), alpha: 1 } : undefined
    if (h.length === 4) return { hex: normalizeHex(`#${h.slice(0, 3)}`), alpha: parseInt(h[3] + h[3], 16) / 255 }
    if (h.length === 8) return { hex: normalizeHex(`#${h.slice(0, 6)}`), alpha: parseInt(h.slice(6), 16) / 255 }
    return undefined
  }
  m = /^rgba?\(\s*([^)]+)\)$/.exec(v)
  if (m) {
    const parts = m[1].split(/\s*[,/]\s*|\s+/).filter(Boolean)
    if (parts.length < 3 || parts.slice(0, 3).some((p) => Number.isNaN(parseFloat(p)))) return undefined
    const [r, g, b] = parts.slice(0, 3).map((p) => Math.round(Math.min(255, Math.max(0, num(p, 255)))))
    const alpha = parts[3] !== undefined ? Math.min(1, Math.max(0, num(parts[3]))) : 1
    return { hex: rgbToHex({ r, g, b }), alpha }
  }
  m = /^hsla?\(\s*([^)]+)\)$/.exec(v)
  if (m) {
    const parts = m[1].split(/\s*[,/]\s*|\s+/).filter(Boolean)
    if (parts.length < 3) return undefined
    const h = parseFloat(parts[0])
    const s = parseFloat(parts[1])
    const l = parseFloat(parts[2])
    if ([h, s, l].some(Number.isNaN)) return undefined
    const alpha = parts[3] !== undefined ? Math.min(1, Math.max(0, num(parts[3]))) : 1
    return { hex: hslToHex({ h, s, l }), alpha }
  }
  return undefined
}

/** The colour inside a shorthand such as `1px solid #e5e7eb` or `2px solid rgb(0 0 0 / .1)` */
export function colourInShorthand(value: string): { part: string; colour: ParsedColour } | undefined {
  for (const part of splitOutside(value)) {
    const c = parseColour(part)
    if (c) return { part, colour: c }
  }
  return undefined
}

type Lab = [number, number, number]
export const toLab = (hex: string): Lab => { const { l, c, h } = hexToOklch(hex); const r = (h * Math.PI) / 180; return [l, c * Math.cos(r), c * Math.sin(r)] }
export const labDistance = (a: Lab, b: Lab): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Distances in OKLab, as in Design System Match: under 0.02 indistinguishable in a UI, under 0.06 plainly the same intent */
export const SAME_COLOUR = 0.02
export const CLOSE_COLOUR = 0.06

// ── Lengths ───────────────────────────────────────────────────────────────────

export interface ParsedLength {
  px: number
  /** Set when the conversion assumed something: `1rem = 16px` */
  assumption?: string
  /** The value depends on the element's font size (`em`) and cannot be checked from source */
  relative?: boolean
}

/** A length in px. Percentages, viewport units and calc() are not lengths the scales can judge. */
export function parseLength(raw: string, remBase = 16): ParsedLength | undefined {
  const v = raw.trim().toLowerCase()
  if (v === '0') return { px: 0 }
  const m = /^(-?\d*\.?\d+)(px|rem|em)?$/.exec(v)
  if (!m) return undefined
  const n = parseFloat(m[1])
  if (m[2] === 'rem') return { px: n * remBase, assumption: `1rem = ${remBase}px` }
  if (m[2] === 'em') return { px: n * remBase, relative: true, assumption: 'em depends on the element\'s font size' }
  if (!m[2]) return n === 0 ? { px: 0 } : undefined
  return { px: n }
}

export const formatPx = (n: number): string => `${Math.round(n * 100) / 100}px`

/** Nearest value of a scale, and how far it is */
export function nearest(values: number[], px: number): { value: number; diff: number } | undefined {
  let best: { value: number; diff: number } | undefined
  for (const v of values) {
    const diff = Math.abs(Math.abs(px) - v)
    if (!best || diff < best.diff) best = { value: v, diff }
  }
  return best
}

// ── Tailwind's documented defaults ────────────────────────────────────────────

/** `tw:text-sm` → 14px: Tailwind's default type scale */
export const TAILWIND_TEXT: Record<string, number> = { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30, '4xl': 36, '5xl': 48, '6xl': 60, '7xl': 72, '8xl': 96, '9xl': 128 }

/** Default palette names (`blue-600`, `slate-100`), as opposed to theme names (`primary`, `muted-foreground`) */
export const TAILWIND_PALETTE = /^(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(50|100|200|300|400|500|600|700|800|900|950)$/

/** `tw:blue-600/50` → { name: 'blue-600', alpha: 0.5 } */
export function tailwindName(value: string): { name: string; alpha?: number } | undefined {
  if (!value.startsWith('tw:')) return undefined
  const [name, a] = value.slice(3).split('/')
  return { name, ...(a && /^\d+$/.test(a) ? { alpha: parseInt(a, 10) / 100 } : {}) }
}

// ── Typography ────────────────────────────────────────────────────────────────

const WEIGHT_WORDS: Record<string, number> = { thin: 100, hairline: 100, extralight: 200, light: 300, normal: 400, regular: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900 }
export function parseWeight(raw: string): number | undefined {
  const v = raw.trim().toLowerCase()
  if (/^\d{3}$/.test(v)) return parseInt(v, 10)
  return Object.hasOwn(WEIGHT_WORDS, v) ? WEIGHT_WORDS[v] : undefined
}

const GENERIC_FAMILIES = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-sans-serif|ui-serif|ui-monospace|ui-rounded|-apple-system|blinkmacsystemfont|emoji|math|fangsong)$/i

/** First named family of a font stack: `"Inter", system-ui, sans-serif` → `Inter`; undefined when the stack names only generic families */
export function primaryFamily(stack: string): string | undefined {
  for (const raw of stack.split(',')) {
    const f = raw.trim().replace(/^["']|["']$/g, '').trim()
    if (f && !GENERIC_FAMILIES.test(f)) return f
  }
  return undefined
}

// ── Shadows ───────────────────────────────────────────────────────────────────

/** A shadow in a comparable form: lengths in px, colours as hex with alpha, layers separated by `, ` */
export function normaliseShadow(value: string, remBase = 16): string {
  return splitOutside(value, /,/).map((layer) => splitOutside(layer.trim()).map((part) => {
    const len = parseLength(part, remBase)
    if (len) return formatPx(len.px)
    const c = parseColour(part)
    if (c) return c.alpha < 1 ? `${c.hex}/${Math.round(c.alpha * 100) / 100}` : c.hex
    return part.toLowerCase()
  }).join(' ')).join(', ')
}
