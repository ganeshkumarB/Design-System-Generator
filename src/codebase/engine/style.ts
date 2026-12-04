/**
 * Style facts: the visual declarations a component's markup and stylesheets carry, read as text.
 * Stylesheet rules are keyed by the class names they select, utility classes are translated to the
 * properties they set, and the interaction state comes from the selector or the utility prefix.
 * Nothing is applied, computed or evaluated; cascade order and specificity are not modelled.
 */
import type { DeclValues, StateDecls, StyleState } from '../types'

export interface Rule { selector: string; decls: Array<{ prop: string; value: string }>; offset: number }

/** Class rules of a stylesheet: the classes a compound selector needs (sorted, joined with `.`) → declarations by state */
export type ClassRules = Record<string, StateDecls>

/** Values kept per property and state; variants that set the same property differently add values */
export const MAX_VALUES = 6
const MAX_RULE_KEYS = 1200
const MAX_CLASSES = 120

/** Blank out comments, keeping offsets and line breaks */
export function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"])\/\/[^\n]*/g, (m, lead: string) => lead + ' '.repeat(m.length - lead.length))
}

/** Selector list split on top-level commas (not those inside `:is(a, b)` or `[x="a,b"]`) */
export function splitSelectors(list: string): string[] {
  const out: string[] = []
  let depth = 0, from = 0
  for (let i = 0; i < list.length; i++) {
    const c = list[i]
    if (c === '(' || c === '[') depth++
    else if ((c === ')' || c === ']') && depth > 0) depth--
    else if (c === ',' && depth === 0) { out.push(list.slice(from, i).trim()); from = i + 1 }
  }
  out.push(list.slice(from).trim())
  return out.filter(Boolean)
}

/** Nested selectors flattened: every child is combined with every parent (`.a, .b { .c, &:hover {} }` → four selectors) */
export function combine(parent: string, child: string): string {
  if (!parent) return child
  const parents = splitSelectors(parent)
  const out: string[] = []
  for (const c of splitSelectors(child)) {
    for (const p of parents) {
      if (out.length >= 64) break
      out.push(c.includes('&') ? c.replace(/&/g, p) : `${p} ${c}`)
    }
  }
  return out.join(', ')
}

/** Brace-matching rule reader for CSS, SCSS and Less: nested selectors are flattened, `&` is substituted */
export function parseRules(src: string): Rule[] {
  const rules: Rule[] = []
  const walk = (start: number, parent: string, own: Rule | null): number => {
    let i = start
    let buf = ''
    let bufStart = start
    const flush = () => {
      const text = buf.trim()
      buf = ''
      if (!text || !own) return
      const colon = text.indexOf(':')
      if (colon > 0) own.decls.push({ prop: text.slice(0, colon).trim().toLowerCase(), value: text.slice(colon + 1).trim() })
    }
    while (i < src.length) {
      const c = src[i]
      if (c === '"' || c === "'") {
        const end = src.indexOf(c, i + 1)
        const stop = end < 0 ? src.length : end + 1
        buf += src.slice(i, stop)
        i = stop
        continue
      }
      if (c === '#' && src[i + 1] === '{') {
        const end = src.indexOf('}', i)
        const stop = end < 0 ? src.length : end + 1
        buf += src.slice(i, stop)
        i = stop
        continue
      }
      if (c === ';') { flush(); i++; bufStart = i; continue }
      if (c === '{') {
        const selector = buf.trim().replace(/\s+/g, ' ')
        buf = ''
        const atRule = selector.startsWith('@')
        const full = atRule ? parent : combine(parent, selector)
        const rule: Rule | null = atRule && !/^@(media|supports|layer|container|include|at-root|scope)/.test(selector) ? null : { selector: full, decls: [], offset: bufStart }
        i = walk(i + 1, full, rule)
        if (rule && rule.decls.length) rules.push(rule)
        bufStart = i
        continue
      }
      if (c === '}') { flush(); return i + 1 }
      if (!buf) {
        if (c === ' ' || c === '\n' || c === '\t' || c === '\r') { i++; continue }
        bufStart = i
      }
      buf += c
      i++
    }
    flush()
    return i
  }
  walk(0, '', null)
  return rules
}

// ── Properties ────────────────────────────────────────────────────────────────

const RADIUS = /^border-(top|bottom|start|end)-(left|right|start|end)-radius$/
const KEEP = new Set([
  'border-radius', 'background-color', 'background-image', 'border', 'border-width', 'border-style', 'border-color',
  'border-top', 'border-right', 'border-bottom', 'border-left', 'box-shadow', 'backdrop-filter', 'filter', 'opacity',
  'padding', 'padding-x', 'padding-y', 'height', 'min-height', 'width', 'min-width', 'max-width', 'font-size', 'font-weight',
  'line-height', 'letter-spacing', 'text-transform', 'text-decoration', 'color', 'outline', 'outline-offset', 'ring', 'ring-color',
  'display', 'position', 'z-index', 'gap', 'flex-direction', 'cursor', 'transform', 'transition', 'overflow', 'box-shadow-color',
  'margin', 'margin-x', 'margin-y', 'font-family', 'row-gap', 'column-gap',
])

/** Maps longhands onto the property the traits read; undefined for properties that say nothing about the look */
export function normProp(prop: string, value: string): string | undefined {
  let p = prop.trim().toLowerCase()
  if (p.startsWith('-webkit-') || p.startsWith('-moz-')) p = p.replace(/^-(webkit|moz)-/, '')
  if (RADIUS.test(p)) return 'border-radius'
  if (p === 'background') return /gradient\(/.test(value) ? 'background-image' : /^url\(/.test(value) ? undefined : 'background-color'
  if (p === 'padding-left' || p === 'padding-right' || p === 'padding-inline' || p === 'padding-inline-start' || p === 'padding-inline-end') return 'padding-x'
  if (p === 'padding-top' || p === 'padding-bottom' || p === 'padding-block' || p === 'padding-block-start' || p === 'padding-block-end') return 'padding-y'
  if (p === 'margin-left' || p === 'margin-right' || p === 'margin-inline' || p === 'margin-inline-start' || p === 'margin-inline-end') return 'margin-x'
  if (p === 'margin-top' || p === 'margin-bottom' || p === 'margin-block' || p === 'margin-block-start' || p === 'margin-block-end') return 'margin-y'
  const side = /^border-(top|right|bottom|left|block-end|block-start|inline-start|inline-end)(-(width|style|color))?$/.exec(p)
  if (side) return `border-${({ 'block-end': 'bottom', 'block-start': 'top', 'inline-start': 'left', 'inline-end': 'right' } as Record<string, string>)[side[1]] ?? side[1]}`
  if (p === 'text-decoration-line') return 'text-decoration'
  if (p === 'outline-width' || p === 'outline-style' || p === 'outline-color') return 'outline'
  return KEEP.has(p) ? p : undefined
}

const cleanValue = (v: string): string => v.replace(/\s*!important\s*$/i, '').replace(/\s+/g, ' ').trim()

export function addDecl(target: StateDecls, state: StyleState, prop: string, value: string): boolean {
  const v = cleanValue(value)
  if (!v || v.length > 160) return false
  const p = normProp(prop, v)
  if (!p) return false
  const bucket: DeclValues = target[state] ?? (target[state] = {})
  const list = Object.hasOwn(bucket, p) ? bucket[p] : (bucket[p] = [])
  if (list.includes(v) || list.length >= MAX_VALUES) return false
  list.push(v)
  return true
}

export function mergeDecls(target: StateDecls, extra: StateDecls | undefined): number {
  let n = 0
  if (!extra) return n
  for (const [state, decls] of Object.entries(extra) as Array<[StyleState, DeclValues]>) {
    for (const [prop, values] of Object.entries(decls)) {
      const bucket: DeclValues = target[state] ?? (target[state] = {})
      const list = Object.hasOwn(bucket, prop) ? bucket[prop] : (bucket[prop] = [])
      for (const v of values) if (!list.includes(v) && list.length < MAX_VALUES) { list.push(v); n++ }
    }
  }
  return n
}

export const declCount = (d: StateDecls | undefined): number => Object.values(d ?? {}).reduce((n, b) => n + Object.values(b ?? {}).reduce((m, l) => m + l.length, 0), 0)

// ── Selectors ─────────────────────────────────────────────────────────────────

/** State a compound selector targets; `.active`, `.is-active`, `[aria-selected]` and `[aria-current]` count as active (pressed or selected) */
export function stateOf(compound: string): StyleState {
  const s = compound.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '')
  if (/:disabled\b|\[disabled\]|\[aria-disabled(?:=["']?true["']?)?\]|\.(?:is-)?disabled\b/.test(s)) return 'disabled'
  if (/:focus(?:-visible|-within)?\b|\.(?:is-)?focus(?:ed)?\b/.test(s)) return 'focus'
  if (/:active\b|\.(?:is-)?(?:active|selected|current|checked)\b|\[aria-(?:selected|current|pressed|checked)(?:=[^\]]*)?\]|:checked\b/.test(s)) return 'active'
  if (/:hover\b/.test(s)) return 'hover'
  return 'base'
}

/** The last compound of a selector (`.card .title:hover` → `.title:hover`), or undefined for pseudo-elements */
function lastCompound(selector: string): string | undefined {
  const parts = selector.replace(/\([^()]*\)/g, (m) => m.replace(/[\s>+~]/g, '')).trim().split(/\s*[>+~]\s*|\s+/)
  const last = parts[parts.length - 1]
  if (!last || /::|:(before|after|placeholder|selection|marker)\b/.test(last)) return undefined
  return last
}

const ROOT_SELECTOR = /^(:root|html|body|:host)$/

const DARK_THEME = /(^|[^a-z])(dark|night)([^a-z]|$)|dark(mode|theme)|[a-z]dark\b|\[data-(?:theme|mode|color-scheme)=["']?dark/i
const ERROR_STATE = /\.(?:is-|has-)?(?:error|invalid|danger)\b|:invalid\b|:user-invalid\b|\[aria-invalid(?:=["']?true["']?)?\]/i

/**
 * A rule under a dark-theme ancestor (`.dark .card`, `.zsiqdark .dropdown`, `[data-theme=dark] …`)
 * or for an error state (`.input.error`, `:invalid`) describes an override, not how the component
 * normally looks, so it is left out of the component's declarations. Theme variables are still read.
 */
export function notDefaultLook(selector: string, compound: string): boolean {
  const ancestors = selector.slice(0, Math.max(0, selector.lastIndexOf(compound)))
  return DARK_THEME.test(ancestors) || DARK_THEME.test(compound.replace(/\.[\w-]+/, '')) || ERROR_STATE.test(compound)
}

/** One `--x: value` or `$x: value` definition, with the selector it sits under (`:root`, `.dark`, empty for SCSS top level) and its line */
export interface VarDef { name: string; value: string; selector: string; line: number }
/** Definitions kept per stylesheet; enough for theme files without letting a generated sheet balloon the scan */
export const MAX_VAR_DEFS = 600

/** 1-based line of an offset, from the sorted offsets where lines start */
function lineAt(starts: number[], offset: number): number {
  let lo = 0, hi = starts.length - 1
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= offset) lo = mid; else hi = mid - 1 }
  return lo + 1
}

/** Class rules and variable definitions of a stylesheet. `defs` lists every definition, theme overrides under other selectors included. */
export function stylesheetFacts(src: string, lineOffset = 0): { rules: ClassRules; vars: Record<string, string>; defs: VarDef[]; bare: string[] } {
  const clean = stripComments(src)
  const rules: ClassRules = {}
  const vars: Record<string, string> = {}
  const rootVars: Record<string, string> = {}
  const defs: VarDef[] = []
  /** Keys with a rule of their own (`.siq-btn {…}`), not only inside another selector (`.popup .siq-btn {…}`) */
  const bare = new Set<string>()
  const inContext: ClassRules = {}
  const starts = [0]
  for (let i = 0; i < clean.length; i++) if (clean.charCodeAt(i) === 10) starts.push(i + 1)
  const defLine = (name: string, from: number): number => {
    const at = clean.indexOf(name, from)
    return lineAt(starts, at < 0 ? from : at) + lineOffset
  }
  let keys = 0
  let parsed: Rule[]
  try { parsed = parseRules(clean) } catch { parsed = [] }
  for (const rule of parsed) {
    for (const raw of splitSelectors(rule.selector)) {
      const sel = raw.trim()
      for (const d of rule.decls) {
        if (!d.prop.startsWith('--')) continue
        // A dark-theme override is not the variable's value: it stays in `defs` as a theme, never as the default
        const target = DARK_THEME.test(sel) ? undefined : ROOT_SELECTOR.test(sel) ? rootVars : vars
        if (target && !Object.hasOwn(target, d.prop)) target[d.prop] = cleanValue(d.value)
        if (defs.length < MAX_VAR_DEFS) defs.push({ name: d.prop, value: cleanValue(d.value), selector: sel, line: defLine(d.prop, rule.offset) })
      }
      const compound = lastCompound(sel)
      if (!compound) continue
      const classes = [...compound.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]).filter((c) => !/^(is-)?(active|selected|current|checked|disabled|focus|focused)$/.test(c) || compound.indexOf('.') === compound.lastIndexOf('.'))
      if (!classes.length) continue
      const key = [...new Set(classes)].sort().join('.')
      if (!Object.hasOwn(rules, key)) { if (keys >= MAX_RULE_KEYS) continue; keys++; rules[key] = {} }
      // Dark-theme overrides and error states are not the component's default look
      if (notDefaultLook(sel, compound)) continue
      // A rule only inside another selector (`.line-input .field`) is kept apart: it counts only when the class has no rule of its own
      const own = sel === compound
      if (own) bare.add(key)
      const target = own ? rules[key] : (Object.hasOwn(inContext, key) ? inContext[key] : (inContext[key] = {}))
      const state = stateOf(compound)
      for (const d of rule.decls) if (!d.prop.startsWith('--')) addDecl(target, state, d.prop, d.value)
    }
  }
  for (const [k, decls] of Object.entries(inContext)) if (!bare.has(k) && Object.hasOwn(rules, k)) mergeDecls(rules[k], decls)
  for (const k of Object.keys(rules)) if (!declCount(rules[k])) delete rules[k]
  // SCSS variables at the top level: `$radius-md: 6px;`
  for (const m of clean.matchAll(/^\s*\$([\w-]+)\s*:\s*([^;{}]+);/gm)) {
    const value = cleanValue(m[2].replace(/!default\s*$/, ''))
    if (!Object.hasOwn(vars, `$${m[1]}`)) vars[`$${m[1]}`] = value
    if (defs.length < MAX_VAR_DEFS) defs.push({ name: `$${m[1]}`, value, selector: '', line: defLine(`$${m[1]}`, m.index ?? 0) })
  }
  return { rules, vars: { ...vars, ...rootVars }, defs, bare: [...bare].filter((k) => Object.hasOwn(rules, k)) }
}

/** Declarations of a styled-components or emotion template: top-level ones are the base state, `&:hover {…}` and the like set the others */
/** Stands in for a `${…}` interpolation in a CSS-in-JS template; declarations that contain one are dropped, since their value is only known at runtime */
export const TEMPLATE_HOLE = '__dsg_expr__'

export function templateDecls(css: string): StateDecls {
  const out: StateDecls = {}
  let parsed: Rule[]
  try { parsed = parseRules(`& {${stripComments(css)}}`) } catch { return out }
  for (const rule of parsed) {
    for (const raw of rule.selector.split(',')) {
      const sel = raw.trim()
      // Only the element itself: `&`, `&:hover`, `&[disabled]`, `&.active`; nested children are not the component's own look
      if (!/^&(?:[:.[][^\s>+~]*)?$/.test(sel) || /::|:(before|after)\b/.test(sel)) continue
      const state = stateOf(sel.slice(1))
      for (const d of rule.decls) if (!d.prop.includes(TEMPLATE_HOLE) && !d.value.includes(TEMPLATE_HOLE)) addDecl(out, state, d.prop, d.value)
    }
  }
  return out
}

// ── Utility classes ───────────────────────────────────────────────────────────

const RADIUS_SCALE: Record<string, string> = { none: '0px', xs: '2px', sm: '2px', '': '4px', md: '6px', lg: '8px', xl: '12px', '2xl': '16px', '3xl': '24px', '4xl': '32px', full: '9999px' }
const STATE_PREFIX: Array<[RegExp, StyleState]> = [
  [/^(disabled|aria-disabled|data-\[disabled\]|data-disabled|group-disabled|peer-disabled)$/, 'disabled'],
  [/^(focus|focus-visible|focus-within|group-focus|peer-focus|group-focus-visible)$/, 'focus'],
  [/^(active|aria-selected|aria-current|aria-pressed|aria-checked|checked|data-\[state=(active|on|checked|open)\]|data-active|data-selected|group-active)$/, 'active'],
  [/^(hover|group-hover|peer-hover)$/, 'hover'],
]
const NOT_COLOUR = /^(cover|contain|auto|center|top|bottom|left|right|fixed|local|scroll|repeat|no-repeat|repeat-x|repeat-y|repeat-round|repeat-space|clip-.*|origin-.*|blend-.*|none|opacity-.*|left-.*|right-.*|top-.*|bottom-.*)$/
const COLOUR = /^(?:[a-z]+(?:-[a-z]+)*(?:-\d{2,3})?|\[[^\]]+\]|\([^)]+\))(?:\/(?:\d{1,3}|\[[^\]]+\]))?$/
const spacing = (n: string): string | undefined => {
  if (n === 'px') return '1px'
  if (/^\d+(\.\d+)?$/.test(n)) return `${Math.round(parseFloat(n) * 4 * 100) / 100}px`
  const arb = /^\[(.+)\]$/.exec(n)
  return arb ? arb[1].replace(/_/g, ' ') : undefined
}
const arbitrary = (v: string): string => { const m = /^\[(.+)\]$/.exec(v); return m ? m[1].replace(/_/g, ' ') : v }

/** Split a utility on variant colons that sit outside brackets: `hover:bg-[color:var(--x)]` → [hover, bg-[color:var(--x)]] */
function splitVariants(token: string): string[] {
  const parts: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of token) {
    if (ch === '[' || ch === '(') depth++
    else if (ch === ']' || ch === ')') depth--
    if (ch === ':' && depth === 0) { parts.push(cur); cur = '' } else cur += ch
  }
  parts.push(cur)
  return parts
}

/** Property a Tailwind-style utility sets, with its state; undefined for anything that is not a visual utility */
export function utilityDecl(token: string): { state: StyleState; prop: string; value: string } | undefined {
  if (!token || token.length > 80) return undefined
  const parts = splitVariants(token)
  let util = parts.pop()!
  let state: StyleState = 'base'
  for (const prefix of parts) {
    if (prefix === 'dark' || prefix === 'print') return undefined
    for (const [re, s] of STATE_PREFIX) if (re.test(prefix)) { state = s; break }
  }
  if (util.startsWith('!')) util = util.slice(1)
  if (util.endsWith('!')) util = util.slice(0, -1)
  const neg = util.startsWith('-')
  if (neg) util = util.slice(1)
  const d = (prop: string, value: string) => ({ state, prop, value })
  let m: RegExpExecArray | null
  if ((m = /^rounded(?:-(?:[trblse]{1,2}))?(?:-(none|xs|sm|md|lg|xl|2xl|3xl|4xl|full|\[[^\]]+\]))?$/.exec(util))) return d('border-radius', m[1]?.startsWith('[') ? arbitrary(m[1]) : RADIUS_SCALE[m[1] ?? ''])
  if (util === 'bg-transparent') return d('background-color', 'transparent')
  if (/^bg-(gradient-to|linear-to|linear|radial|conic)(-|$)/.test(util)) return d('background-image', `gradient(${util})`)
  if (util === 'bg-none') return d('background-image', 'none')
  if ((m = /^bg-(.+)$/.exec(util)) && !NOT_COLOUR.test(m[1]) && COLOUR.test(m[1])) return /^\[(url|image)/.test(m[1]) ? undefined : d('background-color', `tw:${m[1]}`)
  if ((m = /^border(?:-([xytrblse]))?(?:-(0|2|4|8|\d+px|\[[\d.]+(?:px|rem)\]))?$/.exec(util))) {
    const prop = { t: 'border-top', b: 'border-bottom', l: 'border-left', r: 'border-right', s: 'border-left', e: 'border-right' }[m[1] ?? ''] ?? 'border-width'
    const w = m[2] === undefined ? '1px' : /^\d+$/.test(m[2]) ? `${m[2]}px` : arbitrary(m[2])
    return d(prop, w)
  }
  if ((m = /^border-(solid|dashed|dotted|double|none|hidden)$/.exec(util))) return d('border-style', m[1])
  if ((m = /^border(?:-[xytrblse])?-(.+)$/.exec(util)) && COLOUR.test(m[1])) return d('border-color', `tw:${m[1]}`)
  if ((m = /^shadow(?:-(2xs|xs|sm|md|lg|xl|2xl|inner|none|\[[^\]]+\]))?$/.exec(util))) return d('box-shadow', m[1]?.startsWith('[') ? arbitrary(m[1]) : `tw:shadow${m[1] ? '-' + m[1] : ''}`)
  if ((m = /^shadow-(.+)$/.exec(util)) && COLOUR.test(m[1])) return d('box-shadow-color', `tw:${m[1]}`)
  if ((m = /^ring(?:-(0|1|2|4|8|\[[^\]]+\]))?$/.exec(util))) return d('ring', m[1] === undefined ? '3px' : /^\d$/.test(m[1]) ? `${m[1]}px` : arbitrary(m[1]))
  if ((m = /^ring-(.+)$/.exec(util)) && !/^(inset|offset.*)$/.test(m[1]) && COLOUR.test(m[1])) return d('ring-color', `tw:${m[1]}`)
  if ((m = /^backdrop-blur(?:-(.+))?$/.exec(util))) return d('backdrop-filter', `blur(${m[1] ?? 'md'})`)
  if ((m = /^blur(?:-(.+))?$/.exec(util))) return d('filter', `blur(${m[1] ?? 'md'})`)
  if ((m = /^drop-shadow(?:-(.+))?$/.exec(util))) return d('filter', `drop-shadow(${m[1] ?? 'md'})`)
  if ((m = /^opacity-(\d+)$/.exec(util))) return d('opacity', String(parseInt(m[1], 10) / 100))
  if ((m = /^p([xytrblse]?)-(.+)$/.exec(util))) {
    const v = spacing(m[2])
    if (!v) return undefined
    return d(m[1] === '' ? 'padding' : 'xlrse'.includes(m[1]) ? 'padding-x' : 'padding-y', v)
  }
  if ((m = /^m([xytrblse]?)-(.+)$/.exec(util))) {
    const v = m[2] === 'auto' ? 'auto' : spacing(m[2])
    if (!v) return undefined
    return d(m[1] === '' ? 'margin' : 'xlrse'.includes(m[1]) ? 'margin-x' : 'margin-y', neg && v !== 'auto' ? `-${v}` : v)
  }
  if ((m = /^font-(sans|serif|mono|\[[^\]]+\])$/.exec(util))) return d('font-family', m[1].startsWith('[') ? arbitrary(m[1]) : `tw:font-${m[1]}`)
  if ((m = /^(h|min-h|size)-(.+)$/.exec(util))) { const v = spacing(m[2]); return v ? d(m[1] === 'min-h' ? 'min-height' : 'height', v) : m[2] === 'full' || m[2] === 'screen' ? d('height', m[2] === 'full' ? '100%' : '100vh') : undefined }
  if ((m = /^text-(xs|sm|base|lg|xl|[2-9]xl|\[[\d.]+(?:px|rem|em)\])$/.exec(util))) return d('font-size', m[1].startsWith('[') ? arbitrary(m[1]) : `tw:text-${m[1]}`)
  if ((m = /^text-(.+)$/.exec(util)) && !/^(left|right|center|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)$/.test(m[1]) && COLOUR.test(m[1])) return d('color', `tw:${m[1]}`)
  if ((m = /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/.exec(util))) return d('font-weight', { thin: '100', extralight: '200', light: '300', normal: '400', medium: '500', semibold: '600', bold: '700', extrabold: '800', black: '900' }[m[1]]!)
  if (/^(uppercase|lowercase|capitalize|normal-case)$/.test(util)) return d('text-transform', util === 'normal-case' ? 'none' : util)
  if (/^(underline|no-underline|line-through|overline)$/.test(util)) return d('text-decoration', util === 'no-underline' ? 'none' : util)
  if (/^outline-(none|hidden)$/.test(util)) return d('outline', 'none')
  if ((m = /^outline(?:-(\d|\[[^\]]+\]))?$/.exec(util))) return d('outline', m[1] ? `${arbitrary(m[1])}${/^\d$/.test(m[1]) ? 'px' : ''}` : '1px')
  if (/^(flex|inline-flex|grid|inline-grid|block|inline-block|inline|hidden|contents)$/.test(util)) return d('display', util === 'hidden' ? 'none' : util)
  if ((m = /^flex-(row|col|row-reverse|col-reverse)$/.exec(util))) return d('flex-direction', m[1].replace('col', 'column'))
  if ((m = /^gap-(?:([xy])-)?(.+)$/.exec(util))) { const v = spacing(m[2]); return v ? d(m[1] === 'x' ? 'column-gap' : m[1] === 'y' ? 'row-gap' : 'gap', v) : undefined }
  if (/^(fixed|absolute|relative|sticky)$/.test(util)) return d('position', util)
  if ((m = /^z-(\d+|\[[^\]]+\])$/.exec(util))) return d('z-index', arbitrary(m[1]))
  if ((m = /^cursor-(.+)$/.exec(util))) return d('cursor', m[1])
  if (/^(scale|translate|rotate|skew)-/.test(util)) return d('transform', `${neg ? '-' : ''}${util}`)
  if (/^transition(-|$)/.test(util)) return d('transition', util)
  return undefined
}

// ── Inline style objects ──────────────────────────────────────────────────────

const UNITLESS = new Set(['opacity', 'z-index', 'font-weight', 'line-height', 'flex', 'flex-grow', 'flex-shrink', 'order'])
export const kebab = (key: string): string => key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
/** One `style={{ borderRadius: 8 }}` entry as a declaration value */
export function inlineValue(prop: string, value: string | number): string {
  return typeof value === 'number' && !UNITLESS.has(prop) ? `${value}px` : String(value)
}

// ── Class names written in markup ─────────────────────────────────────────────

/** Class tokens worth keeping from a class string: identifiers and utilities, not interpolation leftovers */
export function classTokensOf(text: string): string[] {
  const out: string[] = []
  for (const raw of text.split(/\s+/)) {
    if (!raw || raw.length > 80) continue
    if (!/^[!-]?[A-Za-z_@][\w:/.[\]()#%,=&'"-]*$/.test(raw)) continue
    out.push(raw)
  }
  return out
}

export function addClasses(set: Set<string>, text: string): void {
  for (const t of classTokensOf(text)) { if (set.size >= MAX_CLASSES) return; set.add(t) }
}
