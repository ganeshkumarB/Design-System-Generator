/**
 * Props and variant extraction from TypeScript types declared in the same file. Anything that needs another
 * file (an imported props type, an imported union) is recorded as a reference for the linker, not guessed.
 */
import type { PropInfo } from '../../types'
import { collapse } from '../util'
import type { TypeValues } from '../analysis'
import { keyName, stringValue, unwrap, type N } from './ast'

export interface TypeEnv {
  src: string
  interfaces: Map<string, N[]>
  aliases: Map<string, N>
  enums: Map<string, string[]>
  /** Local names bound by imports */
  imported: Set<string>
  /** Top-level `const sizes = { sm: …, md: … }` → keys, for `keyof typeof sizes` */
  objectMaps: Map<string, string[]>
  /** Top-level `const SIZES = ['sm', 'md'] as const` → items, for `(typeof SIZES)[number]` */
  constArrays: Map<string, string[]>
  /** `cva()` / `tv()` bindings → variant prop → values */
  cvas: Map<string, Record<string, string[]>>
}

export interface PropsResult {
  props: PropInfo[]
  /** prop → imported type name that may be a literal union */
  refs: Record<string, string>
  /** Props that take their values from an enum */
  enumProps: string[]
  /** Imported props types to merge in the link phase */
  propsRefs: string[]
  notes: string[]
  partial: boolean
}

export function emptyProps(): PropsResult {
  return { props: [], refs: {}, enumProps: [], propsRefs: [], notes: [], partial: false }
}

function addNote(out: PropsResult, note: string, partial = false) {
  if (!out.notes.includes(note)) out.notes.push(note)
  if (partial) out.partial = true
}

function typeRefName(typeName: N): string {
  if (!typeName) return ''
  if (typeName.type === 'Identifier') return typeName.name
  if (typeName.type === 'TSQualifiedName') return typeName.right.name
  if (typeName.type === 'MemberExpression' && typeName.property?.type === 'Identifier') return typeName.property.name
  return ''
}

type Literals = { values: string[]; kind: 'union' | 'enum' } | { ref: string } | null

/** Literal options of a type: a union of string/number literals, an enum, or a same-file alias of either */
export function literalValues(type: N | undefined, env: TypeEnv, depth = 0): Literals {
  if (!type || depth > 6) return null
  switch (type.type) {
    case 'TSParenthesizedType': return literalValues(type.typeAnnotation, env, depth + 1)
    case 'TSLiteralType': {
      const lit = type.literal
      if (lit.type === 'StringLiteral') return { values: [lit.value], kind: 'union' }
      if (lit.type === 'NumericLiteral') return { values: [String(lit.value)], kind: 'union' }
      if (lit.type === 'UnaryExpression' && lit.argument?.type === 'NumericLiteral') return { values: [lit.operator + String(lit.argument.value)], kind: 'union' }
      const s = stringValue(lit)
      return s !== undefined ? { values: [s], kind: 'union' } : null
    }
    case 'TSUnionType': {
      const values: string[] = []
      let kind: 'union' | 'enum' = 'union'
      for (const member of type.types) {
        if (member.type === 'TSUndefinedKeyword' || member.type === 'TSNullKeyword') continue
        const sub = literalValues(member, env, depth + 1)
        if (!sub || 'ref' in sub) return null
        if (sub.kind === 'enum') kind = 'enum'
        for (const v of sub.values) if (!values.includes(v)) values.push(v)
      }
      return values.length ? { values, kind } : null
    }
    case 'TSTypeReference': {
      if (type.typeName?.type !== 'Identifier' || type.typeParameters) return null
      const name: string = type.typeName.name
      const en = env.enums.get(name)
      if (en) return { values: en, kind: 'enum' }
      const alias = env.aliases.get(name)
      if (alias) return literalValues(alias.typeAnnotation, env, depth + 1)
      if (env.imported.has(name)) return { ref: name }
      return null
    }
    case 'TSTypeOperator': {
      // keyof typeof sizes
      if (type.operator !== 'keyof') return null
      const q = type.typeAnnotation
      if (q?.type === 'TSTypeQuery' && q.exprName?.type === 'Identifier') {
        const keys = env.objectMaps.get(q.exprName.name)
        if (keys?.length) return { values: keys, kind: 'union' }
      }
      return null
    }
    case 'TSIndexedAccessType': {
      // (typeof SIZES)[number]
      let obj = type.objectType
      while (obj?.type === 'TSParenthesizedType') obj = obj.typeAnnotation
      if (obj?.type === 'TSTypeQuery' && obj.exprName?.type === 'Identifier' && type.indexType?.type === 'TSNumberKeyword') {
        const items = env.constArrays.get(obj.exprName.name)
        if (items?.length) return { values: items, kind: 'union' }
      }
      return null
    }
    default: return null
  }
}

function describe(node: N): string | undefined {
  const comments: N[] | undefined = node.leadingComments
  if (!comments?.length) return undefined
  const last = comments[comments.length - 1]
  if (last.type !== 'CommentBlock' || !last.value.startsWith('*')) return undefined
  const text = last.value.split('\n').map((l: string) => l.replace(/^\s*\*+\s?/, '').trim()).filter((l: string) => l && !l.startsWith('@')).join(' ')
  return text ? collapse(text, 200) : undefined
}

function memberToProp(member: N, env: TypeEnv, out: PropsResult): PropInfo | undefined {
  if (member.type !== 'TSPropertySignature' && member.type !== 'TSMethodSignature') return undefined
  const name = keyName(member)
  if (name === undefined) return undefined
  const prop: PropInfo = { name, required: !member.optional }
  if (member.type === 'TSMethodSignature') {
    prop.type = collapse(env.src.slice(member.start, member.end).replace(/^[^(<]+/, ''), 120)
  } else {
    const t: N | undefined = member.typeAnnotation?.typeAnnotation
    if (t) {
      prop.type = collapse(env.src.slice(t.start, t.end), 120)
      const lit = literalValues(t, env)
      if (lit && 'values' in lit) {
        if (lit.values.length > 1 || lit.kind === 'enum') prop.values = lit.values
        if (lit.kind === 'enum') out.enumProps.push(name)
      } else if (lit && 'ref' in lit) out.refs[name] = lit.ref
    }
  }
  const description = describe(member)
  if (description) prop.description = description
  return prop
}

function pushProp(out: PropsResult, prop: PropInfo) {
  if (!out.props.some((p) => p.name === prop.name)) out.props.push(prop)
}

function merge(out: PropsResult, sub: PropsResult, map?: (p: PropInfo) => PropInfo | undefined) {
  for (const p of sub.props) {
    const mapped = map ? map(p) : p
    if (!mapped) continue
    pushProp(out, mapped)
    if (sub.refs[p.name] && !(p.name in out.refs)) out.refs[p.name] = sub.refs[p.name]
    if (sub.enumProps.includes(p.name) && !out.enumProps.includes(p.name)) out.enumProps.push(p.name)
  }
  for (const r of sub.propsRefs) if (!out.propsRefs.includes(r)) out.propsRefs.push(r)
  for (const n of sub.notes) addNote(out, n)
  if (sub.partial) out.partial = true
}

const NATIVE_PROPS = /^(ComponentProps|ComponentPropsWithoutRef|ComponentPropsWithRef|HTMLProps|SVGProps|SVGAttributes|DetailedHTMLProps|AriaAttributes|DOMAttributes|AllHTMLAttributes|IntrinsicElements)$|HTMLAttributes$/
const PASS_THROUGH = new Set(['Readonly', 'PropsWithoutRef', 'PropsWithRef', 'NoInfer', 'PropsWithChildren', 'Partial', 'Required'])

/** Collects props from a type node, resolving same-file interfaces, aliases, intersections and common utility types */
export function propsFromType(type: N | undefined, env: TypeEnv, out: PropsResult, seen: Set<string> = new Set(), depth = 0): void {
  if (!type) return
  if (depth > 8) { addNote(out, 'Props type is nested too deeply to resolve fully', true); return }
  switch (type.type) {
    case 'TSTypeLiteral':
      for (const m of type.members) { const p = memberToProp(m, env, out); if (p) pushProp(out, p) }
      return
    case 'TSParenthesizedType':
      propsFromType(type.typeAnnotation, env, out, seen, depth + 1); return
    case 'TSIntersectionType':
      for (const t of type.types) propsFromType(t, env, out, seen, depth + 1)
      return
    case 'TSUnionType': {
      const subs: PropsResult[] = []
      for (const t of type.types) {
        if (t.type === 'TSUndefinedKeyword' || t.type === 'TSNullKeyword') continue
        const sub = emptyProps()
        propsFromType(t, env, sub, new Set(seen), depth + 1)
        subs.push(sub)
      }
      for (const sub of subs) merge(out, sub, (p) => ({ ...p, required: p.required && subs.every((s) => s.props.some((q) => q.name === p.name && q.required)) }))
      if (subs.length > 1) addNote(out, `Props are a union of ${subs.length} shapes; listed merged, a prop is required only when every shape requires it`)
      return
    }
    case 'TSTypeReference': {
      const name = typeRefName(type.typeName)
      const args: N[] = type.typeParameters?.params ?? []
      resolveNamed(name, args, type, env, out, seen, depth)
      return
    }
    case 'TSIndexedAccessType':
      addNote(out, `Also accepts the props of ${collapse(env.src.slice(type.start, type.end), 60)} (not listed)`)
      return
    case 'TSAnyKeyword': case 'TSUnknownKeyword': case 'TSObjectKeyword':
      addNote(out, 'Props are typed loosely (any/unknown/object); nothing to list', true)
      return
    default:
      addNote(out, `Props type is too complex to resolve statically: ${collapse(env.src.slice(type.start, type.end), 80)}`, true)
  }
}

function resolveNamed(name: string, args: N[], node: N, env: TypeEnv, out: PropsResult, seen: Set<string>, depth: number): void {
  if (!name) { addNote(out, 'Props type could not be read', true); return }
  const qualified = node.typeName?.type === 'TSQualifiedName'
  if (!qualified && env.interfaces.has(name)) {
    if (seen.has(name)) return
    seen.add(name)
    for (const decl of env.interfaces.get(name)!) {
      for (const m of decl.body.body) { const p = memberToProp(m, env, out); if (p) pushProp(out, p) }
      for (const ext of decl.extends ?? []) {
        const extName = typeRefName(ext.expression ?? ext.typeName)
        resolveNamed(extName, ext.typeParameters?.params ?? ext.typeArguments?.params ?? [], { ...ext, typeName: ext.expression ?? ext.typeName }, env, out, seen, depth + 1)
      }
    }
    return
  }
  if (!qualified && env.aliases.has(name)) {
    if (seen.has(name)) return
    seen.add(name)
    propsFromType(env.aliases.get(name)!.typeAnnotation, env, out, seen, depth + 1)
    return
  }
  if (PASS_THROUGH.has(name)) {
    const sub = emptyProps()
    if (args[0]) propsFromType(args[0], env, sub, seen, depth + 1)
    if (name === 'Partial') merge(out, sub, (p) => ({ ...p, required: false }))
    else if (name === 'Required') merge(out, sub, (p) => ({ ...p, required: true }))
    else merge(out, sub)
    if (name === 'PropsWithChildren') pushProp(out, { name: 'children', type: 'ReactNode', required: false })
    return
  }
  if (name === 'Omit' || name === 'Pick') {
    const sub = emptyProps()
    if (args[0]) propsFromType(args[0], env, sub, seen, depth + 1)
    const keys = literalValues(args[1], env)
    if (keys && 'values' in keys) {
      const set = new Set(keys.values)
      merge(out, sub, (p) => (set.has(p.name) === (name === 'Pick') ? p : undefined))
    } else {
      merge(out, sub)
      addNote(out, `${name}<…> keys could not be resolved; the listed props may include or miss some`, true)
    }
    return
  }
  if (name === 'VariantProps') {
    const q = args[0]
    const cva = q?.type === 'TSTypeQuery' && q.exprName?.type === 'Identifier' ? env.cvas.get(q.exprName.name) : undefined
    if (cva) for (const [prop, values] of Object.entries(cva)) pushProp(out, { name: prop, type: values.map((v) => `'${v}'`).join(' | '), required: false, values })
    else addNote(out, 'Variant props come from a cva() definition outside this file', true)
    return
  }
  if (NATIVE_PROPS.test(name)) {
    const arg = args[0]
    const tag = arg?.type === 'TSLiteralType' ? stringValue(arg.literal) : undefined
    if (arg?.type === 'TSTypeQuery') addNote(out, `Also accepts the props of ${collapse(env.src.slice(arg.start, arg.end).replace(/^typeof\s+/, ''), 40)} (not listed)`, true)
    else addNote(out, tag ? `Also accepts native <${tag}> attributes` : `Also accepts native element attributes (${name})`)
    return
  }
  if (!qualified && env.imported.has(name)) {
    if (args.length) addNote(out, `Props type ${name}<…> is imported and generic; not resolved`, true)
    else if (!out.propsRefs.includes(name)) out.propsRefs.push(name)
    return
  }
  addNote(out, `Props type ${qualified ? collapse(env.src.slice(node.start, node.end), 60) : name} is not declared in this file`, true)
}

/** Literal unions and enums declared in the file, by name */
export function typeValuesOf(name: string, env: TypeEnv): TypeValues | undefined {
  const en = env.enums.get(name)
  if (en) return { values: en, kind: 'enum' }
  const alias = env.aliases.get(name)
  if (!alias) return undefined
  const lit = literalValues(alias.typeAnnotation, env)
  return lit && 'values' in lit && lit.values.length ? { values: lit.values, kind: lit.kind } : undefined
}

/** Props of a named same-file interface or alias, for the linker to merge into components that import the type */
export function propsOfNamed(name: string, env: TypeEnv): PropsResult {
  const out = emptyProps()
  resolveNamed(name, [], { type: 'TSTypeReference', start: 0, end: 0, loc: { start: { line: 0, column: 0 }, end: { line: 0, column: 0 } }, typeName: { type: 'Identifier', name } }, env, out, new Set(), 0)
  return out
}

/** `PropTypes` declarations: `{ size: PropTypes.oneOf(['sm', 'md']).isRequired }` */
export function propsFromPropTypes(obj: N, src: string): PropInfo[] {
  const props: PropInfo[] = []
  if (obj.type !== 'ObjectExpression') return props
  for (const p of obj.properties) {
    if (p.type !== 'ObjectProperty') continue
    const name = keyName(p)
    if (name === undefined) continue
    let value = unwrap(p.value)
    let required = false
    if (value.type === 'MemberExpression' && value.property?.type === 'Identifier' && value.property.name === 'isRequired') { required = true; value = unwrap(value.object) }
    const prop: PropInfo = { name, required, type: collapse(src.slice(value.start, value.end), 80) }
    if (value.type === 'CallExpression' && value.callee?.property?.name === 'oneOf' && value.arguments[0]?.type === 'ArrayExpression') {
      const values: string[] = []
      for (const el of value.arguments[0].elements) {
        const s = el && (stringValue(el) ?? (el.type === 'NumericLiteral' ? String(el.value) : undefined))
        if (s === undefined) { values.length = 0; break }
        values.push(s)
      }
      if (values.length > 1) prop.values = values
    }
    props.push(prop)
  }
  return props
}
