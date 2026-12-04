/**
 * Style resolution in the link phase: a component's class names are matched against its own <style>
 * rules, the stylesheets and CSS modules its file imports, and, as a last resort, class rules anywhere
 * in the scan. Utility classes are read as the properties they set. `var(--x)` and `$x` are replaced
 * by their definitions when the scan has them. Every declaration keeps the source it came from.
 */
import { styleKey, type DeclValues, type ResolvedStyle, type StateDecls, type StyleSource, type StyleSourceKind, type StyleState } from '../types'
import type { StyleFacts } from './analysis'
import { addDecl, mergeDecls, utilityDecl, type ClassRules } from './style'

export interface Sheet { path: string; rules?: ClassRules; vars?: Record<string, string>; /** Keys with a rule of their own, not only inside another selector */ bare?: string[] }

/** Class rules of every stylesheet in the scan, indexed by each class a rule key needs */
export class StyleIndex {
  private byClass = new Map<string, Array<{ sheet: Sheet; key: string }>>()
  private keyFiles = new Map<string, number>()
  /** Files defining a key with a rule of its own; where any does, rules that only style it inside another selector are overrides */
  private bareFiles = new Map<string, number>()
  private bareKeys = new Map<Sheet, Set<string>>()
  private vars = new Map<string, string>()
  readonly utilities: boolean

  constructor(sheets: Sheet[], utilities: boolean) {
    this.utilities = utilities
    for (const sheet of [...sheets].sort((a, b) => (a.path < b.path ? -1 : 1))) {
      if (sheet.bare?.length) {
        this.bareKeys.set(sheet, new Set(sheet.bare))
        for (const key of sheet.bare) this.bareFiles.set(key, (this.bareFiles.get(key) ?? 0) + 1)
      }
      for (const key of Object.keys(sheet.rules ?? {})) {
        this.keyFiles.set(key, (this.keyFiles.get(key) ?? 0) + 1)
        for (const cls of key.split('.')) {
          let list = this.byClass.get(cls)
          if (!list) { list = []; this.byClass.set(cls, list) }
          list.push({ sheet, key })
        }
      }
      for (const [k, v] of Object.entries(sheet.vars ?? {})) if (!this.vars.has(k)) this.vars.set(k, v)
    }
  }

  globalVar(name: string): string | undefined { return this.vars.get(name) }

  /** Rules elsewhere in the scan whose classes the component uses; a key defined in more than three files is too generic to attribute */
  global(classes: Set<string>, prefixes: string[], skip: Set<string>): Array<{ sheet: Sheet; key: string }> {
    const out: Array<{ sheet: Sheet; key: string }> = []
    const seen = new Set<string>()
    const consider = (hit: { sheet: Sheet; key: string }) => {
      const id = `${hit.sheet.path}\n${hit.key}`
      if (seen.has(id) || skip.has(hit.sheet.path)) return
      const bare = this.bareFiles.get(hit.key)
      if (bare ? !this.bareKeys.get(hit.sheet)?.has(hit.key) || bare > 3 : (this.keyFiles.get(hit.key) ?? 0) > 3) return
      seen.add(id)
      if (keyMatches(hit.key, classes, prefixes)) out.push(hit)
    }
    for (const cls of classes) for (const hit of this.byClass.get(cls) ?? []) consider(hit)
    if (prefixes.length) {
      for (const [cls, hits] of this.byClass) if (prefixes.some((p) => p.length >= 4 && cls.startsWith(p))) for (const hit of hits) consider(hit)
    }
    return out
  }
}

/** A rule applies when the component uses every class it needs (a template prefix such as `btn-` stands for any `btn-…` class) */
function keyMatches(key: string, classes: Set<string>, prefixes: string[]): boolean {
  return key.split('.').every((c) => classes.has(c) || prefixes.some((p) => c.startsWith(p)))
}

const VAR = /var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g
const SCSS = /\$([\w-]+)/g

function resolver(lookups: Array<Record<string, string> | undefined>, index: StyleIndex): (value: string) => string {
  const get = (name: string): string | undefined => {
    for (const l of lookups) if (l && Object.hasOwn(l, name)) return l[name]
    return index.globalVar(name)
  }
  return (value: string) => {
    let v = value
    for (let pass = 0; pass < 4 && (v.includes('var(') || v.includes('$')); pass++) {
      const next = v.replace(VAR, (m, name: string, fallback?: string) => get(name) ?? fallback?.trim() ?? m).replace(SCSS, (m, name: string) => get(`$${name}`) ?? m)
      if (next === v) break
      v = next
    }
    return v
  }
}

const STATE_CLASS = /^(is-)?(active|selected|current|checked|disabled|focus|focused|open|hover)$/

export function resolveStyle(facts: StyleFacts | undefined, file: string, imported: Sheet[], modules: Record<string, Sheet>, index: StyleIndex): ResolvedStyle | undefined {
  if (!facts) return undefined
  const decls: StateDecls = {}
  const sources: StyleSource[] = []
  /** Value key → index of the source that first contributed it */
  const origins = new Map<string, number>()
  const keys = (): Set<string> => {
    const out = new Set<string>()
    for (const [state, bucket] of Object.entries(decls) as Array<[StyleState, DeclValues | undefined]>) for (const [prop, values] of Object.entries(bucket ?? {})) for (const v of values) out.add(styleKey(state, prop, v))
    return out
  }
  /** Records one contribution: runs `merge`, then credits every value it added to the source */
  const add = (kind: StyleSourceKind, detail: string, from: string | undefined, merge: () => number) => {
    const before = keys()
    const n = merge()
    if (!n) return
    let i = sources.findIndex((s) => s.kind === kind && s.file === from)
    if (i >= 0) {
      const existing = sources[i]
      existing.count += n
      if (!existing.detail.split(', ').includes(detail) && existing.detail.length < 140) existing.detail += `, ${detail}`
    } else {
      sources.push({ kind, ...(from ? { file: from } : {}), detail, count: n })
      i = sources.length - 1
    }
    for (const k of keys()) if (!before.has(k) && !origins.has(k)) origins.set(k, i)
  }
  const classes = new Set<string>()
  const prefixes: string[] = []
  for (const c of facts.classes) {
    if (c.endsWith('-') && c.length > 1 && !c.includes(':')) prefixes.push(c)
    else classes.add(c)
  }
  const matched = new Set<string>()
  const rootClasses = facts.rootClasses ? new Set(facts.rootClasses) : undefined
  /** Raw value keys from rules whose classes are all on the outermost element */
  const rootRaw = new Set<string>()
  const nearClasses = facts.nearClasses ? new Set(facts.nearClasses) : undefined
  const nearRaw = new Set<string>()
  const within = (set: Set<string> | undefined, key: string) => !!set && key.split('.').every((c) => set.has(c) || [...set].some((r) => r.endsWith('-') && r.length > 1 && c.startsWith(r)))
  const onRoot = (key: string) => within(rootClasses, key)
  for (const [prop, values] of Object.entries(facts.rootInline ?? {})) for (const v of values) rootRaw.add(styleKey('base', prop, v.trim()))
  const markRoot = (key: string, rule: StateDecls) => {
    const target = onRoot(key) ? rootRaw : within(nearClasses, key) ? nearRaw : undefined
    if (!target) return
    for (const [state, bucket] of Object.entries(rule) as Array<[StyleState, DeclValues | undefined]>) for (const [prop, values] of Object.entries(bucket ?? {})) for (const v of values) target.add(styleKey(state, prop, v))
  }
  const applyRules = (sheet: Sheet, kind: StyleSourceKind, keyFilter?: (key: string) => boolean) => {
    for (const [key, rule] of Object.entries(sheet.rules ?? {})) {
      if (keyFilter ? !keyFilter(key) : !keyMatches(key, classes, prefixes)) continue
      add(kind, `.${key.split('.').join('.')}`, sheet.path, () => mergeDecls(decls, rule))
      markRoot(key, rule)
      for (const c of key.split('.')) matched.add(c)
    }
  }

  // Own declarations first: they belong to the component without any matching
  if (facts.styled) add('styled', 'template styles', file, () => mergeDecls(decls, facts.styled))
  if (facts.inline) {
    const inline = facts.inline
    add('inline', 'style attribute', file, () => {
      let n = 0
      for (const [prop, values] of Object.entries(inline)) for (const v of values) if (addDecl(decls, 'base', prop, v)) n++
      return n
    })
  }
  if (facts.ownRules) applyRules({ path: file, rules: facts.ownRules }, 'sfc-style')
  for (const [binding, wanted] of Object.entries(facts.moduleKeys ?? {})) {
    const sheet = modules[binding]
    if (!sheet) continue
    const all = wanted.includes('*')
    applyRules(sheet, 'css-module', (key) => key.split('.').every((c) => all || wanted.includes(c) || classes.has(c)))
  }
  for (const sheet of imported) applyRules(sheet, 'stylesheet')

  // Utility classes, when the project uses a utility framework
  const unmatched: string[] = []
  const utilities: string[] = []
  for (const c of classes) {
    if (matched.has(c)) continue
    const u = index.utilities ? utilityDecl(c) : undefined
    if (u) { utilities.push(c); continue }
    if (!STATE_CLASS.test(c) && !c.includes(':') && !c.includes('[')) unmatched.push(c)
  }
  for (const c of utilities) {
    const u = utilityDecl(c)!
    add('tailwind', c.length > 40 ? c.slice(0, 40) : c, undefined, () => (addDecl(decls, u.state, u.prop, u.value) ? 1 : 0))
  }

  // Classes still unexplained: rules elsewhere in the scan (global CSS imported by an entry file, usually)
  const left = new Set(unmatched)
  if (left.size || prefixes.length) {
    const skip = new Set([file, ...imported.map((s) => s.path), ...Object.values(modules).map((s) => s.path)])
    for (const hit of index.global(new Set([...left, ...[...classes].filter((c) => STATE_CLASS.test(c))]), prefixes, skip)) {
      if (!hit.key.split('.').some((c) => left.has(c) || prefixes.some((p) => c.startsWith(p)))) continue
      add('global-class', `.${hit.key}`, hit.sheet.path, () => mergeDecls(decls, hit.sheet.rules![hit.key]))
      markRoot(hit.key, hit.sheet.rules![hit.key])
      for (const c of hit.key.split('.')) left.delete(c)
    }
  }

  // Variables: the component's own, then its stylesheets', then the first definition anywhere in the scan.
  // Each resolved value keeps its source, and remembers the variable it was written through.
  const resolve = resolver([facts.ownVars, ...imported.map((s) => s.vars), ...Object.values(modules).map((s) => s.vars)], index)
  const outOrigins: Record<string, number> = {}
  const root = new Set<string>()
  const near = new Set<string>()
  const viaToken: Record<string, string> = {}
  for (const [state, bucket] of Object.entries(decls) as Array<[StyleState, DeclValues | undefined]>) {
    if (!bucket) continue
    for (const [prop, values] of Object.entries(bucket)) {
      const next: string[] = []
      for (const raw of values) {
        const v = resolve(raw)
        if (!next.includes(v)) next.push(v)
        const k = styleKey(state, prop, v)
        const o = origins.get(styleKey(state, prop, raw))
        if (o !== undefined && !Object.hasOwn(outOrigins, k)) outOrigins[k] = o
        if (rootRaw.has(styleKey(state, prop, raw))) root.add(k)
        if (nearRaw.has(styleKey(state, prop, raw))) near.add(k)
        const tok = TOKEN_IN_VALUE.exec(raw)
        if (tok && !Object.hasOwn(viaToken, k)) viaToken[k] = tok[1] ?? `$${tok[2]}`
      }
      bucket[prop] = next
    }
  }

  const hasDecls = Object.values(decls).some((b) => b && Object.keys(b).length)
  const rest = [...left].slice(0, 20)
  if (!hasDecls && !rest.length) return undefined
  const out: ResolvedStyle = { decls, sources }
  if (rest.length) out.unmatched = rest
  if (Object.keys(outOrigins).length) out.origins = outOrigins
  if (Object.keys(viaToken).length) out.viaToken = viaToken
  if (rootClasses) out.root = [...root]
  if (near.size) out.near = [...near]
  return out
}

/** The first variable a raw value is written through */
const TOKEN_IN_VALUE = /var\(\s*(--[\w-]+)|\$([\w-]+)/
