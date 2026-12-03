/** Token-reference extraction from strings: CSS variables, Tailwind-like utilities and raw hex colours */
import type { TokenRef, TokenRefKind } from '../../types'

export type TokenBag = Map<string, number>

const VAR_RE = /var\(\s*(--[A-Za-z0-9_-]+)/g
const HEX_RE = /(?:^|[\s:,('"=])(#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4}))(?![0-9A-Za-z_-])/g

const COLOR_PREFIX = '(?:bg|text|border|border-[trblxyse]|ring|ring-offset|fill|stroke|from|via|to|outline|divide|shadow|accent|caret|decoration|placeholder)'
const COLOR_VALUE = '(?:[a-z]+-\\d{2,3}|white|black|transparent|current|inherit|(?:primary|secondary|accent|muted|destructive|foreground|background|border|input|ring|card|popover|success|warning|danger|error|info|surface|brand|neutral)(?:-[a-z]+)*|\\[[^\\]]+\\]|\\([^)]+\\))(?:\\/\\d+)?'
const TAILWIND_RE = new RegExp(
  '^-?(?:' +
    `${COLOR_PREFIX}-${COLOR_VALUE}` +
    '|(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(?:\\d+(?:\\.\\d+)?|px|auto|\\[[^\\]]+\\]|\\([^)]+\\))' +
    '|rounded(?:-(?:[trblse]{1,2}))?(?:-(?:none|xs|sm|md|lg|xl|2xl|3xl|4xl|full|\\[[^\\]]+\\]|\\([^)]+\\)))?' +
    '|text-(?:xs|sm|base|lg|xl|[2-9]xl|\\[[^\\]]+\\])' +
    '|font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black|sans|serif|mono|\\[[^\\]]+\\])' +
    '|leading-(?:\\d+|none|tight|snug|normal|relaxed|loose|\\[[^\\]]+\\])' +
    '|tracking-(?:tighter|tight|normal|wide|wider|widest|\\[[^\\]]+\\])' +
    '|shadow(?:-(?:xs|sm|md|lg|xl|2xl|inner|none))?' +
  ')$',
)

/** Tailwind utility classes recorded per component are capped; the rest are counted in a note */
export const MAX_CLASSES = 60
const MAX_TOKENS = 240

function bump(bag: TokenBag, kind: TokenRefKind, value: string): void {
  const key = `${kind}|${value}`
  const n = bag.get(key)
  if (n !== undefined) bag.set(key, n + 1)
  else if (bag.size < MAX_TOKENS) bag.set(key, 1)
}

export function collectCssVars(text: string, bag: TokenBag): void {
  if (text.indexOf('var(') < 0) return
  VAR_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = VAR_RE.exec(text))) bump(bag, 'css-var', m[1])
}

export function collectHex(text: string, bag: TokenBag): void {
  if (text.indexOf('#') < 0) return
  HEX_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = HEX_RE.exec(text))) bump(bag, 'hex-literal', m[1].toLowerCase())
}

/** Records utilities that look like colour, spacing, radius, typography or shadow classes; variant prefixes are dropped */
export function collectClasses(text: string, bag: TokenBag): void {
  for (const raw of text.split(/\s+/)) {
    if (!raw || raw.length > 60) continue
    let cls = raw
    const colon = cls.lastIndexOf(':')
    if (colon >= 0 && cls.indexOf('[') < 0) cls = cls.slice(colon + 1)
    else if (colon >= 0) {
      // keep arbitrary values such as bg-[color:var(--x)] intact; strip only prefixes before the utility
      const m = /^(?:[a-z0-9-]+:)*([^:[]+\[.*)$/.exec(cls)
      if (m) cls = m[1]
    }
    if (cls.startsWith('!')) cls = cls.slice(1)
    if (!TAILWIND_RE.test(cls)) continue
    let classes = 0
    const key = `tailwind-class|${cls}`
    if (!bag.has(key)) {
      for (const k of bag.keys()) if (k.startsWith('tailwind-class|')) classes++
      if (classes >= MAX_CLASSES) continue
    }
    bump(bag, 'tailwind-class', cls)
  }
}

export function bagToRefs(bag: TokenBag): TokenRef[] {
  const refs: TokenRef[] = []
  for (const [key, count] of bag) {
    const i = key.indexOf('|')
    refs.push({ kind: key.slice(0, i) as TokenRefKind, value: key.slice(i + 1), count })
  }
  return refs.sort((a, b) => (a.kind === b.kind ? (a.value < b.value ? -1 : a.value > b.value ? 1 : 0) : a.kind < b.kind ? -1 : 1))
}

export function mergeRefs(target: TokenRef[], extra: TokenRef[]): TokenRef[] {
  if (!extra.length) return target
  const bag: TokenBag = new Map()
  for (const r of target) bag.set(`${r.kind}|${r.value}`, r.count)
  for (const r of extra) bag.set(`${r.kind}|${r.value}`, (bag.get(`${r.kind}|${r.value}`) ?? 0) + r.count)
  return bagToRefs(bag)
}
