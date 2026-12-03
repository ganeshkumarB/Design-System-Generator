/**
 * Vue options objects: runtime props (`props: { size: { type: String, default: 'md' } }`), `PropType` casts,
 * validators and emits. Shared by the `.vue` front end and the script pass, so a mixin defined in a plain
 * `.js` or `.ts` file can contribute its props to the components that use it.
 */
import type { PropInfo } from '../../types'
import type { VueOptions } from '../analysis'
import { eachChild, keyName, objectProp, stringValue, unwrap, type N } from '../react/ast'
import { emptyProps, literalValues, propsFromType, type PropsResult, type TypeEnv } from '../react/props'
import { collapse } from '../util'

const CTOR: Record<string, string> = { String: 'string', Number: 'number', Boolean: 'boolean', Array: 'array', Object: 'object', Function: 'function', Date: 'Date', Symbol: 'symbol', BigInt: 'bigint', Promise: 'Promise' }
export function typeRefName(n: N | undefined): string {
  if (!n) return ''
  if (n.type === 'Identifier') return n.name
  if (n.type === 'TSQualifiedName') return n.right.name
  return ''
}

export const typeArg = (call: N): N | undefined => call.typeParameters?.params?.[0] ?? call.typeArguments?.params?.[0]

export function walk(node: N, cb: (n: N) => void): void {
  cb(node)
  eachChild(node, (c) => walk(c, cb))
}

/** Same-file types for `defineProps<Props>()`, `PropType<Size>` and emit signatures */
export function typeEnv(program: N, src: string, imported: Set<string>): TypeEnv {
  const env: TypeEnv = { src, interfaces: new Map(), aliases: new Map(), enums: new Map(), imported, objectMaps: new Map(), constArrays: new Map(), cvas: new Map() }
  for (const raw of program.body as N[]) {
    const stmt: N = (raw.type === 'ExportNamedDeclaration' || raw.type === 'ExportDefaultDeclaration') && raw.declaration ? raw.declaration : raw
    if (stmt.type === 'TSInterfaceDeclaration') { const l = env.interfaces.get(stmt.id.name) ?? []; l.push(stmt); env.interfaces.set(stmt.id.name, l) }
    else if (stmt.type === 'TSTypeAliasDeclaration') env.aliases.set(stmt.id.name, stmt)
    else if (stmt.type === 'TSEnumDeclaration') {
      const members: N[] = stmt.members ?? stmt.body?.members ?? []
      env.enums.set(stmt.id.name, members.map((m) => stringValue(m.initializer) ?? (m.id.type === 'Identifier' ? m.id.name : m.id.value)))
    }
  }
  return env
}

export const text = (src: string, n: N, max = 80) => collapse(src.slice(n.start, n.end), max)

export function defaultText(src: string, n: N): string {
  const v = unwrap(n)
  if ((v.type === 'ArrowFunctionExpression' || v.type === 'FunctionExpression') && v.body) {
    if (v.body.type !== 'BlockStatement') return text(src, v.body, 60)
    const ret = (v.body.body as N[]).find((s) => s.type === 'ReturnStatement')
    if (ret?.argument && v.body.body.length === 1) return text(src, ret.argument, 60)
  }
  return text(src, v, 60)
}

/** `default() { return [] }` → `[]` */
const methodBody = (src: string, m: N): string => collapse(src.slice(m.body.start + 1, m.body.end - 1).replace(/^\s*return\s+/, ''), 60)

/** Literal options a `validator` checks against: `(v) => ['sm', 'md'].includes(v)` */
function validatorValues(fn: N): string[] | undefined {
  let found: string[] | undefined
  walk(fn, (n) => {
    if (found || n.type !== 'ArrayExpression' || n.elements.length < 2) return
    const vals = n.elements.map((el: N | null) => (el ? stringValue(el) : undefined))
    if (vals.every((v: string | undefined) => v !== undefined)) found = vals as string[]
  })
  return found
}

export class PropsBuilder {
  res: PropsResult = emptyProps()
  validator = new Set<string>()
  readonly env: TypeEnv
  constructor(env: TypeEnv) { this.env = env }

  add(p: PropInfo) {
    const existing = this.res.props.find((x) => x.name === p.name)
    if (!existing) { this.res.props.push(p); return }
    for (const k of ['type', 'defaultValue', 'values', 'description'] as const) if (existing[k] === undefined && p[k] !== undefined) (existing as unknown as Record<string, unknown>)[k] = p[k]
    if (p.required) existing.required = true
  }

  note(msg: string, partial = false) {
    if (!this.res.notes.includes(msg)) this.res.notes.push(msg)
    if (partial) this.res.partial = true
  }

  /** `String`, `[String, Number]`, `String as PropType<'a' | 'b'>` */
  ctor(prop: PropInfo, raw: N) {
    const src = this.env.src
    if (raw.type === 'TSAsExpression' && raw.typeAnnotation?.type === 'TSTypeReference' && typeRefName(raw.typeAnnotation.typeName) === 'PropType') {
      const t = typeArg(raw.typeAnnotation)
      if (t) {
        prop.type = text(src, t)
        const lit = literalValues(t, this.env)
        if (lit && 'values' in lit && lit.values.length) prop.values = lit.values
        else if (lit && 'ref' in lit) this.res.refs[prop.name] = lit.ref
        return
      }
    }
    const v = unwrap(raw)
    if (v.type === 'Identifier') prop.type = CTOR[v.name] ?? v.name
    else if (v.type === 'ArrayExpression') prop.type = v.elements.map((e: N | null) => { const u = e && unwrap(e); return u?.type === 'Identifier' ? CTOR[u.name] ?? u.name : '?' }).join(' | ')
    else if (v.type !== 'NullLiteral') prop.type = text(src, v)
  }

  /** `props: ['a', 'b']` or `props: { a: String, b: { type: Number, required: true, default: 1 } }` */
  runtime(node: N) {
    const v = unwrap(node)
    if (v.type === 'ArrayExpression') {
      for (const el of v.elements) { const s = el && stringValue(el); if (s) this.add({ name: s, required: false }) }
      return
    }
    if (v.type !== 'ObjectExpression') { this.note(`Props are declared through ${text(this.env.src, v, 40)}, which is not an inline object, so they are not listed`, true); return }
    for (const p of v.properties as N[]) {
      if (p.type === 'SpreadElement') { this.note(`Some props are spread in from ${text(this.env.src, p.argument, 40)} and are not listed`, true); continue }
      const name = keyName(p)
      if (name === undefined || p.type !== 'ObjectProperty') continue
      const prop: PropInfo = { name, required: false }
      this.definition(prop, p.value)
      this.add(prop)
    }
  }

  /** One prop's runtime definition: a constructor, a `PropType` cast, or `{ type, required, default, validator }` */
  definition(prop: PropInfo, node: N) {
    const val = unwrap(node)
    if (val.type !== 'ObjectExpression') { this.ctor(prop, node); return }
    const t = objectProp(val, 'type')
    if (t?.type === 'ObjectProperty') this.ctor(prop, t.value)
    const r = objectProp(val, 'required')
    if (r?.type === 'ObjectProperty' && unwrap(r.value).type === 'BooleanLiteral') prop.required = unwrap(r.value).value
    const d = objectProp(val, 'default')
    if (d?.type === 'ObjectProperty') prop.defaultValue = defaultText(this.env.src, d.value)
    else if (d?.type === 'ObjectMethod') prop.defaultValue = methodBody(this.env.src, d)
    if (!prop.values) {
      const vd = objectProp(val, 'validator')
      const values = vd && validatorValues(vd.type === 'ObjectProperty' ? vd.value : vd)
      if (values) { prop.values = values; this.validator.add(prop.name) }
    }
  }

  /** `defineProps<Props>()` and `defineProps<{ … }>()` */
  typed(type: N) {
    const before = this.res.props.length
    propsFromType(type, this.env, this.res)
    // propsFromType pushes directly; keep the first declaration of a name
    const seen = new Set<string>()
    this.res.props = this.res.props.filter((p, i) => (i < before || !seen.has(p.name)) && (seen.add(p.name), true))
  }

  defaults(obj: N) {
    const v = unwrap(obj)
    if (v.type !== 'ObjectExpression') return
    for (const p of v.properties as N[]) {
      const name = keyName(p)
      const prop = name !== undefined ? this.res.props.find((x) => x.name === name) : undefined
      if (!prop) continue
      if (p.type === 'ObjectProperty') prop.defaultValue = defaultText(this.env.src, p.value)
      else if (p.type === 'ObjectMethod') prop.defaultValue = methodBody(this.env.src, p)
    }
  }
}

export function emitsFromRuntime(node: N, out: Set<string>): void {
  const v = unwrap(node)
  if (v.type === 'ArrayExpression') for (const el of v.elements) { const s = el && stringValue(el); if (s) out.add(s) }
  else if (v.type === 'ObjectExpression') for (const p of v.properties) { const k = keyName(p); if (k) out.add(k) }
}


/** Option keys that mark an object as a Vue component definition or mixin */
const OPTION_KEYS = ['props', 'mixins', 'extends']

/** A plain object or `defineComponent({…})` / `Vue.extend({…})` / `mixins(…).extend({…})` call wrapping one */
function optionsObject(node: N): N | undefined {
  const v = unwrap(node)
  if (v.type === 'ObjectExpression') return v
  if ((v.type === 'CallExpression') && v.arguments.length === 1) {
    const callee = v.callee?.type === 'MemberExpression' ? v.callee.property?.name : v.callee?.name
    if (callee === 'defineComponent' || callee === 'extend') {
      const arg = unwrap(v.arguments[0])
      if (arg.type === 'ObjectExpression') return arg
    }
  }
  return undefined
}

/** Local bindings listed in `mixins: [A, B]` and `extends: C`; anything else is reported as unreadable */
export function mixinRefs(opts: N, src: string): { names: string[]; unreadable: string[] } {
  const names: string[] = []
  const unreadable: string[] = []
  const take = (n: N | null) => {
    if (!n) return
    const v = unwrap(n)
    if (v.type === 'Identifier') { if (!names.includes(v.name)) names.push(v.name) }
    else unreadable.push(text(src, v, 40))
  }
  // Vue applies `extends` before `mixins`, so list it first
  const ex = objectProp(opts, 'extends')
  if (ex?.type === 'ObjectProperty') take(ex.value)
  const mx = objectProp(opts, 'mixins')
  if (mx?.type === 'ObjectProperty') {
    const v = unwrap(mx.value)
    if (v.type === 'ArrayExpression') for (const el of v.elements) take(el)
    else take(v)
  }
  return { names, unreadable }
}

/** Props an options object declares, with what the linker needs to merge them into components that mix it in */
export function readOptions(opts: N, env: TypeEnv): VueOptions {
  const b = new PropsBuilder(env)
  const pr = objectProp(opts, 'props')
  if (pr?.type === 'ObjectProperty') b.runtime(pr.value)
  const { names, unreadable } = mixinRefs(opts, env.src)
  const out: VueOptions = { props: b.res.props.map((p) => ({ ...p })), notes: [...b.res.notes], partial: b.res.partial }
  if (b.validator.size) out.validator = [...b.validator]
  if (Object.keys(b.res.refs).length) out.propTypeRefs = { ...b.res.refs }
  if (names.length) out.mixins = names
  if (unreadable.length) { out.notes.push(`Mixins ${unreadable.join(', ')} are built at runtime and are not read`); out.partial = true }
  return out
}

/**
 * Top-level options objects of a script file, by local binding: `export default { props }`,
 * `const fooMixin = { props }`, `export const barMixin = defineComponent({ … })`.
 * `defaultLocal` is the binding the script pass gave the default export.
 */
export function optionExports(program: N, env: TypeEnv, defaultLocal: string | undefined): Record<string, VueOptions> {
  const found: Record<string, VueOptions> = {}
  const consider = (name: string | undefined, node: N | null | undefined) => {
    if (!name || !node) return
    const opts = optionsObject(node)
    if (!opts || !OPTION_KEYS.some((k) => objectProp(opts, k))) return
    found[name] = readOptions(opts, env)
  }
  for (const stmt of program.body as N[]) {
    if (stmt.type === 'ExportDefaultDeclaration') {
      if (stmt.declaration.type !== 'Identifier') consider(defaultLocal, stmt.declaration)
      continue
    }
    const decl = stmt.type === 'ExportNamedDeclaration' && stmt.declaration ? stmt.declaration : stmt
    if (decl.type === 'VariableDeclaration') for (const d of decl.declarations as N[]) if (d.id.type === 'Identifier') consider(d.id.name, d.init)
  }
  return found
}
