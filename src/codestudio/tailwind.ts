/**
 * Converts a generated component stylesheet into Tailwind utility classes, one string per class
 * name, so the cascade of the CSS output is kept:
 *
 * - each rule moves to the element it styles (the last compound of its selector), so selector
 *   specificity is unchanged: one utility class stands where one generated class stood;
 * - the five interaction states use registered variants (`cg-hover:` …, from `cg-states.css`),
 *   which Tailwind orders by registration, the same order the CSS writes them in;
 * - the root, variant and size classes sit on one element, so their overlapping properties are
 *   resolved here (a value moves to every variant or size that does not set it) instead of being
 *   left to Tailwind's sort;
 * - anything whose winner would depend on Tailwind's ordering of arbitrary variants differently
 *   from the stylesheet is reported, and the caller refuses Tailwind output for that component.
 *
 * Values become arbitrary properties (`[padding:var(--spacing-2)]`), so every utility still points
 * at the system's token variables.
 */
import { parseCss, sameSpecificity, specificity, type CssRule } from './css'

export interface TailwindState { name: string; state: 'hover' | 'focus' | 'active' | 'loading' | 'disabled'; selectors: (s: string) => string[] }

/** Registration order matters: it is the order the generator writes state rules, so later states win */
export const TAILWIND_STATES: TailwindState[] = [
  { name: 'cg-hover', state: 'hover', selectors: (s) => [`${s}:hover`, `${s}[data-state="hover"]`] },
  { name: 'cg-focus', state: 'focus', selectors: (s) => [`${s}:focus-visible`, `${s}[data-state="focus"]`] },
  { name: 'cg-active', state: 'active', selectors: (s) => [`${s}:active`, `${s}[data-state="active"]`] },
  { name: 'cg-loading', state: 'loading', selectors: (s) => [`${s}[aria-busy="true"]`, `${s}[data-state="loading"]`] },
  { name: 'cg-disabled', state: 'disabled', selectors: (s) => [`${s}:disabled`, `${s}.is-disabled`, `${s}[data-state="disabled"]`] },
]

export const TAILWIND_STATES_CSS = [
  '/* Component state variants used by the generated Tailwind classes (cg-hover:, cg-focus: …).',
  ' * Import this file once from your Tailwind entry stylesheet, after `@import "tailwindcss";`.',
  ' * Keep the order: when two states apply at once, the later one wins, as in the CSS output. */',
  ...TAILWIND_STATES.map((s) => `@custom-variant ${s.name} (${s.selectors('&').join(', ')});`),
  '',
].join('\n')

export interface TailwindIssue { id: string; message: string }

export interface TailwindConversion {
  /** Class name → utilities (and the class name itself when other selectors refer to it) */
  map: Record<string, string>
  /** Every utility produced, for validation and compilation */
  candidates: string[]
  /** Class names kept on elements because another rule's selector names them */
  markers: string[]
  /** Reasons the conversion is not faithful; empty means it is */
  issues: TailwindIssue[]
}

export interface RootGroups { root: string; variants: string[]; sizes: string[] }

interface Entry {
  key: string
  media: string // '' or a Tailwind media variant
  state: string // '' or a TAILWIND_STATES name
  arb: string // '' or the arbitrary variant selector (with &)
  prop: string
  value: string
  important: boolean
  spec: [number, number, number]
  order: number
  /** Element type the selector ends on (`button` in `.x button`), when it names one */
  tag: string
}

const escapeUnderscore = (s: string) => s.replace(/_/g, '\\_')
const encodeSpaces = (s: string) => escapeUnderscore(s).replace(/\s+/g, '_')

/** Arbitrary variant text: attribute quotes dropped where they are not needed, single quotes otherwise */
function encodeSelector(sel: string): string {
  const unq = sel.replace(/\[([a-zA-Z-]+)=(["'])([^"']*)\2\]/g, (_m, a: string, _q, v: string) => (/^[a-zA-Z0-9-]+$/.test(v) ? `[${a}=${v}]` : `[${a}='${v}']`))
  return `[${encodeSpaces(unq)}]`
}

function mediaVariant(media: string): string | null {
  const min = /^\(\s*min-width:\s*(\d+(?:\.\d+)?)(px|rem|em)\s*\)$/.exec(media)
  if (min) return `min-[${min[1]}${min[2]}]`
  if (/^\(\s*prefers-reduced-motion:\s*no-preference\s*\)$/.test(media)) return 'motion-safe'
  return null
}

/** Compounds and the combinators before them: `.a > .b c` → [['', '.a'], ['>', '.b'], [' ', 'c']] */
function compounds(sel: string): Array<[string, string]> {
  const out: Array<[string, string]> = []
  let depth = 0, cur = '', comb = ''
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i]
    if (c === '[' || c === '(') depth++
    if (c === ']' || c === ')') depth--
    if (depth === 0 && (c === ' ' || c === '>' || c === '+' || c === '~')) {
      if (cur) { out.push([comb, cur]); cur = ''; comb = '' }
      if (c !== ' ') comb = c
      else if (!comb) comb = ' '
      continue
    }
    cur += c
  }
  if (cur) out.push([comb, cur])
  return out
}

const CLASS_HEAD = /^\.([a-zA-Z_][a-zA-Z0-9_-]*)/

/** The class a selector's rule belongs to, and the arbitrary variant that recreates the selector around it */
export function target(sel: string): { key: string; arb: string } | null {
  const parts = compounds(sel)
  const last = parts[parts.length - 1]
  const head = last ? CLASS_HEAD.exec(last[1]) : null
  if (head) {
    const prefix = parts.slice(0, -1).map(([c, t], i) => (i === 0 ? t : c === ' ' ? ` ${t}` : ` ${c} ${t}`)).join('')
    const tail = last[1].slice(head[0].length)
    const joiner = !prefix ? '' : last[0] === ' ' ? ' ' : ` ${last[0]} `
    const arb = prefix || tail ? `${prefix}${joiner}&${tail}` : ''
    return { key: head[1], arb }
  }
  const first = CLASS_HEAD.exec(sel)
  if (!first) return null
  return { key: first[1], arb: `&${sel.slice(first[0].length)}` }
}

/** State group of a rule: all selectors are one state's selectors around one base selector */
function stateOf(rule: CssRule): { base: string; state: TailwindState } | null {
  for (const st of TAILWIND_STATES) {
    const first = st.selectors('\u0000')[0].replace('\u0000', '')
    const s0 = rule.selectors[0]
    if (!s0.endsWith(first)) continue
    const base = s0.slice(0, -first.length)
    const expected = st.selectors(base)
    if (expected.length === rule.selectors.length && expected.every((e, i) => e === rule.selectors[i])) return { base, state: st }
  }
  return null
}

const candidateOf = (e: Entry) => [e.media, e.state, e.arb ? encodeSelector(e.arb) : ''].filter(Boolean).join(':') + (e.media || e.state || e.arb ? ':' : '') + `[${e.prop}:${encodeSpaces(e.value)}]` + (e.important ? '!' : '')

/** Predicted Tailwind sort ranks of an entry's variants, highest first (Tailwind compares variant bitmasks) */
function ranks(e: Entry): number[] {
  const r: number[] = []
  if (e.media === 'motion-safe') r.push(1)
  else if (e.media) r.push(2 + Number(/\[([\d.]+)/.exec(e.media)?.[1] ?? 0) / 1e6)
  if (e.state) r.push(100 + TAILWIND_STATES.findIndex((s) => s.name === e.state))
  if (e.arb) r.push(1000)
  return r.sort((a, b) => b - a)
}
function tailwindLater(a: Entry, b: Entry): boolean | null {
  const ra = ranks(a), rb = ranks(b)
  for (let i = 0; i < Math.max(ra.length, rb.length); i++) {
    if (ra[i] === undefined) return false
    if (rb[i] === undefined) return true
    if (ra[i] !== rb[i]) return ra[i] > rb[i]
  }
  // Both arbitrary at the top rank: Tailwind sorts arbitrary variants by their selector text
  if (a.arb && b.arb && a.arb !== b.arb) return a.arb > b.arb
  return null
}

/** Tailwind's sort for a list of candidates (`designSystem.getClassOrder`); null marks an invalid one */
export type ClassOrder = (candidates: string[]) => Array<[string, bigint | null]>

const SHORTHAND_PARTS: Record<string, RegExp> = {
  inset: /^(top|right|bottom|left|inset-(block|inline)(-start|-end)?)$/,
  gap: /^(row|column)-gap$/,
  'place-items': /^(align|justify)-items$/,
  'place-content': /^(align|justify)-content$/,
  'place-self': /^(align|justify)-self$/,
  font: /^(font-.+|line-height)$/,
  'border-radius': /^border-.+-radius$/,
  'border-width': /^border-.+-width$/,
  'border-color': /^border-.+-color$/,
  'border-style': /^border-.+-style$/,
  overflow: /^overflow-[xy]$/,
  flex: /^flex-(grow|shrink|basis)$/,
  'flex-flow': /^flex-(direction|wrap)$/,
  outline: /^outline-(color|style|width)$/,
}
const PREFIX_SHORTHANDS = new Set(['border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-block', 'border-inline', 'margin', 'padding', 'background', 'transition', 'animation', 'text-decoration', 'grid-template', 'grid-area', 'list-style', 'columns', 'mask', 'scroll-margin', 'scroll-padding'])

/** Whether setting the shorthand `a` also sets `b` */
export function overlaps(a: string, b: string): boolean {
  if (a === b) return false
  if (SHORTHAND_PARTS[a]?.test(b)) return true
  if (a.startsWith('border') && /^border-(collapse|spacing)$|-radius$/.test(b)) return false
  return PREFIX_SHORTHANDS.has(a) && b.startsWith(`${a}-`)
}

export function convertToTailwind(css: string, groups: RootGroups, order?: ClassOrder): TailwindConversion {
  const issues: TailwindIssue[] = []
  const { rules, problems } = parseCss(css)
  for (const p of problems) issues.push({ id: `parse:${p}`, message: p })
  let entries: Entry[] = []
  for (const rule of rules) {
    const media = rule.media ? mediaVariant(rule.media) : ''
    if (media === null) { issues.push({ id: `media:${rule.media}`, message: `@media ${rule.media} has no Tailwind variant here` }); continue }
    const st = stateOf(rule)
    const sels = st ? [{ sel: st.base, state: st.state.name, specSel: st.state.selectors(st.base)[0] }] : rule.selectors.map((s) => ({ sel: s, state: '', specSel: s }))
    for (const { sel, state, specSel } of sels) {
      const t = target(sel)
      if (!t) { issues.push({ id: `selector:${sel}`, message: `Selector “${sel}” does not start with a class` }); continue }
      if (state && t.arb) { issues.push({ id: `selector:${sel}`, message: `State selector “${specSel}” is nested; it has no faithful utility form` }); continue }
      const spec = specificity(specSel)
      const parts = compounds(sel)
      const tag = /^[a-zA-Z][a-zA-Z0-9-]*/.exec(parts[parts.length - 1]?.[1] ?? '')?.[0] ?? ''
      rule.decls.forEach((d, n) => entries.push({ key: t.key, media, state, arb: t.arb, prop: d.prop, value: d.value, important: d.important, spec, order: rule.order * 1000 + n, tag }))
    }
  }

  // Same class, same variants, same property: the later rule wins in CSS, so only it is kept
  const slot = (e: Entry) => `${e.media}|${e.state}|${e.arb}|${e.prop}`
  const lastBy = new Map<string, Entry>()
  for (const e of entries) lastBy.set(`${e.key}|${slot(e)}`, e)
  entries = entries.filter((e) => lastBy.get(`${e.key}|${slot(e)}`) === e)

  // Root, variant and size classes share one element; resolve their overlaps statically
  const isV = new Set(groups.variants), isS = new Set(groups.sizes)
  const bySlot = new Map<string, Entry[]>()
  for (const e of entries) if (e.key === groups.root || isV.has(e.key) || isS.has(e.key)) (bySlot.get(slot(e)) ?? bySlot.set(slot(e), []).get(slot(e))!).push(e)
  const drop = new Set<Entry>()
  const add: Entry[] = []
  for (const [key, list] of bySlot) {
    const r = list.find((e) => e.key === groups.root)
    const v = list.filter((e) => isV.has(e.key))
    const s = list.filter((e) => isS.has(e.key))
    if (!v.length && !s.length) continue
    let base = r
    if (s.length) {
      if (s.length === groups.sizes.length) { if (r) drop.add(r); for (const e of v) drop.add(e); continue }
      if (v.length) { issues.push({ id: `overlap:${key}`, message: `“${list[0].prop}” is set by some variants and some sizes; which wins depends on both, which separate utilities cannot express` }); continue }
      if (base) { for (const k of groups.sizes) if (!s.some((e) => e.key === k)) add.push({ ...base, key: k }); drop.add(base); base = undefined }
      continue
    }
    if (v.length === groups.variants.length) { if (base) drop.add(base); continue }
    if (base) { for (const k of groups.variants) if (!v.some((e) => e.key === k)) add.push({ ...base, key: k }); drop.add(base) }
  }
  entries = [...entries.filter((e) => !drop.has(e)), ...add].sort((a, b) => a.order - b.order)

  // Equal-specificity rules for one class (same property, or a shorthand and its longhand) whose
  // stylesheet order Tailwind would not keep. With `order` the check uses Tailwind's own sort.
  const orderOf = order ? new Map(order(entries.map(candidateOf)).map(([c, o]) => [c, o])) : null
  if (orderOf) for (const [c, o] of orderOf) if (o === null) issues.push({ id: `invalid:${c}`, message: `Tailwind does not recognise the utility ${c}` })
  const byKey = new Map<string, Entry[]>()
  for (const e of entries) (byKey.get(e.key) ?? byKey.set(e.key, []).get(e.key)!).push(e)
  for (const [key, list] of byKey) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]
      const same = a.prop === b.prop
      if (!same && !overlaps(a.prop, b.prop) && !overlaps(b.prop, a.prop)) continue
      if (a.important !== b.important || (same && a.value === b.value) || !sameSpecificity(a.spec, b.spec)) continue
      if (a.tag && b.tag && a.tag !== b.tag) continue // `.x ul` and `.x button` never style the same element
      let later: boolean | null
      if (orderOf) {
        const oa = orderOf.get(candidateOf(a)), ob = orderOf.get(candidateOf(b))
        later = oa == null || ob == null || oa === ob ? null : ob > oa
      } else later = same ? tailwindLater(b, a) : null
      const cssLater = b.order > a.order
      if (later === null || later !== cssLater) issues.push({ id: `order:${key}:${a.prop}:${b.prop}:${i}:${j}`, message: `${same ? `“${a.prop}”` : `“${a.prop}” and “${b.prop}”`} on .${key}${a.arb || b.arb ? ` (${a.arb || '&'} / ${b.arb || '&'})` : ''}: ${later === null ? 'the order Tailwind applies them in could not be confirmed' : "Tailwind would apply them in a different order than the stylesheet"}` })
    }
  }

  const markers = new Set<string>()
  for (const e of entries) if (e.arb) for (const m of e.arb.replace(/\[[^\]]*\]/g, '').matchAll(/\.([a-zA-Z_][a-zA-Z0-9_-]*)/g)) markers.add(m[1])
  const map: Record<string, string> = {}
  const candidates: string[] = []
  const keys = [...new Set(entries.map((e) => e.key))]
  for (const k of keys) {
    const list = entries.filter((e) => e.key === k).map(candidateOf)
    candidates.push(...list)
    map[k] = [...(markers.has(k) ? [k] : []), ...list].join(' ')
  }
  for (const m of markers) if (!map[m]) map[m] = m
  return { map, candidates: [...new Set(candidates)], markers: [...markers].sort(), issues }
}

