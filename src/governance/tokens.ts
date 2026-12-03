/**
 * Token usage intelligence. For every token the product defines in its stylesheets, and every token of
 * the approved design system: its value, where it is defined, how often it is referenced, and which
 * components and modules use it. Hard-coded values in components are grouped and, where an existing
 * token holds the same value, paired with it. Usage is read from the source: references through
 * `var(--x)` or `$x`, never guessed from equal values.
 */
import type { CodeToken, ScanResult, StyleState } from '../codebase/types'
import type { DesignSystem, Theme } from '../types/designSystem'
import { flattenTokens } from '../engine/resolve'
import { componentValues, modulesOf, sourceHexLiterals, type ValueFamily } from './collect'
import { judge, type Standards } from './standards'
import { formatPx, normaliseShadow, parseColour, parseLength, parseWeight, primaryFamily, tailwindName } from './values'

export interface TokenUser { componentId: string; states: StyleState[]; props: string[]; references: number }

export interface ProductToken {
  name: string
  kind: CodeToken['kind']
  /** Every definition: one per selector (themes) and file */
  definitions: CodeToken[]
  /** The base definition: under `:root`, `html` or at the top level, else the first one */
  value: string
  /** Value with variable references followed, when they lead somewhere in the scan */
  resolved: string
  family?: ValueFamily
  /** References found in component source and in the declarations that apply to components */
  references: number
  users: TokenUser[]
  modules: string[]
  /** Approved design token with the same value */
  mapsTo?: { path: string; cssVar: string; match: 'exact' | 'close' }
  /** Referenced by components but defined nowhere in the scan */
  undefined?: boolean
}

export interface SystemTokenUse {
  path: string
  cssVar: string
  value: string
  type: string
  group: string
  /** Product references to the token by its CSS variable name (`--color-primary-500`, or with the `--ds-` prefix) */
  references: number
  users: string[]
  modules: string[]
  /** Hard-coded product values equal to this token's value: candidates to use it */
  copies: number
  /** Product tokens that hold the same value */
  productTokens: string[]
}

export interface HardcodedValue {
  id: string
  family: ValueFamily
  /** Comparable form: hex, px, weight, family name, normalised shadow */
  value: string
  /** As first written */
  example: string
  /** Every way it is written, as found (`#FFF`, `#ffffff`, `white`), at most 8 */
  spellings?: string[]
  count: number
  components: string[]
  files: string[]
  modules: string[]
  props: string[]
  /** An existing token holding this value */
  suggestion?: { source: 'system' | 'product'; name: string; cssVar: string; value: string; match: 'exact' | 'close' }
}

export interface TokenIntelligence {
  product: ProductToken[]
  system: SystemTokenUse[]
  hardcoded: HardcodedValue[]
  summary: {
    productTokens: number
    undefinedReferences: number
    unusedProductTokens: number
    systemTokensReferenced: number
    /** Governed style values written through a variable or a theme utility */
    tokenisedValues: number
    /** Governed style values written as literals */
    literalValues: number
    /** Distinct literal values an existing token could replace */
    mappable: number
  }
  /** Older scans have no token definitions; the product table is then empty */
  definitionsAvailable: boolean
}

const BASE = /^(:root|html|body|:host|)$/

/** What a token is for, from its name and value */
export function tokenFamily(name: string, value: string): ValueFamily | undefined {
  const n = name.toLowerCase()
  if (parseColour(value)) return 'color'
  if (/radius|rounded|corner/.test(n)) return 'radius'
  if (/shadow|elevation/.test(n)) return 'shadow'
  if (/weight/.test(n)) return 'font-weight'
  if (/font-?size|text-?size|(^|[-_$])fs([-_]|$)|(^|-)text-(2xs|xs|sm|md|base|lg|xl|[2-9]xl)$/.test(n)) return 'font-size'
  if (/font|family|typeface/.test(n) && /[a-z]/i.test(value) && !parseLength(value)) return 'font-family'
  if (/space|spacing|gap|gutter|padding|margin|inset|(^|-)sp-/.test(n)) return 'spacing'
  if (/colou?r|bg|background|foreground|border|fill|stroke|brand|surface|text/.test(n) && parseColour(value)) return 'color'
  return undefined
}

/** Comparable form of a value for grouping and equality */
export function normaliseValue(family: ValueFamily, value: string, remBase = 16): string | undefined {
  const v = value.trim()
  switch (family) {
    case 'color': { const c = parseColour(v); return c ? (c.alpha < 1 ? `${c.hex}/${Math.round(c.alpha * 100) / 100}` : c.hex) : undefined }
    case 'spacing': case 'radius': case 'font-size': { const l = parseLength(v, remBase); return l && !l.relative ? formatPx(Math.abs(l.px)) : undefined }
    case 'font-weight': { const w = parseWeight(v); return w === undefined ? undefined : String(w) }
    case 'font-family': return primaryFamily(v)?.toLowerCase()
    case 'shadow': return /^none$/i.test(v) ? undefined : normaliseShadow(v, remBase)
  }
}

/** Product token name → resolved value, following `var(--x)` chains inside the scan */
export function productTokenValues(tokens: CodeToken[] = []): Map<string, string> {
  // The base definition wins: `:root { --bg: #fff }` over `.dark { --bg: #000 }`
  const raw = new Map<string, string>()
  const fromBase = new Set<string>()
  for (const t of tokens) {
    const isBase = BASE.test(t.selector)
    if (!raw.has(t.name) || (isBase && !fromBase.has(t.name))) { raw.set(t.name, t.value); if (isBase) fromBase.add(t.name) }
  }
  const out = new Map<string, string>()
  const follow = (v: string, depth: number): string => {
    if (depth > 6) return v
    return v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (m, n: string, fb?: string) => (raw.has(n) ? follow(raw.get(n)!, depth + 1) : fb?.trim() ?? m))
      .replace(/\$([\w-]+)/g, (m, n: string) => (raw.has(`$${n}`) ? follow(raw.get(`$${n}`)!, depth + 1) : m))
  }
  for (const [k, v] of raw) out.set(k, follow(v, 0))
  return out
}

export function buildTokenIntelligence(scan: ScanResult, ds: DesignSystem | null, theme: Theme | null, standards: Standards): TokenIntelligence {
  const remBase = standards.rules.remBase
  const byId = new Map(scan.components.map((c) => [c.id, c]))
  // ── References: component source (`var(--x)` in strings) and the declarations that apply to each component
  const users = new Map<string, Map<string, TokenUser>>()
  const refs = new Map<string, number>()
  const recordUse = (name: string, componentId: string, count: number, state?: StyleState, prop?: string) => {
    refs.set(name, (refs.get(name) ?? 0) + count)
    let m = users.get(name)
    if (!m) { m = new Map(); users.set(name, m) }
    let u = m.get(componentId)
    if (!u) { u = { componentId, states: [], props: [], references: 0 }; m.set(componentId, u) }
    u.references += count
    if (state && !u.states.includes(state)) u.states.push(state)
    if (prop && !u.props.includes(prop)) u.props.push(prop)
  }
  let tokenised = 0
  let literal = 0
  const hard = new Map<string, HardcodedValue>()
  const values = productTokenValues(scan.tokens)
  // Product tokens by family and comparable value, for suggestions
  const productByValue = new Map<string, string>()
  for (const [name, v] of values) {
    const fam = tokenFamily(name, v)
    const norm = fam ? normaliseValue(fam, v, remBase) : undefined
    if (fam && norm && !productByValue.has(`${fam}|${norm}`)) productByValue.set(`${fam}|${norm}`, name)
  }

  const addHard = (family: ValueFamily, raw: string, c: ScanResult['components'][number], file: string, prop: string, count = 1) => {
    const lit = tailwindName(raw)?.name.startsWith('[') ? tailwindName(raw)!.name.slice(1, -1) : raw
    const norm = normaliseValue(family, lit, remBase)
    if (!norm) return
    const id = `${family}|${norm}`
    let h = hard.get(id)
    if (!h) {
      h = { id, family, value: norm, example: lit, spellings: [], count: 0, components: [], files: [], modules: [], props: [] }
      const verdict = judge(standards, family, lit)
      const match = verdict.kind === 'ok' ? verdict.match : verdict.kind === 'possible' ? verdict.match : undefined
      if (match?.token && match.cssVar) h.suggestion = { source: 'system', name: match.token, cssVar: match.cssVar, value: match.display, match: verdict.kind === 'ok' ? 'exact' : 'close' }
      const product = productByValue.get(id)
      if (product && (!h.suggestion || h.suggestion.match === 'close')) h.suggestion = { source: 'product', name: product, cssVar: product.startsWith('$') ? product : `var(${product})`, value: values.get(product) ?? '', match: 'exact' }
      hard.set(id, h)
    }
    h.count += count
    if (h.spellings && h.spellings.length < 8 && !h.spellings.includes(lit.trim())) h.spellings.push(lit.trim())
    if (!h.components.includes(c.id)) h.components.push(c.id)
    if (!h.files.includes(file)) h.files.push(file)
    for (const m of modulesOf(c)) if (!h.modules.includes(m)) h.modules.push(m)
    if (!h.props.includes(prop)) h.props.push(prop)
  }

  for (const c of scan.components) {
    for (const t of c.tokenRefs) if (t.kind === 'css-var') recordUse(t.value.startsWith('--') ? t.value : `--${t.value}`, c.id, t.count)
    for (const v of componentValues(c)) {
      if (v.via) { recordUse(v.via, c.id, 1, v.state, v.prop); tokenised++; continue }
      const tw = tailwindName(v.value)
      if (tw && !tw.name.startsWith('[')) { tokenised++; continue }
      const norm = normaliseValue(v.family, tw ? tw.name.slice(1, -1) : v.value, remBase)
      if (!norm) continue
      literal++
      addHard(v.family, v.value, c, v.file, v.prop)
    }
    // Colour literals elsewhere in the component's source (theme objects, chart colours, inline props)
    const seen = new Set((c.style ? componentValues(c) : []).filter((v) => v.family === 'color').map((v) => parseColour(v.value)?.hex))
    for (const h of sourceHexLiterals(c)) {
      const hex = parseColour(h.value)?.hex
      if (!hex || seen.has(hex)) continue
      literal += h.count
      addHard('color', h.value, c, c.file, 'source literal', h.count)
    }
  }

  // ── Approved design tokens
  const flat = ds && theme ? flattenTokens(ds, theme) : []
  const systemByValue = new Map<string, string[]>()
  for (const h of hard.values()) if (h.suggestion?.source === 'system') systemByValue.set(h.suggestion.name, [...(systemByValue.get(h.suggestion.name) ?? []), h.id])

  // ── Product tokens: grouped definitions, users and the design token they map to
  const defs = new Map<string, CodeToken[]>()
  for (const t of scan.tokens ?? []) { const list = defs.get(t.name); if (list) list.push(t); else defs.set(t.name, [t]) }
  const colourIndex = flat.filter((t) => t.type === 'color').map((t) => ({ t, c: parseColour(t.resolved) })).filter((x) => x.c)
  const mapToSystem = (family: ValueFamily | undefined, value: string): ProductToken['mapsTo'] => {
    if (!family) return undefined
    const verdict = judge(standards, family, value)
    const match = verdict.kind === 'ok' ? verdict.match : verdict.kind === 'possible' ? verdict.match : undefined
    if (match?.token && match.cssVar) return { path: match.token, cssVar: match.cssVar, match: verdict.kind === 'ok' ? 'exact' : 'close' }
    if (family === 'color') {
      const c = parseColour(value)
      const hit = c && colourIndex.find((x) => x.c!.hex === c.hex)
      if (hit) return { path: hit.t.path, cssVar: hit.t.cssVar, match: 'exact' }
    }
    return undefined
  }
  const product: ProductToken[] = []
  const names = new Set([...defs.keys(), ...[...users.keys()].filter((n) => !flat.some((t) => t.cssVar === n || `--ds-${t.cssVar.slice(2)}` === n))])
  for (const name of names) {
    const list = defs.get(name) ?? []
    const base = list.find((d) => BASE.test(d.selector)) ?? list[0]
    const resolved = values.get(name) ?? base?.value ?? ''
    const family = base ? tokenFamily(name, resolved) : undefined
    const u = [...(users.get(name)?.values() ?? [])].sort((a, b) => b.references - a.references)
    const modules = [...new Set(u.flatMap((x) => { const c = byId.get(x.componentId); return c ? modulesOf(c) : [] }))]
    const row: ProductToken = { name, kind: name.startsWith('$') ? 'scss-var' : 'css-var', definitions: list, value: base?.value ?? '', resolved, references: refs.get(name) ?? 0, users: u, modules }
    if (family) row.family = family
    const mapsTo = base ? mapToSystem(family, resolved) : undefined
    if (mapsTo) row.mapsTo = mapsTo
    if (!list.length) row.undefined = true
    product.push(row)
  }
  product.sort((a, b) => Number(!!a.undefined) - Number(!!b.undefined) || b.references - a.references || a.name.localeCompare(b.name))

  const system: SystemTokenUse[] = flat.map((t) => {
    const names = [t.cssVar, `--ds-${t.cssVar.slice(2)}`]
    const u = names.flatMap((n) => [...(users.get(n)?.values() ?? [])])
    const ids = [...new Set(u.map((x) => x.componentId))]
    return {
      path: t.path, cssVar: t.cssVar, value: t.resolved, type: t.type, group: t.group,
      references: names.reduce((n, k) => n + (refs.get(k) ?? 0), 0),
      users: ids,
      modules: [...new Set(ids.flatMap((id) => { const c = byId.get(id); return c ? modulesOf(c) : [] }))],
      copies: (systemByValue.get(t.path) ?? []).reduce((n, id) => n + (hard.get(id)?.count ?? 0), 0),
      productTokens: product.filter((p) => p.mapsTo?.path === t.path).map((p) => p.name),
    }
  })

  const hardcoded = [...hard.values()].sort((a, b) => Number(!!b.suggestion) - Number(!!a.suggestion) || b.count - a.count || a.id.localeCompare(b.id))
  return {
    product,
    system,
    hardcoded,
    summary: {
      productTokens: product.filter((p) => !p.undefined).length,
      undefinedReferences: product.filter((p) => p.undefined).length,
      unusedProductTokens: product.filter((p) => !p.undefined && p.references === 0).length,
      systemTokensReferenced: system.filter((s) => s.references > 0).length,
      tokenisedValues: tokenised,
      literalValues: literal,
      mappable: hardcoded.filter((h) => h.suggestion).length,
    },
    definitionsAvailable: scan.tokens !== undefined,
  }
}
