/**
 * Vue single-file components (`.vue`). The script blocks go through the shared script pass for imports,
 * exports, types and route tables; this front end adds the component itself: its name, props (runtime,
 * type-based, `withDefaults`, class decorators), emits, and the components its template renders.
 * The template is read as text, so the counts are facts from the source; nothing is compiled or run.
 */
import { parse, type ParserPlugin } from '@babel/parser'
import type { PropInfo, SourceFile, VariantInfo } from '../../types'
import { emptyAnalysis, type ComponentAnalysis, type FileAnalysis, type JsxUse, type LanguageAnalyzer } from '../analysis'
import { analyzeScript } from '../react/analyzer'
import { calleeName, keyName, objectProp, stringValue, unwrap, type N } from '../react/ast'
import { literalValues, type TypeEnv } from '../react/props'
import { bagToRefs, collectClasses, collectCssVars, collectHex, type TokenBag } from '../react/tokens'
import { addClasses, addDecl, mergeDecls, stylesheetFacts, type VarDef } from '../style'
import type { StyleFacts } from '../analysis'
import type { StateDecls } from '../../types'
import { basename, deprecatedAbove, dirname, hashContent, normTag, pascalCase } from '../util'
import { PropsBuilder, defaultText, emitsFromRuntime, mixinRefs, text, typeArg, typeEnv, typeRefName, walk } from './options'
import { lineIndex, maskOutside, position, splitBlocks, walkTemplate, type Attr } from './sfc'

/** Vue's built-in components and elements that are not project components */
const BUILTINS = new Set(['template', 'slot', 'component', 'transition', 'transitiongroup', 'keepalive', 'teleport', 'suspense'])
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const DEFINE_CALLS = new Set(['defineComponent', 'extend', 'defineNuxtComponent'])
const CLASS_DECORATORS = new Set(['Component', 'Options'])
/** Template attributes that are directives or reserved, not props */
const NOT_PROPS = new Set(['key', 'ref', 'is', 'slot', 'slot-scope', 'scope'])

const camel = (s: string): string => s.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())

function sfcName(path: string): string {
  let base = basename(path).replace(/\.vue$/i, '')
  if (/^(index|page|default)$/i.test(base)) {
    const parent = basename(dirname(path))
    if (parent && !/^(src|app|pages|components)$/.test(parent)) base = parent
  }
  const name = pascalCase(base)
  return /^[A-Z]/.test(name) ? name : 'Component' + name
}

function parseScript(src: string, ts: boolean, jsx: boolean): N {
  const plugins: ParserPlugin[] = ['decorators-legacy']
  if (ts) plugins.push('typescript')
  if (jsx || !ts) plugins.push('jsx')
  return parse(src, {
    sourceType: 'module', plugins, errorRecovery: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true,
    allowSuperOutsideMethod: true, allowUndeclaredExports: true, attachComment: true,
  }) as unknown as N
}

interface Collected {
  name?: string
  /** Options object of `export default {…}`, `defineComponent({…})`, `Vue.extend({…})` or a class decorator */
  options?: N
  cls?: N
  site?: N
}

/** Finds the component definition of the plain `<script>` block */
function findDefinition(program: N): Collected {
  const consts = new Map<string, N>()
  for (const stmt of program.body as N[]) {
    const decl = stmt.type === 'ExportNamedDeclaration' && stmt.declaration ? stmt.declaration : stmt
    if (decl.type === 'VariableDeclaration') for (const d of decl.declarations) if (d.id.type === 'Identifier' && d.init) consts.set(d.id.name, d.init)
  }
  const fromExpr = (expr: N, site: N, depth = 0): Collected => {
    const e = unwrap(expr)
    if (e.type === 'ObjectExpression') return { options: e, site }
    if (e.type === 'CallExpression' && DEFINE_CALLS.has(calleeName(e.callee))) {
      const arg = e.arguments[0] && unwrap(e.arguments[0])
      if (arg?.type === 'ObjectExpression') return { options: arg, site }
      return { site }
    }
    if (e.type === 'Identifier' && depth < 2) { const init = consts.get(e.name); if (init) return fromExpr(init, site, depth + 1) }
    if (e.type === 'ClassDeclaration' || e.type === 'ClassExpression') {
      const out: Collected = { cls: e, site, name: e.id?.name }
      for (const dec of e.decorators ?? []) {
        const x = unwrap(dec.expression)
        const name = x.type === 'CallExpression' ? calleeName(x.callee) : calleeName(x)
        if (!CLASS_DECORATORS.has(name)) continue
        const arg = x.type === 'CallExpression' && x.arguments[0] && unwrap(x.arguments[0])
        if (arg && arg.type === 'ObjectExpression') out.options = arg
      }
      return out
    }
    return { site }
  }
  for (const stmt of program.body as N[]) if (stmt.type === 'ExportDefaultDeclaration') return fromExpr(stmt.declaration, stmt)
  return {}
}

/** Event names from `defineEmits` type literals: call signatures (`(e: 'close'): void`) and the 3.3 shorthand (`close: []`) */
function emitsFromType(type: N | undefined, env: TypeEnv, out: Set<string>, depth = 0): void {
  if (!type || depth > 4) return
  const fromLiteral = (t: N | undefined) => {
    const lit = t && literalValues(t, env)
    if (lit && 'values' in lit) for (const v of lit.values) out.add(v)
  }
  const members = (list: N[]) => {
    for (const m of list) {
      if (m.type === 'TSCallSignatureDeclaration') fromLiteral((m.parameters ?? m.params)?.[0]?.typeAnnotation?.typeAnnotation)
      else if (m.type === 'TSPropertySignature') { const k = keyName(m); if (k) out.add(k) }
    }
  }
  if (type.type === 'TSTypeLiteral') members(type.members)
  else if (type.type === 'TSFunctionType') fromLiteral((type.parameters ?? type.params)?.[0]?.typeAnnotation?.typeAnnotation)
  else if (type.type === 'TSIntersectionType' || type.type === 'TSUnionType') for (const t of type.types) emitsFromType(t, env, out, depth + 1)
  else if (type.type === 'TSTypeReference') {
    const name = typeRefName(type.typeName)
    for (const i of env.interfaces.get(name) ?? []) members(i.body.body)
    const alias = env.aliases.get(name)
    if (alias) emitsFromType(alias.typeAnnotation, env, out, depth + 1)
  }
}

/** Template attribute → the prop name it passes; undefined for directives that are not props */
export function attrProp(raw: string): string | undefined {
  let name = raw
  if (name.startsWith('v-on:')) return '@' + name.slice(5).split('.')[0]
  if (name.startsWith('@')) return '@' + name.slice(1).split('.')[0]
  if (name === 'v-model' || name.startsWith('v-model.')) return 'v-model'
  if (name.startsWith('v-model:')) return camel(name.slice(8).split('.')[0])
  if (name.startsWith('v-bind:')) name = name.slice(7)
  else if (name.startsWith(':')) name = name.slice(1)
  else if (name.startsWith('.')) name = name.slice(1)
  else if (name.startsWith('v-') || name.startsWith('#')) return undefined
  name = name.split('.')[0]
  if (!name || name.startsWith('[') || NOT_PROPS.has(name)) return undefined
  return name === 'class' || name === 'style' ? name : camel(name)
}

const QUOTED = /'([^']*)'|"([^"]*)"|`([^`$]*)`/g
function classTokens(attr: Attr, bag: TokenBag, names: Set<string>): void {
  if (attr.value === undefined) return
  if (attr.name === 'class') { collectClasses(attr.value, bag); addClasses(names, attr.value); return }
  QUOTED.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = QUOTED.exec(attr.value))) { const text = m[1] ?? m[2] ?? m[3] ?? ''; collectClasses(text, bag); addClasses(names, text) }
  // `:class="{ active: isActive, 'is-open': open }"`: unquoted object keys are class names too
  for (const k of attr.value.matchAll(/[{,]\s*([A-Za-z_][\w-]*)\s*:/g)) addClasses(names, k[1])
  // `` `pill pill--${tone}` ``: the static parts are classes, and `pill--` is a prefix for any `pill--…` class
  for (const t of attr.value.matchAll(/`([^`]*\$\{[^`]*)`/g)) addClasses(names, t[1].replace(/\$\{[^}]*\}/g, ' '))
  for (const k of attr.value.matchAll(/\$style\.([\w-]+)|\$style\[\s*['"]([\w-]+)['"]\s*\]/g)) addClasses(names, k[1] ?? k[2])
}

/** Elements that wrap the real root without rendering one */
const ROOT_WRAPPERS = new Set(['template', 'transition', 'transition-group', 'keep-alive', 'slot'])

/** Names read in a `:class` binding (`[className, { on: x }]` → className, x); matched against prop names later, so keywords and locals are harmless */
function classIdents(attr: Attr, out: Set<string>): void {
  if (attr.name === 'class' || !attr.value) return
  const code = attr.value.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, ' ').replace(/[{,]\s*[A-Za-z_$][\w$-]*\s*:/g, ' ')
  for (const m of code.matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/g)) out.add(m[0])
}

/**
 * Class names a computed property or method returns: `containerClass() { return ['input-container'] }`.
 * Only quoted strings that read as class lists are taken; the body is never run.
 */
function returnedClasses(script: string, name: string): string[] {
  const def = new RegExp(`(?:^|[\\s,{])${name.replace(/\$/g, '\\$')}\\s*(?:\\([^)]*\\)|:\\s*function\\s*\\([^)]*\\)|:\\s*\\([^)]*\\)\\s*=>)\\s*\\{`).exec(script)
  if (!def) return []
  let depth = 0, i = def.index + def[0].length - 1
  const start = i
  for (; i < script.length; i++) {
    if (script[i] === '{') depth++
    else if (script[i] === '}' && --depth === 0) break
  }
  // Classes added under a condition (`if (hasError) list.push('input-error')`) are states, not the default look
  const full = script.slice(start, i).replace(/\/\/[^\n]*/g, '')
  const cut = full.search(/\bif\s*\(|\?|&&|\|\||\.push\(|\bswitch\b/)
  const body = cut < 0 ? full : full.slice(0, cut)
  const out: string[] = []
  for (const m of body.matchAll(/'([^'\n]*)'|"([^"\n]*)"/g)) {
    const text = (m[1] ?? m[2] ?? '').trim()
    if (/^-?[A-Za-z_][\w-]*(\s+-?[A-Za-z_][\w-]*)*$/.test(text)) out.push(...text.split(/\s+/))
  }
  return out.slice(0, 30)
}

const VUE_SEMANTIC = new Set(['aria-modal', 'aria-haspopup', 'aria-expanded', 'aria-selected', 'aria-current', 'aria-pressed', 'aria-checked', 'aria-controls', 'href', '@click', 'v-on:click'])

export function analyzeVue(file: SourceFile): FileAnalysis {
  const out = emptyAnalysis('vue')
  const src = file.content
  const blocks = splitBlocks(src)
  const scripts = blocks.filter((b) => b.type === 'script')
  const template = blocks.find((b) => b.type === 'template')
  const styles = blocks.filter((b) => b.type === 'style')
  const starts = lineIndex(src)
  const at = (offset: number) => position(starts, offset)
  const notes: string[] = []
  let partial = false
  const note = (msg: string, isPartial = false) => { if (!notes.includes(msg)) notes.push(msg); if (isPartial) partial = true }

  if (!scripts.length && !template) {
    out.parsed = true
    out.unsupported = src.trim() ? 'No <template> or <script> block was found, so there is no component to analyse' : 'The file is empty'
    return out
  }

  // ── Script blocks: shared script pass, then the Vue-specific definition ───────
  const langs = scripts.map((b) => (typeof b.attrs.lang === 'string' ? b.attrs.lang.toLowerCase() : 'js'))
  const ts = langs.some((l) => l === 'ts' || l === 'tsx')
  const jsx = langs.some((l) => l === 'tsx' || l === 'jsx')
  for (const b of scripts) if (typeof b.attrs.src === 'string') note(`The script is loaded from ${b.attrs.src} and is not read here`, true)
  const setupBlock = scripts.find((b) => b.attrs.setup !== undefined)
  const scriptSrc = maskOutside(src, scripts.map((b) => ({ start: b.start, end: b.end })))
  const compName0 = sfcName(file.path)
  let compName = compName0
  let program: N | undefined
  let props = new PropsBuilder(typeEnv({ type: 'Program', body: [] } as unknown as N, scriptSrc, new Set()))
  const emits = new Set<string>()
  const mixins: string[] = []
  const localTags = new Map<string, { root: string; members: string[] }>()
  let defSite: number | undefined
  let defaultLocalName: string | undefined

  if (scripts.length) {
    const script = analyzeScript({ path: `${file.path}.${ts ? (jsx ? 'tsx' : 'ts') : jsx ? 'jsx' : 'js'}`, content: scriptSrc })
    if (script.error) note(`The script block could not be parsed (${script.error}), so imports and props are missing`, true)
    if (script.recovered) out.recovered = script.recovered
    const defaultLocal = script.exports.find((x) => x.name === 'default' && !x.from)?.local
    defaultLocalName = defaultLocal
    out.imports = script.imports
    out.exports = script.exports.filter((x) => x.name !== 'default')
    out.components = script.components.filter((c) => c.name !== defaultLocal)
    for (const k of ['jsx', 'lazy', 'dynamicImports', 'valueRefs', 'routes', 'styleImports', 'tokens', 'a11y'] as const) (out[k] as unknown[]) = script[k]
    out.members = script.members
    out.typeValues = script.typeValues
    out.propTypes = script.propTypes
    if (script.registrations) out.registrations = script.registrations
    if (script.vueOptions) out.vueOptions = script.vueOptions
    if (!script.error) {
      try { program = parseScript(scriptSrc, ts, jsx).program } catch { /* reported through script.error */ }
    }
  }

  if (program) {
    const env = typeEnv(program, scriptSrc, new Set(out.imports.map((i) => i.local)))
    props = new PropsBuilder(env)
    const def = findDefinition(program)
    if (def.site) defSite = def.site.start
    if (def.name) compName = def.name
    const opts = def.options
    const registerComponents = (node: N) => {
      const v = unwrap(node)
      if (v.type !== 'ObjectExpression') return
      for (const p of v.properties as N[]) {
        if (p.type === 'SpreadElement') { note(`Some registered components are spread in from ${text(scriptSrc, p.argument, 40)}`); continue }
        const key = keyName(p)
        if (key === undefined || p.type !== 'ObjectProperty') continue
        const val = unwrap(p.value)
        if (val.type === 'Identifier') localTags.set(normTag(key), { root: val.name, members: [] })
        else if (val.type === 'MemberExpression' && !val.computed && val.object.type === 'Identifier') localTags.set(normTag(key), { root: val.object.name, members: [val.property.name] })
        else {
          // Async registration: `Foo: () => import('./Foo.vue')`
          let source: string | undefined
          walk(val, (n) => { if (!source && (n.type === 'ImportExpression' || (n.type === 'CallExpression' && n.callee?.type === 'Import'))) source = stringValue(n.type === 'ImportExpression' ? n.source : n.arguments[0]) })
          if (source) {
            const local = `__async_${pascalCase(key)}`
            const pos = at(p.start)
            out.lazy.push({ local, source, line: pos.line, column: pos.column })
            localTags.set(normTag(key), { root: local, members: [] })
          }
        }
      }
    }
    if (opts) {
      const nameProp = objectProp(opts, 'name')
      const n = nameProp?.type === 'ObjectProperty' ? stringValue(nameProp.value) : undefined
      if (n) compName = pascalCase(n) || compName
      const pr = objectProp(opts, 'props')
      if (pr?.type === 'ObjectProperty') props.runtime(pr.value)
      const em = objectProp(opts, 'emits')
      if (em?.type === 'ObjectProperty') emitsFromRuntime(em.value, emits)
      const cs = objectProp(opts, 'components')
      if (cs?.type === 'ObjectProperty') registerComponents(cs.value)
      const mx = mixinRefs(opts, scriptSrc)
      mixins.push(...mx.names)
      if (mx.unreadable.length) note(`Mixins ${mx.unreadable.join(', ')} are built at runtime and are not read; their props are not listed`, true)
    }
    if (def.cls) {
      for (const m of def.cls.body.body as N[]) {
        if (m.type !== 'ClassProperty' && m.type !== 'ClassAccessorProperty') continue
        for (const dec of m.decorators ?? []) {
          const x = unwrap(dec.expression)
          const dn = x.type === 'CallExpression' ? calleeName(x.callee) : calleeName(x)
          if (dn !== 'Prop' && dn !== 'PropSync') continue
          const name = dn === 'PropSync' ? (x.arguments?.[0] && stringValue(x.arguments[0])) : keyName(m)
          if (!name) continue
          const prop: PropInfo = { name, required: false }
          const arg = x.type === 'CallExpression' ? x.arguments[dn === 'PropSync' ? 1 : 0] : undefined
          if (arg) props.definition(prop, arg)
          const ann = m.typeAnnotation?.typeAnnotation
          if (ann) {
            prop.type = text(scriptSrc, ann)
            const lit = literalValues(ann, env)
            if (lit && 'values' in lit && lit.values.length) prop.values = lit.values
            else if (lit && 'ref' in lit) props.res.refs[name] = lit.ref
          }
          props.add(prop)
        }
      }
    }

    // `<script setup>` macros
    const handled = new Set<N>()
    walk(program, (n) => {
      if (n.type !== 'CallExpression' || n.callee?.type !== 'Identifier' || handled.has(n)) return
      const callee: string = n.callee.name
      if (callee === 'defineProps') {
        const t = typeArg(n)
        if (t) props.typed(t)
        else if (n.arguments[0]) props.runtime(n.arguments[0])
      } else if (callee === 'withDefaults' && n.arguments[1]) {
        const inner = n.arguments[0] && unwrap(n.arguments[0])
        if (inner?.type === 'CallExpression' && inner.callee?.name === 'defineProps') {
          handled.add(inner)
          const t = typeArg(inner)
          if (t) props.typed(t)
          else if (inner.arguments[0]) props.runtime(inner.arguments[0])
          props.defaults(n.arguments[1])
        }
      } else if (callee === 'defineEmits') {
        const t = typeArg(n)
        if (t) emitsFromType(t, env, emits)
        else if (n.arguments[0]) emitsFromRuntime(n.arguments[0], emits)
      } else if (callee === 'defineOptions') {
        const o = n.arguments[0] && unwrap(n.arguments[0])
        const nameProp = o && objectProp(o, 'name')
        const nm = nameProp?.type === 'ObjectProperty' ? stringValue(nameProp.value) : undefined
        if (nm) compName = pascalCase(nm) || compName
      } else if (callee === 'defineModel') {
        const first = n.arguments[0] && unwrap(n.arguments[0])
        const name = (first && stringValue(first)) ?? 'modelValue'
        const optsArg = first && stringValue(first) !== undefined ? n.arguments[1] : n.arguments[0]
        const prop: PropInfo = { name, required: false }
        const t = typeArg(n)
        if (t) { prop.type = text(scriptSrc, t); const lit = literalValues(t, env); if (lit && 'values' in lit && lit.values.length) prop.values = lit.values }
        const o = optsArg && unwrap(optsArg)
        if (o?.type === 'ObjectExpression') {
          const r = objectProp(o, 'required')
          if (r?.type === 'ObjectProperty' && unwrap(r.value).type === 'BooleanLiteral') prop.required = unwrap(r.value).value
          const d = objectProp(o, 'default')
          if (d?.type === 'ObjectProperty') prop.defaultValue = defaultText(scriptSrc, d.value)
          const ty = objectProp(o, 'type')
          if (ty?.type === 'ObjectProperty' && !prop.type) props.ctor(prop, ty.value)
        }
        props.add(prop)
        emits.add(`update:${name}`)
      }
    })
    // Reactive props destructure: const { size = 'md' } = defineProps<Props>()
    for (const stmt of program.body as N[]) {
      if (stmt.type !== 'VariableDeclaration') continue
      for (const d of stmt.declarations as N[]) {
        const init = d.init && unwrap(d.init)
        if (!init || init.type !== 'CallExpression' || init.callee?.type !== 'Identifier') continue
        if (init.callee.name === 'defineProps' && d.id.type === 'ObjectPattern') {
          for (const p of d.id.properties as N[]) {
            if (p.type !== 'ObjectProperty' || p.value?.type !== 'AssignmentPattern') continue
            const name = keyName(p)
            const prop = name !== undefined ? props.res.props.find((x) => x.name === name) : undefined
            if (prop) prop.defaultValue = defaultText(scriptSrc, p.value.right)
          }
        }
        if (init.callee.name === 'defineAsyncComponent' && d.id.type === 'Identifier' && !out.lazy.some((l) => l.local === d.id.name)) {
          let source: string | undefined
          walk(init, (n) => { if (!source && (n.type === 'ImportExpression' || (n.type === 'CallExpression' && n.callee?.type === 'Import'))) source = stringValue(n.type === 'ImportExpression' ? n.source : n.arguments[0]) })
          if (source) { const pos = at(d.start); out.lazy.push({ local: d.id.name, source, line: pos.line, column: pos.column }) }
        }
      }
    }
  }

  // `this.$emit('x')`, `emit('x')` and template `$emit('x')` calls name events even when they are not declared
  const EMIT = /(?:\$emit|\bemit)\(\s*(['"`])([\w:.-]+)\1/g
  for (const text of [scriptSrc, template ? src.slice(template.start, template.end) : '']) {
    EMIT.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = EMIT.exec(text))) emits.add(m[2])
  }

  // Bindings a template tag can resolve to: script imports, registered components, same-file components
  for (const imp of out.imports) if (!imp.typeOnly && !localTags.has(normTag(imp.local))) localTags.set(normTag(imp.local), { root: imp.local, members: [] })
  for (const l of out.lazy) if (!localTags.has(normTag(l.local))) localTags.set(normTag(l.local), { root: l.local, members: [] })
  for (const c of out.components) if (!localTags.has(normTag(c.name))) localTags.set(normTag(c.name), { root: c.name, members: [] })

  // ── Template ─────────────────────────────────────────────────────────────────
  const uses: JsxUse[] = []
  const elements: Record<string, number> = {}
  const tokens: TokenBag = new Map()
  const classNames = new Set<string>()
  /** Classes on the outermost element: the one whose styles are the component's own look */
  let rootClasses: Set<string> | undefined
  const rootInline: StateDecls = {}
  const classProps = new Set<string>()
  let rootClassProps: Set<string> | undefined
  /** Classes on the outermost element's direct children: the field inside a wrapper `<div>` */
  const nearClasses = new Set<string>()
  const nearClassProps = new Set<string>()
  let nearTaken = false
  /** Open elements; true for those that count as a level (wrappers such as <template> do not) */
  const open: boolean[] = []
  const semantics = new Set<string>()
  const inline: StateDecls = {}
  const sig: string[] = []
  let tagCount = 0
  const self = normTag(compName)
  if (template) {
    const lang = typeof template.attrs.lang === 'string' ? template.attrs.lang.toLowerCase() : 'html'
    if (lang !== 'html') note(`The template is written in ${lang}, which is not read; rendered components are not counted`, true)
    else if (typeof template.attrs.src === 'string') note(`The template is loaded from ${template.attrs.src} and is not read here`, true)
    else {
      walkTemplate(src, template.start, template.end, (e) => {
        if (e.type === 'close') { if (!VOID.has(e.name.toLowerCase())) { sig.push(')'); open.pop() } return }
        const { tag } = e
        const lower = tag.name.toLowerCase()
        const isOpen = !tag.selfClosing && !VOID.has(lower)
        sig.push(isOpen ? `${lower}(` : lower)
        const level = open.filter(Boolean).length
        // Only the first classed child: the field inside a wrapper, not the popups and icons beside it
        if (rootClasses && level === 1 && !nearTaken && !ROOT_WRAPPERS.has(lower)) {
          for (const a of tag.attrs) if (a.name === 'class' || a.name === ':class' || a.name === 'v-bind:class') { nearTaken = true; classTokens(a, new Map(), nearClasses); classIdents(a, nearClassProps) }
        }
        if (isOpen) open.push(!ROOT_WRAPPERS.has(lower))
        tagCount++
        if (!rootClasses && !ROOT_WRAPPERS.has(lower)) {
          rootClasses = new Set()
          rootClassProps = new Set()
          for (const a of tag.attrs) {
            if (a.name === 'class' || a.name === ':class' || a.name === 'v-bind:class') { classTokens(a, new Map(), rootClasses); classIdents(a, rootClassProps) }
            else if (a.name === 'style' && a.value) for (const decl of a.value.split(';')) { const i = decl.indexOf(':'); if (i > 0) addDecl(rootInline, 'base', decl.slice(0, i), decl.slice(i + 1)) }
          }
        }
        for (const a of tag.attrs) {
          if (a.name === 'class' || a.name === ':class' || a.name === 'v-bind:class') { classTokens(a, tokens, classNames); classIdents(a, classProps) }
          else if ((a.name === 'style' || a.name === ':style') && a.value) {
            collectCssVars(a.value, tokens); collectHex(a.value, tokens)
            if (a.name === 'style') for (const decl of a.value.split(';')) { const i = decl.indexOf(':'); if (i > 0) addDecl(inline, 'base', decl.slice(0, i), decl.slice(i + 1)) }
          }
          if (/^[a-z][a-z0-9]*$/.test(tag.name)) {
            if (a.name === 'role' && a.value) semantics.add(`role=${a.value.trim()}`)
            else if (VUE_SEMANTIC.has(a.name) || VUE_SEMANTIC.has(a.name.replace(/^:|^v-bind:/, ''))) semantics.add(a.name.replace(/^:|^v-bind:/, '').replace(/^@click$|^v-on:click$/, 'onClick'))
            else if (a.name === 'type' && a.value && (lower === 'input' || lower === 'button')) semantics.add(`type=${a.value.trim()}`)
          }
        }
        let name = tag.name
        if (normTag(name) === 'component') {
          const is = tag.attrs.find((a) => a.name === 'is' || a.name === ':is' || a.name === 'v-bind:is')
          if (!is?.value) return
          if (is.name === 'is') name = is.value.replace(/^vue:/, '')
          else if (/^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/.test(is.value.trim())) name = is.value.trim()
          else return
        } else if (BUILTINS.has(normTag(name))) { if (normTag(name) === 'teleport') semantics.add('portal'); return }
        const isComponent = /^[A-Z]/.test(name) || name.includes('-') || name.includes('.')
        if (!isComponent) { if (/^[a-z][a-z0-9]*$/.test(lower)) elements[lower] = (elements[lower] ?? 0) + 1; return }
        const parts = name.split('.')
        if (normTag(parts[0]) === self && parts.length === 1) return
        const local = localTags.get(normTag(parts[0]))
        const pos = at(tag.start)
        const passed: string[] = []
        for (const a of tag.attrs) { const p = attrProp(a.name); if (p && !passed.includes(p)) passed.push(p) }
        if (local) uses.push({ tag: name, root: local.root, members: [...local.members, ...parts.slice(1)], line: pos.line, column: pos.column, props: passed })
        else if (parts.length === 1) uses.push({ tag: name, root: pascalCase(name), members: [], line: pos.line, column: pos.column, props: passed, via: 'global' })
      })
    }
  } else if (!/\brender\s*\(|\bh\(/.test(scriptSrc)) note('There is no <template> block; components rendered from a render function are not counted')

  const ownRules: NonNullable<StyleFacts['ownRules']> = {}
  const ownVars: Record<string, string> = {}
  const tokenDefs: VarDef[] = []
  for (const st of styles) {
    if (typeof st.attrs.src === 'string') continue
    const css = src.slice(st.start, st.end)
    const lang = typeof st.attrs.lang === 'string' ? st.attrs.lang.toLowerCase() : 'css'
    if (lang === 'css' || lang === 'scss' || lang === 'less' || lang === 'postcss' || lang === 'pcss') {
      const facts = stylesheetFacts(css, at(st.start).line - 1)
      tokenDefs.push(...facts.defs)
      for (const [key, decls] of Object.entries(facts.rules)) mergeDecls(Object.hasOwn(ownRules, key) ? ownRules[key] : (ownRules[key] = {}), decls)
      for (const [k, v] of Object.entries(facts.vars)) if (!Object.hasOwn(ownVars, k)) ownVars[k] = v
    }
    collectCssVars(css, tokens)
    collectHex(css, tokens)
    const APPLY = /@apply\s+([^;]+);/g
    let m: RegExpExecArray | null
    while ((m = APPLY.exec(css))) collectClasses(m[1], tokens)
  }

  // ── The component ────────────────────────────────────────────────────────────
  const res = props.res
  for (const n of res.notes) note(n)
  if (res.partial) partial = true
  const propList: PropInfo[] = res.props.map((p) => {
    const o: PropInfo = { name: p.name, required: p.required }
    if (p.type !== undefined) o.type = p.type
    if (p.defaultValue !== undefined) o.defaultValue = p.defaultValue
    if (p.values) o.values = p.values
    if (p.description) o.description = p.description
    return o
  })
  for (const ev of emits) if (!propList.some((p) => p.name === `@${ev}`)) propList.push({ name: `@${ev}`, type: 'event', required: false })
  if (emits.size) note('Props starting with @ are events the component emits')

  const variants: VariantInfo[] = []
  for (const p of propList) {
    if (!p.values || p.values.length < 2) continue
    variants.push({ prop: p.name, values: p.values, source: props.validator.has(p.name) ? 'validator' : res.enumProps.includes(p.name) ? 'enum' : 'union-type' })
  }

  const hooks = new Set<string>()
  const HOOK = /\b(use[A-Z][A-Za-z0-9]*)\s*\(/g
  let hm: RegExpExecArray | null
  while ((hm = HOOK.exec(scriptSrc))) hooks.add(hm[1])

  // The options object when there is one; otherwise the file's first block, since a `<script setup>` SFC is the whole file
  const firstBlock = Math.min(...[setupBlock?.tagStart, template?.tagStart].filter((n): n is number => n !== undefined), src.length)
  const site = at(defSite ?? (firstBlock < src.length ? firstBlock : 0))
  const signature = sig.join('')
  const comp: ComponentAnalysis = {
    name: compName,
    line: site.line,
    column: site.column,
    kind: 'sfc',
    loc: starts.length,
    props: propList,
    variants,
    hooks: [...hooks].sort(),
    elements,
    tokens: bagToRefs(tokens),
    jsx: uses,
    fingerprint: signature ? hashContent(signature) : '',
    jsxCount: tagCount,
    status: partial ? 'partial' : 'analyzed',
    notes,
  }
  if (Object.keys(res.refs).length) comp.propTypeRefs = res.refs
  if (res.propsRefs.length) comp.propsRefs = res.propsRefs
  if (compName !== compName0) comp.aliases = [compName0]
  if (mixins.length) comp.mixins = mixins
  const style: StyleFacts = { classes: [...classNames].slice(0, 120) }
  if (Object.keys(inline).length) style.inline = inline.base ?? {}
  if (Object.keys(ownRules).length) style.ownRules = ownRules
  // Classes a computed property or method returns count where its name is bound
  for (const name of classProps) {
    const found = returnedClasses(scriptSrc, name)
    if (!found.length) continue
    addClasses(classNames, found.join(' '))
    if (rootClassProps?.has(name)) for (const c of found) rootClasses?.add(c)
    if (nearClassProps.has(name)) for (const c of found) nearClasses.add(c)
  }
  style.classes = [...classNames].slice(0, 120)
  if (rootClasses) style.rootClasses = [...rootClasses].slice(0, 40)
  if (nearClasses.size) style.nearClasses = [...nearClasses].slice(0, 40)
  if (nearClassProps.size) style.nearClassProps = [...nearClassProps].slice(0, 20)
  if (rootInline.base) style.rootInline = rootInline.base
  if (classProps.size) style.classProps = [...classProps].slice(0, 40)
  if (rootClassProps?.size) style.rootClassProps = [...rootClassProps].slice(0, 20)
  if (Object.keys(ownVars).length) style.ownVars = ownVars
  if (tokenDefs.length) out.tokenDefs = tokenDefs
  if (src.includes('@deprecated')) {
    const lines = src.split('\n')
    let dep = deprecatedAbove(lines, site.line)
    if (!dep) {
      // `<script setup>` has no definition to sit above: a leading JSDoc block in the script counts
      const first = /^\s*\/\*\*([\s\S]*?)\*\//.exec(src.slice(setupBlock?.start ?? scripts[0]?.start ?? 0, setupBlock?.end ?? scripts[0]?.end ?? 0))
      if (first && /@deprecated\b/.test(first[1])) dep = deprecatedAbove(['/**' + first[1] + '*/', ''], 2)
    }
    if (dep) comp.deprecated = dep
  }
  if (style.classes.length || style.inline || style.ownRules || style.classProps) comp.style = style
  if (semantics.size) comp.semantics = [...semantics].sort()
  // Another component can mix in or extend this one by importing its default export, which is bound to compName
  if (out.vueOptions && defaultLocalName && out.vueOptions[defaultLocalName] && defaultLocalName !== compName) {
    out.vueOptions[compName] = out.vueOptions[defaultLocalName]
    delete out.vueOptions[defaultLocalName]
  }
  out.components = [comp, ...out.components.filter((c) => c.name !== compName)]
  out.exports.push({ name: 'default', local: compName })
  out.parsed = true
  return out
}

export const vueAnalyzer: LanguageAnalyzer = { id: 'vue-sfc', extensions: ['.vue'], analyze: analyzeVue }
