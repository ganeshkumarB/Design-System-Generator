/**
 * React + TypeScript front end. Parses one file with @babel/parser and extracts, from the syntax tree only,
 * its components, props, variants, JSX usage, imports/exports, hooks, token references, routes and static
 * accessibility findings. The analysed code is never executed, imported or evaluated.
 */
import { parse, type ParserPlugin } from '@babel/parser'
import type { ComponentKind, PropInfo, SourceFile, VariantInfo } from '../../types'
import { emptyAnalysis, type ComponentAnalysis, type FileAnalysis, type JsxUse, type LanguageAnalyzer } from '../analysis'
import { STYLE_EXTENSIONS, languageOf } from '../excludes'
import { optionExports } from '../vue/options'
import { basename, collapse, deprecatedAbove, dirname, extname, hashContent, pascalCase } from '../util'
import { attrsOf, checkElement, finishA11y, newA11yState, type JsxFrame } from './a11y'
import { calleeName, eachChild, isCapitalized, isExpressionWrapper, jsxNamePath, keyName, objectProp, some, staticKeys, stringValue, unwrap, type N } from './ast'
import { emptyProps, propsFromPropTypes, propsFromType, propsOfNamed, typeValuesOf, type PropsResult, type TypeEnv } from './props'
import { bagToRefs, collectClasses, collectCssVars, collectHex, type TokenBag } from './tokens'
import { addClasses, addDecl, inlineValue, kebab, stateOf, templateDecls, TEMPLATE_HOLE } from '../style'
import type { StyleFacts } from '../analysis'
import type { StateDecls, StyleState } from '../../types'

const CLASS_HELPERS = new Set(['clsx', 'cn', 'cx', 'classNames', 'classnames', 'twMerge', 'twJoin', 'cva', 'tv'])
const LAZY_HELPERS = new Set(['lazy', 'dynamic', 'loadable'])
const FC_TYPES = new Set(['FC', 'FunctionComponent', 'VFC', 'VoidFunctionComponent', 'ComponentType', 'NamedExoticComponent', 'ForwardRefExoticComponent', 'MemoExoticComponent'])
const RENDER_CALLS = new Set(['createElement', 'jsx', 'jsxs', 'jsxDEV', 'createPortal', 'cloneElement'])
const NO_HEX_ATTRS = /^(href|to|id|htmlFor|for|key|name|src|xlinkHref|aria-.*|data-.*)$/
const ROUTE_TARGET_KEYS = ['element', 'component', 'Component', 'lazy', 'children', 'render']

interface Draft {
  name: string
  kind: ComponentKind
  /** Node whose subtree belongs to the component */
  root: N
  /** Statement or declarator used for position and size */
  site: N
  fn?: N
  cls?: N
  styled?: { tag?: string; comp?: string[] }
  /** Identifier wrapped by memo()/withX() when it is not a component declared in this file */
  wraps?: string
  wrapNode?: N
  generic?: N
  idAnn?: N
  aliases: string[]
}

interface Classified { kind: ComponentKind; fn?: N; cls?: N; styled?: { tag?: string; comp?: string[] }; wraps?: N; generic?: N; strong: boolean }

const isImportCall = (n: N): boolean => (n.type === 'CallExpression' && n.callee?.type === 'Import') || n.type === 'ImportExpression'
const importSpec = (n: N): string | undefined => stringValue(n.type === 'ImportExpression' ? n.source : n.arguments?.[0])
const isFunction = (n: N | undefined): boolean => !!n && (n.type === 'ArrowFunctionExpression' || n.type === 'FunctionExpression' || n.type === 'FunctionDeclaration')

function isComponentClass(cls: N): boolean {
  const sup = cls.superClass && unwrap(cls.superClass)
  if (!sup) return false
  const name = sup.type === 'Identifier' ? sup.name : sup.type === 'MemberExpression' && sup.property?.type === 'Identifier' ? sup.property.name : ''
  return name === 'Component' || name === 'PureComponent'
}

/** Evidence that a capitalised function is a component: it produces JSX, React elements, a portal, or its children */
function looksLikeComponent(fn: N): boolean {
  return some(fn.body, (n) => {
    if (n.type === 'JSXElement' || n.type === 'JSXFragment') return true
    if (n.type === 'CallExpression' && RENDER_CALLS.has(calleeName(n.callee))) return true
    if (n.type === 'ReturnStatement' && n.argument) {
      const a = unwrap(n.argument)
      if (a.type === 'Identifier' && a.name === 'children') return true
      if (a.type === 'MemberExpression' && a.property?.type === 'Identifier' && a.property.name === 'children') return true
    }
    return false
  }) || (fn.body.type !== 'BlockStatement' && ((): boolean => {
    const a = unwrap(fn.body)
    return (a.type === 'Identifier' && a.name === 'children') || (a.type === 'MemberExpression' && a.property?.name === 'children')
  })())
}

/** `styled.div`, `styled(Button)`, `styled.div.attrs(…)`, `styled('div')` → the element or component being styled */
function styledBase(node: N | undefined): { tag?: string; comp?: string[]; node?: N } | null {
  if (!node) return null
  const n = unwrap(node)
  if (n.type === 'MemberExpression') {
    if (n.object.type === 'Identifier' && n.object.name === 'styled' && !n.computed && n.property.type === 'Identifier') return { tag: n.property.name }
    return styledBase(n.object)
  }
  if (n.type === 'CallExpression') {
    if (n.callee.type === 'Identifier' && n.callee.name === 'styled') {
      const a = n.arguments[0] && unwrap(n.arguments[0])
      if (!a) return null
      if (a.type === 'StringLiteral') return { tag: a.value }
      const path = memberNames(a)
      return path ? { comp: path, node: a } : null
    }
    return styledBase(n.callee)
  }
  return null
}

/** `a.b.c` → ['a', 'b', 'c'] for plain identifier chains */
function memberNames(node: N): string[] | undefined {
  const n = unwrap(node)
  if (n.type === 'Identifier') return [n.name]
  if (n.type === 'MemberExpression' && !n.computed && n.property.type === 'Identifier') {
    const left = memberNames(n.object)
    return left ? [...left, n.property.name] : undefined
  }
  return undefined
}

function classifyExpr(expr: N, depth = 0): Classified | null {
  const e = unwrap(expr)
  switch (e.type) {
    case 'ArrowFunctionExpression': return { fn: e, kind: 'arrow', strong: false }
    case 'FunctionExpression': return { fn: e, kind: 'function', strong: false }
    case 'ClassExpression': return isComponentClass(e) ? { cls: e, kind: 'class', strong: true } : null
    case 'TaggedTemplateExpression': {
      const base = styledBase(e.tag)
      return base ? { kind: 'styled', styled: base, generic: e.typeParameters?.params?.[0], strong: true } : null
    }
    case 'CallExpression': {
      const sb = styledBase(e.callee)
      if (sb) return { kind: 'styled', styled: sb, generic: e.typeParameters?.params?.[0], strong: true }
      const name = calleeName(e.callee)
      let kind: ComponentKind | null = null
      if (name === 'memo') kind = 'memo'
      else if (name === 'forwardRef') kind = 'forwardRef'
      else if (name === 'observer' || /^with[A-Z]/.test(name)) kind = 'hoc'
      else if (e.callee.type === 'CallExpression') {
        const inner = calleeName(e.callee.callee)
        if (inner === 'connect' || inner === 'compose' || /^with[A-Z]/.test(inner)) kind = 'hoc'
      }
      if (!kind || depth > 5) return null
      const arg = e.arguments[0] && unwrap(e.arguments[0])
      if (!arg) return null
      const generic = kind === 'forwardRef' ? e.typeParameters?.params?.[1] : kind === 'memo' ? e.typeParameters?.params?.[0] : undefined
      if (arg.type === 'Identifier') return isCapitalized(arg.name) ? { kind, wraps: arg, generic, strong: true } : null
      const inner = classifyExpr(arg, depth + 1)
      if (!inner) return null
      return { ...inner, kind, generic: inner.generic ?? generic, strong: inner.strong || kind !== 'hoc' }
    }
    default: return null
  }
}

/** `lazy(() => import('./X'))`, `dynamic(() => import('./X'))`, optionally `.then((m) => ({ default: m.Named }))` */
function lazyTarget(init: N): { source: string; named?: string; call: N } | null {
  const e = unwrap(init)
  if (e.type !== 'CallExpression' || !LAZY_HELPERS.has(calleeName(e.callee)) || !isFunction(e.arguments[0])) return null
  let call: N | undefined
  some(e.arguments[0], (n) => { if (isImportCall(n)) { call = n; return true } return false })
  if (!call) return null
  const source = importSpec(call)
  if (source === undefined) return null
  let named: string | undefined
  some(e.arguments[0], (n) => {
    if (n.type === 'CallExpression' && n.callee?.type === 'MemberExpression' && n.callee.property?.name === 'then' && isFunction(n.arguments[0])) {
      const param = n.arguments[0].params[0]
      if (param?.type === 'Identifier') {
        some(n.arguments[0].body, (m) => {
          if (m.type === 'MemberExpression' && m.object.type === 'Identifier' && m.object.name === param.name && !m.computed && m.property.type === 'Identifier') {
            if (m.property.name !== 'default') named = m.property.name
            return true
          }
          return false
        })
      }
      return true
    }
    return false
  })
  return { source, named, call }
}

function defaultName(path: string): string {
  let base = basename(path).replace(/\.[^.]+$/, '').replace(/\.(page|component|view|screen)$/i, '')
  if (/^(index|page|layout|route|default)$/i.test(base)) {
    const parent = basename(dirname(path))
    base = parent && !/^(src|app|pages)$/.test(parent) ? parent + (base.toLowerCase() === 'index' ? '' : '-' + base) : base
  }
  const name = pascalCase(base)
  return /^[A-Z]/.test(name) ? name : 'Default' + name
}

function joinRoute(parent: string | undefined, child: string): string {
  if (child.startsWith('/') || parent === undefined) return child
  if (!child) return parent
  return parent.replace(/\/$/, '') + '/' + child
}

/** First component tag inside an expression: the route target of `element: <Layout><Page /></Layout>` is `Layout` */
function firstComponentTag(node: N): { root: string; members: string[] } | undefined {
  let found: { root: string; members: string[] } | undefined
  some(node, (n) => {
    if (n.type !== 'JSXElement') return false
    const path = jsxNamePath(n.openingElement.name)
    if (path && (path.length > 1 || isCapitalized(path[0])) && !/^(Suspense|Fragment|StrictMode|ErrorBoundary)$/.test(path[path.length - 1])) {
      found = { root: path[0], members: path.slice(1) }
      return true
    }
    return false
  })
  return found
}

/** Normalised JSX structure: tags, attribute names and nesting; text and values are ignored */
function jsxSignature(node: N): string {
  if (node.type === 'JSXElement') {
    const open = node.openingElement
    const names: string[] = []
    for (const a of open.attributes) names.push(a.type === 'JSXSpreadAttribute' ? '...' : a.name?.name?.name ?? a.name?.name ?? '?')
    names.sort()
    const kids = childSignatures(node.children)
    return `${(jsxNamePath(open.name) ?? ['?']).join('.')}[${names.join(',')}]${kids ? `(${kids})` : ''}`
  }
  if (node.type === 'JSXFragment') return `<>(${childSignatures(node.children)})`
  return ''
}

function childSignatures(children: N[]): string {
  const parts: string[] = []
  for (const c of children) {
    if (c.type === 'JSXElement' || c.type === 'JSXFragment') parts.push(jsxSignature(c))
    else if (c.type === 'JSXExpressionContainer' || c.type === 'JSXSpreadChild') collectNestedJsx(c.expression, parts)
  }
  return parts.join(',')
}

function collectNestedJsx(node: N, parts: string[]): void {
  if (node.type === 'JSXElement' || node.type === 'JSXFragment') { parts.push(jsxSignature(node)); return }
  eachChild(node, (child) => collectNestedJsx(child, parts))
}

function parseSource(path: string, src: string): N {
  const ext = extname(path)
  const ts = ext === '.ts' || ext === '.tsx' || ext === '.mts' || ext === '.cts'
  const plugins: ParserPlugin[] = ['decorators-legacy']
  if (ts) plugins.push('typescript')
  else if (/^\s*(\/\/|\/\*)\s*@flow\b/m.test(src.slice(0, 400))) plugins.push('flow')
  if (ext !== '.ts' && ext !== '.mts' && ext !== '.cts') plugins.push('jsx')
  return parse(src, {
    sourceType: 'module', plugins, errorRecovery: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true,
    allowSuperOutsideMethod: true, allowUndeclaredExports: true, allowNewTargetOutsideFunction: true, attachComment: true,
  }) as unknown as N
}

const SEMANTIC_ATTRS = ['aria-modal', 'aria-haspopup', 'aria-expanded', 'aria-selected', 'aria-current', 'aria-pressed', 'aria-checked', 'aria-controls', 'href', 'onClick']

const attrValue = (a: N | undefined): N | undefined => (a?.value?.type === 'JSXExpressionContainer' ? unwrap(a.value.expression) : a?.value)

/** Static entries of a `style` or `sx` object; nested `'&:hover': {…}` objects set that state */
function inlineStyle(obj: N, target: StateDecls, state: StyleState, depth: number): void {
  if (obj?.type !== 'ObjectExpression' || depth > 1) return
  for (const p of obj.properties) {
    if (p.type !== 'ObjectProperty' || p.computed) continue
    const key = p.key.type === 'Identifier' ? p.key.name : p.key.type === 'StringLiteral' ? p.key.value : undefined
    if (!key) continue
    const v = unwrap(p.value)
    if (v.type === 'ObjectExpression') { if (/^&?:|^&\[|^&\./.test(key)) inlineStyle(v, target, stateOf(key.replace(/^&/, '')), depth + 1); continue }
    const prop = key.startsWith('--') ? key : kebab(key)
    if (v.type === 'NumericLiteral') addDecl(target, state, prop, inlineValue(prop, v.value))
    else { const text = stringValue(v); if (text !== undefined) addDecl(target, state, prop, text) }
  }
}

export function analyzeScript(file: SourceFile): FileAnalysis {
  const out = emptyAnalysis(languageOf(file.path))
  const src = file.content
  if (/\.component\.ts$/.test(file.path) && /@Component\s*\(/.test(src)) {
    out.unsupported = 'Angular components are not analysed yet'
    return out
  }
  const hasDeprecated = src.includes('@deprecated')
  let srcLines: string[] | undefined
  let ast: N
  try {
    ast = parseSource(file.path, src)
  } catch (e) {
    out.error = collapse(e instanceof Error ? e.message : String(e), 200)
    return out
  }
  out.parsed = true
  if (ast.errors?.length) out.recovered = collapse(String(ast.errors[0].message ?? ast.errors[0]), 160)
  const program: N = ast.program

  // ── Pass 1: top-level bindings, imports, exports, type declarations ──────────
  const env: TypeEnv = { src, interfaces: new Map(), aliases: new Map(), enums: new Map(), imported: new Set(), objectMaps: new Map(), constArrays: new Map(), cvas: new Map() }
  const topVars = new Map<string, { init: N; idAnn?: N; site: N; isDefault?: boolean }>()
  const topFns = new Map<string, { fn: N; site: N }>()
  const topClasses = new Map<string, { cls: N; site: N }>()
  const propTypesOf = new Map<string, N>()
  const defaultPropsOf = new Map<string, N>()
  const consumed = new Set<N>()
  /** `const Tabs = Object.assign(TabsRoot, {…})`: Tabs is another name for TabsRoot */
  const assignAliases: Array<{ name: string; base: N }> = []
  const importLocals = new Set<string>()
  const fallbackName = defaultName(file.path)

  const addMember = (owner: string, prop: string, target: string) => { (out.members[owner] ??= {})[prop] = target }

  const declareVar = (name: string, init: N | null | undefined, idAnn: N | undefined, site: N, exported: boolean) => {
    if (exported) out.exports.push({ name, local: name })
    if (!init) return
    const value = unwrap(init)
    // CommonJS: const X = require('./x')
    if (value.type === 'CallExpression' && value.callee.type === 'Identifier' && value.callee.name === 'require') {
      const source = stringValue(value.arguments[0])
      if (source !== undefined) { out.imports.push({ source, kind: 'default', local: name }); importLocals.add(name); env.imported.add(name) }
      return
    }
    topVars.set(name, { init, idAnn, site })
    if (value.type === 'ObjectExpression') {
      const keys = staticKeys(value)
      if (keys && keys.length >= 2) env.objectMaps.set(name, keys)
      if (isCapitalized(name)) {
        for (const p of value.properties) {
          if (p.type !== 'ObjectProperty') continue
          const k = keyName(p)
          const v = unwrap(p.value)
          if (k && isCapitalized(k) && v.type === 'Identifier') addMember(name, k, v.name)
        }
      }
    } else if (value.type === 'ArrayExpression' && value.elements.length >= 2 && value.elements.every((el: N | null) => el && stringValue(el) !== undefined)) {
      env.constArrays.set(name, value.elements.map((el: N) => stringValue(el)!))
    } else if (value.type === 'CallExpression') {
      const callee = calleeName(value.callee)
      if (callee === 'cva' || callee === 'tv') {
        const config = callee === 'cva' ? value.arguments[1] : value.arguments[0]
        const variants = config && objectProp(unwrap(config), 'variants')
        if (variants?.type === 'ObjectProperty' && variants.value.type === 'ObjectExpression') {
          const map: Record<string, string[]> = {}
          for (const p of variants.value.properties) {
            const k = p.type === 'ObjectProperty' ? keyName(p) : undefined
            const keys = k && staticKeys(unwrap(p.value))
            if (k && keys && keys.length) map[k] = keys
          }
          if (Object.keys(map).length) env.cvas.set(name, map)
        }
      } else if (callee === 'assign' && value.callee.type === 'MemberExpression' && value.callee.object?.name === 'Object' && value.arguments.length >= 2) {
        // const Tabs = Object.assign(TabsRoot, { List: TabsList })
        const base = unwrap(value.arguments[0])
        const extra = unwrap(value.arguments[1])
        if (extra.type === 'ObjectExpression') {
          for (const p of extra.properties) {
            if (p.type !== 'ObjectProperty') continue
            const k = keyName(p)
            const v = unwrap(p.value)
            if (k && v.type === 'Identifier') addMember(name, k, v.name)
          }
        }
        if (base.type === 'Identifier') assignAliases.push({ name, base })
      }
    }
  }

  const exportDefaultExpr = (expr: N, site: N) => {
    const e = unwrap(expr)
    if (e.type === 'Identifier') { out.exports.push({ name: 'default', local: e.name }); consumed.add(e); return }
    let name = fallbackName
    while (topVars.has(name) || topFns.has(name) || topClasses.has(name)) name += 'Default'
    topVars.set(name, { init: expr, site, isDefault: true })
    out.exports.push({ name: 'default', local: name })
  }

  const handleTop = (stmt: N, exported: boolean) => {
    switch (stmt.type) {
      case 'ImportDeclaration': {
        const source: string = stmt.source.value
        if (source.includes('?')) return
        if (STYLE_EXTENSIONS.includes(extname(source))) {
          if (!out.styleImports.includes(source)) out.styleImports.push(source)
          for (const s of stmt.specifiers) if (s.type !== 'ImportSpecifier') (out.styleBindings ??= {})[s.local.name] = source
          return
        }
        for (const s of stmt.specifiers) {
          const typeOnly = stmt.importKind === 'type' || s.importKind === 'type' || stmt.importKind === 'typeof'
          const local: string = s.local.name
          if (s.type === 'ImportDefaultSpecifier') out.imports.push({ source, kind: 'default', local, ...(typeOnly ? { typeOnly } : {}) })
          else if (s.type === 'ImportNamespaceSpecifier') out.imports.push({ source, kind: 'namespace', local, ...(typeOnly ? { typeOnly } : {}) })
          else {
            const imported = s.imported.type === 'Identifier' ? s.imported.name : s.imported.value
            out.imports.push({ source, kind: imported === 'default' ? 'default' : 'named', ...(imported === 'default' ? {} : { imported }), local, ...(typeOnly ? { typeOnly } : {}) })
          }
          env.imported.add(local)
          if (!typeOnly) importLocals.add(local)
        }
        return
      }
      case 'ExportAllDeclaration':
        if (stmt.exported) out.exports.push({ name: stmt.exported.name ?? stmt.exported.value, from: stmt.source.value, imported: '*' })
        else out.exports.push({ name: '*', from: stmt.source.value })
        return
      case 'ExportNamedDeclaration': {
        if (stmt.declaration) { handleTop(stmt.declaration, true); return }
        for (const s of stmt.specifiers) {
          const name: string = s.exported.type === 'Identifier' ? s.exported.name : s.exported.value
          if (stmt.source) {
            if (s.type === 'ExportNamespaceSpecifier') out.exports.push({ name, from: stmt.source.value, imported: '*' })
            else if (s.type === 'ExportDefaultSpecifier') out.exports.push({ name, from: stmt.source.value, imported: 'default' })
            else out.exports.push({ name, from: stmt.source.value, imported: s.local.type === 'Identifier' ? s.local.name : s.local.value })
          } else if (s.local) out.exports.push({ name, local: s.local.name })
        }
        return
      }
      case 'ExportDefaultDeclaration': {
        const d: N = stmt.declaration
        if (d.type === 'FunctionDeclaration' || d.type === 'ClassDeclaration') {
          const name: string = d.id?.name ?? fallbackName
          if (d.type === 'FunctionDeclaration') topFns.set(name, { fn: d, site: stmt })
          else topClasses.set(name, { cls: d, site: stmt })
          out.exports.push({ name: 'default', local: name })
        } else if (!d.type.startsWith('TS')) exportDefaultExpr(d, stmt)
        return
      }
      case 'VariableDeclaration':
        if (stmt.declare) return
        for (const decl of stmt.declarations) {
          if (decl.id.type === 'Identifier') declareVar(decl.id.name, decl.init, decl.id.typeAnnotation, stmt.declarations.length === 1 ? stmt : decl, exported)
          else if (decl.id.type === 'ObjectPattern' && decl.init) {
            const value = unwrap(decl.init)
            const isRequire = value.type === 'CallExpression' && value.callee.type === 'Identifier' && value.callee.name === 'require'
            const source = isRequire ? stringValue(value.arguments[0]) : undefined
            for (const p of decl.id.properties) {
              if (p.type !== 'ObjectProperty' || p.value.type !== 'Identifier') continue
              if (exported) out.exports.push({ name: p.value.name, local: p.value.name })
              const imported = keyName(p)
              if (source !== undefined && imported) { out.imports.push({ source, kind: 'named', imported, local: p.value.name }); importLocals.add(p.value.name); env.imported.add(p.value.name) }
            }
          }
        }
        return
      case 'FunctionDeclaration':
        if (!stmt.id) return
        topFns.set(stmt.id.name, { fn: stmt, site: stmt })
        if (exported) out.exports.push({ name: stmt.id.name, local: stmt.id.name })
        return
      case 'ClassDeclaration':
        if (!stmt.id) return
        topClasses.set(stmt.id.name, { cls: stmt, site: stmt })
        if (exported) out.exports.push({ name: stmt.id.name, local: stmt.id.name })
        return
      case 'TSInterfaceDeclaration': {
        const list = env.interfaces.get(stmt.id.name) ?? []
        list.push(stmt)
        env.interfaces.set(stmt.id.name, list)
        if (exported) out.exports.push({ name: stmt.id.name, local: stmt.id.name })
        return
      }
      case 'TSTypeAliasDeclaration':
        env.aliases.set(stmt.id.name, stmt)
        if (exported) out.exports.push({ name: stmt.id.name, local: stmt.id.name })
        return
      case 'TSEnumDeclaration': {
        const members: N[] = stmt.members ?? stmt.body?.members ?? []
        env.enums.set(stmt.id.name, members.map((m) => stringValue(m.initializer) ?? (m.id.type === 'Identifier' ? m.id.name : m.id.value)))
        if (exported) out.exports.push({ name: stmt.id.name, local: stmt.id.name })
        return
      }
      case 'ExpressionStatement': {
        const e: N = stmt.expression
        if (e.type !== 'AssignmentExpression' || e.operator !== '=' || e.left.type !== 'MemberExpression' || e.left.computed) return
        const path = memberNames(e.left)
        if (!path) return
        const right = unwrap(e.right)
        if (path[0] === 'module' && path[1] === 'exports' && path.length === 2) {
          if (right.type === 'ObjectExpression') {
            for (const p of right.properties) {
              const k = p.type === 'ObjectProperty' ? keyName(p) : undefined
              const v = k ? unwrap(p.value) : undefined
              if (k && v?.type === 'Identifier') { out.exports.push({ name: k, local: v.name }); consumed.add(v) }
            }
          } else exportDefaultExpr(e.right, stmt)
          return
        }
        if ((path[0] === 'exports' && path.length === 2) || (path[0] === 'module' && path[1] === 'exports' && path.length === 3)) {
          const name = path[path.length - 1]
          if (right.type === 'Identifier') { out.exports.push({ name, local: right.name }); consumed.add(right) }
          else if (!topVars.has(name)) { topVars.set(name, { init: e.right, site: stmt }); out.exports.push({ name, local: name }) }
          return
        }
        if (path.length !== 2) return
        const [owner, prop] = path
        consumed.add(e.left.object)
        if (prop === 'propTypes') { propTypesOf.set(owner, right); return }
        if (prop === 'defaultProps') { defaultPropsOf.set(owner, right); return }
        if (prop === 'displayName' || prop === 'contextTypes') return
        if (!isCapitalized(owner) || !isCapitalized(prop)) return
        if (right.type === 'Identifier') { addMember(owner, prop, right.name); consumed.add(right) }
        else { topVars.set(`${owner}.${prop}`, { init: e.right, site: stmt }); addMember(owner, prop, `${owner}.${prop}`) }
        return
      }
    }
  }
  for (const stmt of program.body) handleTop(stmt, false)

  // ── Pass 2: component detection ───────────────────────────────────────────────
  const drafts: Draft[] = []
  const draftByName = new Map<string, Draft>()
  const addDraft = (d: Draft) => { drafts.push(d); draftByName.set(d.name, d) }
  const pendingWraps: Array<{ name: string; c: Classified; v: { init: N; idAnn?: N; site: N; isDefault?: boolean } }> = []
  const exportedLocals = new Set(out.exports.filter((x) => x.local).map((x) => x.local!))

  for (const [name, { fn, site }] of topFns) {
    if (isCapitalized(name) && fn.body && looksLikeComponent(fn)) addDraft({ name, kind: 'function', root: fn, site, fn, aliases: [] })
  }
  for (const [name, { cls, site }] of topClasses) {
    if (isCapitalized(name) && isComponentClass(cls)) addDraft({ name, kind: 'class', root: cls, site, cls, aliases: [] })
  }
  for (const [name, v] of topVars) {
    if (!isCapitalized(name)) continue
    const lazy = lazyTarget(v.init)
    if (lazy) {
      out.lazy.push({ local: name, source: lazy.source, ...(lazy.named ? { named: lazy.named } : {}), line: lazy.call.loc.start.line, column: lazy.call.loc.start.column + 1 })
      consumed.add(lazy.call)
      continue
    }
    const c = classifyExpr(v.init)
    if (!c) continue
    if (c.wraps) { pendingWraps.push({ name, c, v }); continue }
    const fcAnnotated = v.idAnn?.typeAnnotation?.type === 'TSTypeReference' && FC_TYPES.has(v.idAnn.typeAnnotation.typeName?.right?.name ?? v.idAnn.typeAnnotation.typeName?.name)
    if (c.fn && !c.strong && !fcAnnotated && !looksLikeComponent(c.fn)) continue
    addDraft({ name, kind: c.kind, root: unwrap(v.init), site: v.site, fn: c.fn, cls: c.cls, styled: c.styled, generic: c.generic, idAnn: v.idAnn, aliases: [] })
  }
  for (const { name, c, v } of pendingWraps) {
    const inner: string = c.wraps!.name
    let target = draftByName.get(inner)
    if (!target) {
      // memo(Inner) / withX(Inner) is itself evidence that a local function is a component
      const fn = topFns.get(inner)
      const cls = topClasses.get(inner)
      const variable = topVars.get(inner)
      const cv = variable ? classifyExpr(variable.init) : null
      if (fn?.fn.body) target = { name: inner, kind: 'function', root: fn.fn, site: fn.site, fn: fn.fn, aliases: [] }
      else if (cls) target = { name: inner, kind: 'class', root: cls.cls, site: cls.site, cls: cls.cls, aliases: [] }
      else if (variable && cv && !cv.wraps) target = { name: inner, kind: cv.kind, root: unwrap(variable.init), site: variable.site, fn: cv.fn, cls: cv.cls, styled: cv.styled, generic: cv.generic, idAnn: variable.idAnn, aliases: [] }
      if (target) addDraft(target)
    }
    if (target) {
      consumed.add(c.wraps!)
      if (target.kind === 'function' || target.kind === 'arrow' || target.kind === 'class') target.kind = c.kind
      if (!target.generic && c.generic) target.generic = c.generic
      if (v.isDefault) {
        for (const x of out.exports) if (x.local === name) x.local = target.name
      } else if (!exportedLocals.has(target.name) && !target.name.includes('.')) {
        // The wrapped name is the public one: `const Button = memo(ButtonBase)` is listed as Button
        draftByName.delete(target.name)
        target.aliases.push(target.name)
        target.name = name
        draftByName.set(name, target)
      } else target.aliases.push(name)
      continue
    }
    if (env.imported.has(inner) || out.lazy.some((l) => l.local === inner)) {
      consumed.add(c.wraps!)
      addDraft({ name, kind: c.kind, root: unwrap(v.init), site: v.site, wraps: inner, wrapNode: c.wraps, generic: c.generic, aliases: [] })
    }
  }
  for (const { name, base } of assignAliases) {
    const target = draftByName.get(base.name)
    if (!target) continue
    consumed.add(base)
    if (!exportedLocals.has(target.name)) {
      draftByName.delete(target.name)
      target.aliases.push(target.name)
      if (out.members[target.name]) out.members[name] = { ...out.members[target.name], ...out.members[name] }
      target.name = name
      draftByName.set(name, target)
    } else target.aliases.push(name)
  }
  drafts.sort((a, b) => a.site.start - b.site.start)
  const compRoots = new Map<N, number>()
  drafts.forEach((d, i) => compRoots.set(d.root, i))

  // ── Pass 3: one walk over the file ────────────────────────────────────────────
  const interesting = new Set<string>(importLocals)
  for (const d of drafts) { interesting.add(d.name); for (const a of d.aliases) interesting.add(a) }
  for (const l of out.lazy) interesting.add(l.local)

  const n = drafts.length
  const compLocals: Array<Set<string>> = drafts.map(() => new Set())
  const compRefs: Array<Set<string>> = drafts.map(() => new Set())
  const compTokens: TokenBag[] = drafts.map(() => new Map())
  const compHooks: Array<Set<string>> = drafts.map(() => new Set())
  const compElements: Array<Record<string, number>> = drafts.map(() => ({}))
  const compJsx: JsxUse[][] = drafts.map(() => [])
  const compJsxCount: number[] = Array.from({ length: n }, () => 0)
  const compSig: string[][] = drafts.map(() => [])
  const compMaps: Array<Map<string, string[]>> = drafts.map(() => new Map())
  const compMapUses: Array<Array<[string, string]>> = drafts.map(() => [])
  const compAccessed: Array<Set<string>> = drafts.map(() => new Set())
  const compClassNames: Array<Set<string>> = drafts.map(() => new Set())
  const compModuleKeys: Array<Map<string, Set<string>>> = drafts.map(() => new Map())
  const compInline: StateDecls[] = drafts.map(() => ({}))
  const compSemantics: Array<Set<string>> = drafts.map(() => new Set())
  /** Class names in top-level constants, written in a class context (`cva(…)`) or not (`const sizes = { sm: 'h-8' }`) */
  const moduleClassNamesCtx = new Map<string, Set<string>>()
  const moduleClassNamesAny = new Map<string, Set<string>>()
  const styleBindings = out.styleBindings ?? {}
  const propsParam: Array<string | undefined> = drafts.map((d) => {
    const p = d.fn?.params[0]
    const inner = p?.type === 'AssignmentPattern' ? p.left : p
    return inner?.type === 'Identifier' ? inner.name : undefined
  })
  const moduleShadow = new Set<string>()
  const moduleJsx: JsxUse[] = []
  const moduleTokens = new Map<string, TokenBag>()
  /** Utility classes in module-level constants (`const sizes = { sm: 'h-8 px-3' }`), applied to components that use the constant in a class context */
  const moduleClasses = new Map<string, TokenBag>()
  const compClassRefs: Array<Set<string>> = drafts.map(() => new Set())
  const valueRefs = new Set<string>()
  const a11y = newA11yState(src)
  const frames: JsxFrame[] = []
  const routeStack: string[] = []
  const st = { comp: -1, fnDepth: 0, jsxDepth: 0, classDepth: 0, attr: '', top: '' }

  const declare = (name: string) => {
    if (st.comp >= 0) compLocals[st.comp].add(name)
    else if (st.fnDepth > 0) moduleShadow.add(name)
  }
  const bag = (): TokenBag | undefined => {
    if (st.comp >= 0) return compTokens[st.comp]
    if (!st.top) return undefined
    let b = moduleTokens.get(st.top)
    if (!b) { b = new Map(); moduleTokens.set(st.top, b) }
    return b
  }
  const onString = (text: string) => {
    const classContext = st.attr === 'className' || st.attr === 'class' || st.classDepth > 0
    if (st.comp >= 0) { if (classContext) addClasses(compClassNames[st.comp], text) }
    else if (st.top) {
      const map = classContext ? moduleClassNamesCtx : st.classDepth === 0 ? moduleClassNamesAny : undefined
      if (map) { let set = map.get(st.top); if (!set) { set = new Set(); map.set(st.top, set) } addClasses(set, text) }
    }
    if (text.length < 4) return
    if (st.comp < 0 && st.top && st.classDepth === 0) {
      let cb = moduleClasses.get(st.top)
      if (!cb) { cb = new Map(); moduleClasses.set(st.top, cb) }
      collectClasses(text, cb)
    }
    const b = bag()
    if (!b) return
    collectCssVars(text, b)
    if (!NO_HEX_ATTRS.test(st.attr)) collectHex(text, b)
    if (st.attr === 'className' || st.attr === 'class' || st.classDepth > 0) collectClasses(text, b)
  }
  const pushUse = (use: JsxUse) => { if (st.comp >= 0) compJsx[st.comp].push(use); else moduleJsx.push(use) }
  const identRef = (node: N) => {
    const name: string = node.name
    if (st.comp >= 0) {
      compRefs[st.comp].add(name)
      if (st.attr === 'className' || st.attr === 'class' || st.classDepth > 0) compClassRefs[st.comp].add(name)
    }
    if (!interesting.has(name) || consumed.has(node)) return
    if (st.comp >= 0 ? compLocals[st.comp].has(name) : moduleShadow.has(name)) return
    if (st.comp >= 0 && (drafts[st.comp].name === name || drafts[st.comp].aliases.includes(name))) return
    valueRefs.add(name)
  }

  const visitPattern = (p: N | null | undefined): void => {
    if (!p) return
    switch (p.type) {
      case 'Identifier': declare(p.name); return
      case 'ObjectPattern':
        for (const prop of p.properties) {
          if (prop.type === 'RestElement') visitPattern(prop.argument)
          else { if (prop.computed) visit(prop.key); visitPattern(prop.value) }
        }
        return
      case 'ArrayPattern': for (const el of p.elements) visitPattern(el); return
      case 'RestElement': visitPattern(p.argument); return
      case 'AssignmentPattern': visitPattern(p.left); visit(p.right); return
      case 'TSParameterProperty': visitPattern(p.parameter); return
      default: visit(p)
    }
  }

  const visitFunction = (fn: N) => {
    st.fnDepth++
    for (const param of fn.params) visitPattern(param)
    if (fn.body) visit(fn.body)
    st.fnDepth--
  }

  const visitJsxElement = (el: N) => {
    const open: N = el.openingElement
    const path = jsxNamePath(open.name)
    const { attrs, spread } = attrsOf(open)
    const html = !!path && path.length === 1 && !isCapitalized(path[0])
    const tag = path ? path.join('.') : open.name.type === 'JSXNamespacedName' ? `${open.name.namespace.name}:${open.name.name.name}` : '?'
    const frame: JsxFrame = { tag, html: html || !path, attrs, spread }
    const ci = st.comp
    if (ci >= 0) {
      compJsxCount[ci]++
      if (html) compElements[ci][tag] = (compElements[ci][tag] ?? 0) + 1
      if (st.jsxDepth === 0) compSig[ci].push(jsxSignature(el))
    }
    if (path && !html && path[0] !== 'this') {
      pushUse({ tag, root: path[0], members: path.slice(1), line: open.loc.start.line, column: open.loc.start.column + 1, props: [...attrs.keys()] })
    }
    // <Route path="…" element={<Page />} /> and <Route component={Page} />
    if (path && path[path.length - 1] === 'Route') {
      const p = attrs.has('path') ? stringValue(attrs.get('path')!.value?.type === 'JSXExpressionContainer' ? unwrap(attrs.get('path')!.value.expression) : attrs.get('path')!.value) : attrs.has('index') ? '' : undefined
      const parent = [...frames].reverse().find((f) => f.routePath !== undefined)?.routePath
      if (p !== undefined) {
        frame.routePath = joinRoute(parent, p)
        let target: { root: string; members: string[] } | undefined
        const elementAttr = attrs.get('element') ?? attrs.get('render') ?? attrs.get('children')
        const compAttr = attrs.get('component') ?? attrs.get('Component')
        const compExpr = compAttr?.value?.type === 'JSXExpressionContainer' ? memberNames(compAttr.value.expression) : undefined
        if (compExpr) target = { root: compExpr[0], members: compExpr.slice(1) }
        else if (elementAttr?.value) target = firstComponentTag(elementAttr.value)
        if (attrs.has('path') || target) out.routes.push({ path: frame.routePath || '/', line: open.loc.start.line, ...(target ? { target } : {}) })
      }
      const compAttr = attrs.get('component') ?? attrs.get('Component')
      const compExpr = compAttr?.value?.type === 'JSXExpressionContainer' ? memberNames(compAttr.value.expression) : undefined
      if (compExpr && isCapitalized(compExpr[compExpr.length - 1])) {
        pushUse({ tag: compExpr.join('.'), root: compExpr[0], members: compExpr.slice(1), line: compAttr!.loc.start.line, column: compAttr!.loc.start.column + 1, props: [], via: 'route' })
      }
    }
    checkElement(a11y, el, frame, frames, ci)
    if (ci >= 0) {
      for (const name of ['style', 'sx']) {
        const v = attrs.get(name)?.value
        if (v?.type === 'JSXExpressionContainer') inlineStyle(unwrap(v.expression), compInline[ci], 'base', 0)
      }
      if (html) {
        const sem = compSemantics[ci]
        const role = stringValue(attrValue(attrs.get('role')))
        if (role) sem.add(`role=${role}`)
        for (const a of SEMANTIC_ATTRS) if (attrs.has(a)) sem.add(a)
        const type = stringValue(attrValue(attrs.get('type')))
        if (type && (tag === 'input' || tag === 'button')) sem.add(`type=${type}`)
      }
    }

    const prevAttr = st.attr
    st.jsxDepth++
    for (const a of open.attributes) {
      if (a.type === 'JSXSpreadAttribute') { st.attr = ''; visit(a.argument); continue }
      st.attr = a.name?.type === 'JSXIdentifier' ? a.name.name : ''
      if (a.value) visit(a.value)
    }
    st.attr = ''
    frames.push(frame)
    for (const c of el.children) visit(c)
    frames.pop()
    st.jsxDepth--
    st.attr = prevAttr
  }

  const visitMember = (node: N) => {
    // Flatten a.b.c once, at the outermost member expression
    const names: string[] = []
    let cur: N = node
    const computedProps: N[] = []
    while ((cur.type === 'MemberExpression' || cur.type === 'OptionalMemberExpression')) {
      if (!cur.computed && cur.property.type === 'Identifier') names.unshift(cur.property.name)
      else if (cur.computed && cur.property.type === 'StringLiteral') names.unshift(cur.property.value)
      else { names.length = 0; computedProps.push(cur.property) }
      cur = unwrap(cur.object)
    }
    const rootName = cur.type === 'Identifier' ? cur.name : cur.type === 'ThisExpression' ? 'this' : ''
    if (st.comp >= 0 && rootName && Object.hasOwn(styleBindings, rootName) && !compLocals[st.comp].has(rootName)) {
      const keys = compModuleKeys[st.comp].get(rootName) ?? new Set<string>()
      keys.add(names[0] ?? '*')
      compModuleKeys[st.comp].set(rootName, keys)
    }
    if (rootName && names.length) {
      const full = [rootName, ...names]
      const ti = full.findIndex((s, i) => i <= 2 && (s === 'theme' || s === 'tokens'))
      if (ti >= 0 && full.length - ti >= 3) {
        const b = bag()
        if (b) { const key = `theme-path|${full.slice(ti).join('.')}`; b.set(key, (b.get(key) ?? 0) + 1) }
      }
      if (st.comp >= 0) {
        if (rootName === propsParam[st.comp]) compAccessed[st.comp].add(names[0])
        else if (rootName === 'this' && names[0] === 'props' && names[1] && drafts[st.comp].cls) compAccessed[st.comp].add(names[1])
      }
    }
    // sizes[size] / sizes[props.size]
    if (node.computed && st.comp >= 0) {
      const obj = unwrap(node.object)
      const prop = unwrap(node.property)
      if (obj.type === 'Identifier') {
        if (prop.type === 'Identifier') compMapUses[st.comp].push([obj.name, prop.name])
        else if (prop.type === 'MemberExpression' && !prop.computed && prop.object.type === 'Identifier' && prop.object.name === propsParam[st.comp]) compMapUses[st.comp].push([obj.name, prop.property.name])
      }
    }
    for (const p of computedProps) visit(p)
    if (cur.type === 'Identifier') identRef(cur)
    else visit(cur)
  }

  function visit(node: N): void {
    const ci = compRoots.get(node)
    if (ci !== undefined && st.comp !== ci) {
      const prev = { comp: st.comp, jsxDepth: st.jsxDepth }
      st.comp = ci
      st.jsxDepth = 0
      visitNode(node)
      st.comp = prev.comp
      st.jsxDepth = prev.jsxDepth
      return
    }
    visitNode(node)
  }

  function visitNode(node: N): void {
    switch (node.type) {
      case 'Identifier': identRef(node); return
      case 'StringLiteral': onString(node.value); return
      case 'TemplateElement': onString(node.value.cooked ?? node.value.raw ?? ''); return
      case 'JSXText': case 'JSXEmptyExpression': case 'JSXIdentifier': case 'ThisExpression': case 'NumericLiteral': case 'BooleanLiteral': case 'NullLiteral': case 'RegExpLiteral':
      case 'ImportDeclaration': case 'ExportAllDeclaration': case 'BreakStatement': case 'ContinueStatement': case 'EmptyStatement': case 'Import': case 'Super':
        return
      case 'ExportNamedDeclaration': if (node.declaration) visit(node.declaration); return
      case 'ExportDefaultDeclaration': if (node.declaration.type !== 'Identifier') visit(node.declaration); return
      case 'JSXElement': visitJsxElement(node); return
      case 'JSXFragment':
        if (st.comp >= 0 && st.jsxDepth === 0) compSig[st.comp].push(jsxSignature(node))
        st.jsxDepth++
        for (const c of node.children) visit(c)
        st.jsxDepth--
        return
      case 'FunctionDeclaration':
        if (node.id && compRoots.get(node) === undefined) declare(node.id.name)
        visitFunction(node)
        return
      case 'FunctionExpression': case 'ArrowFunctionExpression':
        visitFunction(node)
        return
      case 'ObjectMethod': case 'ClassMethod': case 'ClassPrivateMethod':
        if (node.computed) visit(node.key)
        if (node.decorators) for (const d of node.decorators) visit(d)
        visitFunction(node)
        return
      case 'ClassDeclaration': case 'ClassExpression':
        if (node.id && compRoots.get(node) === undefined) declare(node.id.name)
        if (node.superClass) visit(node.superClass)
        if (node.decorators) for (const d of node.decorators) visit(d)
        visit(node.body)
        return
      case 'ClassProperty': case 'ClassPrivateProperty': case 'ClassAccessorProperty':
        if (node.computed) visit(node.key)
        if (node.value) visit(node.value)
        return
      case 'VariableDeclarator': {
        visitPattern(node.id)
        if (!node.init) return
        if (st.comp >= 0 && node.id.type === 'Identifier') {
          const keys = staticKeys(unwrap(node.init))
          if (keys && keys.length >= 2) compMaps[st.comp].set(node.id.name, keys)
        }
        visit(node.init)
        return
      }
      case 'CatchClause': visitPattern(node.param); visit(node.body); return
      case 'AssignmentExpression':
        if (node.left.type === 'MemberExpression' || node.left.type === 'OptionalMemberExpression') visit(node.left)
        visit(node.right)
        return
      case 'LabeledStatement': visit(node.body); return
      case 'MemberExpression': case 'OptionalMemberExpression': visitMember(node); return
      case 'ObjectProperty':
        if (node.computed) visit(node.key)
        visit(node.value)
        return
      case 'ObjectExpression': {
        let pushed = false
        const pathProp = objectProp(node, 'path')
        const hasTarget = ROUTE_TARGET_KEYS.some((k) => objectProp(node, k))
        const compProp = objectProp(node, 'component') ?? objectProp(node, 'Component')
        const compPath = compProp?.type === 'ObjectProperty' ? memberNames(compProp.value) : undefined
        const routeLike = hasTarget && (pathProp || objectProp(node, 'index'))
        if (routeLike) {
          let target: { root: string; members: string[] } | undefined
          const elementProp = objectProp(node, 'element') ?? objectProp(node, 'render')
          if (compPath && isCapitalized(compPath[compPath.length - 1])) target = { root: compPath[0], members: compPath.slice(1) }
          else if (elementProp?.type === 'ObjectProperty') target = firstComponentTag(elementProp.value)
          const p = pathProp?.type === 'ObjectProperty' ? stringValue(unwrap(pathProp.value)) : undefined
          if (p !== undefined) {
            const full = joinRoute(routeStack[routeStack.length - 1], p)
            out.routes.push({ path: full || '/', line: node.loc.start.line, ...(target ? { target } : {}) })
            routeStack.push(full)
            pushed = true
          }
          if (compPath && isCapitalized(compPath[compPath.length - 1])) {
            pushUse({ tag: compPath.join('.'), root: compPath[0], members: compPath.slice(1), line: compProp!.loc.start.line, column: compProp!.loc.start.column + 1, props: [], via: 'route' })
          } else if (compProp?.type === 'ObjectProperty') {
            // vue-router: `component: () => import('./pages/Home.vue')` renders that file's default export
            const fn = unwrap(compProp.value)
            const body = isFunction(fn) ? (fn.body.type === 'BlockStatement' ? fn.body.body.find((x: N) => x.type === 'ReturnStatement')?.argument : fn.body) : undefined
            const call = body && unwrap(body)
            const source = call && isImportCall(call) ? importSpec(call) : undefined
            if (source !== undefined) {
              out.lazy.push({ local: '', source, line: compProp.loc.start.line, column: compProp.loc.start.column + 1 })
              consumed.add(call)
            }
          }
        }
        for (const p of node.properties) visit(p)
        if (pushed) routeStack.pop()
        return
      }
      case 'CallExpression': case 'OptionalCallExpression': case 'NewExpression': case 'ImportExpression': {
        if (isImportCall(node)) {
          const spec = importSpec(node)
          if (spec !== undefined && !consumed.has(node) && !out.dynamicImports.includes(spec)) out.dynamicImports.push(spec)
          return
        }
        const name = calleeName(node.callee)
        if (LAZY_HELPERS.has(name)) {
          // lazy() that is not bound to a top-level name: `{ home: lazy(() => import('./Home')) }`
          const target = lazyTarget(node)
          if (target && !consumed.has(target.call)) {
            out.lazy.push({ local: '', source: target.source, ...(target.named ? { named: target.named } : {}), line: target.call.loc.start.line, column: target.call.loc.start.column + 1 })
            consumed.add(target.call)
          }
        }
        if (st.comp >= 0 && /^use[A-Z0-9]/.test(name)) compHooks[st.comp].add(name)
        if (st.comp >= 0 && name === 'createPortal') compSemantics[st.comp].add('portal')
        if (name === 'createElement' && node.arguments[0]) {
          const first = unwrap(node.arguments[0])
          const path = memberNames(first)
          if (path && isCapitalized(path[path.length - 1])) {
            const propsArg = node.arguments[1] && unwrap(node.arguments[1])
            pushUse({ tag: path.join('.'), root: path[0], members: path.slice(1), line: node.loc.start.line, column: node.loc.start.column + 1, props: (propsArg && staticKeys(propsArg)) || [] })
            consumed.add(first)
          } else if (first.type === 'StringLiteral' && st.comp >= 0) {
            compElements[st.comp][first.value] = (compElements[st.comp][first.value] ?? 0) + 1
            compJsxCount[st.comp]++
          }
        }
        const helper = CLASS_HELPERS.has(name)
        visit(node.callee)
        if (helper) st.classDepth++
        for (const a of node.arguments) visit(a)
        if (helper) st.classDepth--
        return
      }
      case 'TaggedTemplateExpression': visit(node.tag); visit(node.quasi); return
      default:
        if (node.type.startsWith('TS')) {
          if (isExpressionWrapper(node.type) && node.expression) visit(node.expression)
          return
        }
        eachChild(node, visit)
    }
  }

  for (const stmt of program.body) {
    const inner: N = (stmt.type === 'ExportNamedDeclaration' || stmt.type === 'ExportDefaultDeclaration') && stmt.declaration ? stmt.declaration : stmt
    if (inner.type === 'VariableDeclaration') {
      for (const decl of inner.declarations) {
        st.top = decl.id.type === 'Identifier' ? decl.id.name : ''
        visit(decl)
      }
    } else {
      st.top = inner.type === 'FunctionDeclaration' && inner.id ? inner.id.name : ''
      visit(stmt)
    }
  }
  finishA11y(a11y)
  out.a11y = a11y.findings

  // ── Pass 4: assemble components ───────────────────────────────────────────────
  const visibleUses = (uses: JsxUse[], locals: Set<string>) => uses.filter((u) => !locals.has(u.root))
  out.jsx = visibleUses(moduleJsx, moduleShadow)
  out.valueRefs = [...valueRefs].sort()

  drafts.forEach((d, ci) => {
    const res: PropsResult = emptyProps()
    const notes: string[] = []
    let partial = false
    const p0 = d.fn?.params[0]
    const param: N | undefined = p0?.type === 'AssignmentPattern' ? p0.left : p0
    let typeNode: N | undefined = param?.typeAnnotation?.typeAnnotation ?? d.generic
    if (!typeNode && d.idAnn?.typeAnnotation?.type === 'TSTypeReference') typeNode = d.idAnn.typeAnnotation.typeParameters?.params?.[0]
    if (!typeNode && d.cls) typeNode = d.cls.superTypeParameters?.params?.[0]
    if (typeNode) propsFromType(typeNode, env, res)

    // Destructuring: names and defaults
    let pattern: N | undefined = param?.type === 'ObjectPattern' ? param : undefined
    if (!pattern && param?.type === 'Identifier' && d.fn?.body?.type === 'BlockStatement') {
      for (const s of d.fn.body.body) {
        if (s.type !== 'VariableDeclaration') continue
        for (const decl of s.declarations) {
          if (decl.id.type === 'ObjectPattern' && decl.init?.type === 'Identifier' && decl.init.name === param.name) pattern = decl.id
        }
      }
    }
    const propNames = new Set<string>()
    let rest = false
    const addInferred = (name: string, defaultValue?: string) => {
      propNames.add(name)
      let prop = res.props.find((p) => p.name === name)
      if (!prop) { prop = { name, required: false }; res.props.push(prop) }
      if (defaultValue !== undefined && prop.defaultValue === undefined) prop.defaultValue = defaultValue
    }
    if (pattern) {
      for (const p of pattern.properties) {
        if (p.type === 'RestElement') { rest = true; continue }
        const name = keyName(p)
        if (name === undefined) continue
        addInferred(name, p.value.type === 'AssignmentPattern' ? collapse(src.slice(p.value.right.start, p.value.right.end), 60) : undefined)
      }
    }
    for (const name of compAccessed[ci]) if (name !== 'children' || !typeNode) addInferred(name)

    const staticMember = (key: string): N | undefined => {
      for (const m of d.cls?.body.body ?? []) if (m.type === 'ClassProperty' && m.static && keyName(m) === key && m.value) return unwrap(m.value)
      return undefined
    }
    const ownNames = [d.name, ...d.aliases]
    const propTypes = staticMember('propTypes') ?? ownNames.map((nm) => propTypesOf.get(nm)).find(Boolean)
    if (propTypes) {
      for (const p of propsFromPropTypes(propTypes, src)) {
        const existing = res.props.find((q) => q.name === p.name)
        if (!existing) res.props.push(p)
        else if (existing.type === undefined) { existing.type = p.type; existing.required = p.required; if (p.values) existing.values = p.values }
      }
    }
    const defaults = staticMember('defaultProps') ?? ownNames.map((nm) => defaultPropsOf.get(nm)).find(Boolean)
    if (defaults?.type === 'ObjectExpression') {
      for (const p of defaults.properties) {
        const k = p.type === 'ObjectProperty' ? keyName(p) : undefined
        const prop = k ? res.props.find((q) => q.name === k) : undefined
        if (prop && prop.defaultValue === undefined) prop.defaultValue = collapse(src.slice(p.value.start, p.value.end), 60)
      }
    }
    for (const p of res.props) propNames.add(p.name)

    notes.push(...res.notes)
    partial = res.partial
    if (rest) notes.push('Remaining props are forwarded with a rest spread')
    if (!typeNode && !propTypes && (d.fn || d.cls) && res.props.length && (out.language === 'tsx' || out.language === 'ts')) {
      notes.push('No props type annotation; props are inferred from destructuring and usage')
    }
    if (d.kind === 'styled' && !typeNode) notes.push(d.styled?.tag ? `Styled <${d.styled.tag}>; accepts that element's attributes` : `Styled wrapper around ${d.styled?.comp?.join('.')}; accepts its props`)
    if (d.wraps) { notes.push(`Wraps ${d.wraps}; its props come from the wrapped component and are not listed`); partial = true }

    // Variants
    const variants: VariantInfo[] = []
    const addVariant = (v: VariantInfo) => { if (!variants.some((x) => x.prop === v.prop)) variants.push(v) }
    for (const p of res.props) {
      if (p.values && p.values.length > 1) addVariant({ prop: p.name, values: p.values, source: res.enumProps.includes(p.name) ? 'enum' : 'union-type' })
    }
    for (const [name, map] of env.cvas) {
      if (!compRefs[ci].has(name)) continue
      for (const [prop, values] of Object.entries(map)) {
        addVariant({ prop, values, source: 'cva' })
        if (!res.props.some((p) => p.name === prop)) res.props.push({ name: prop, required: false, values })
      }
    }
    for (const [mapName, prop] of compMapUses[ci]) {
      if (!propNames.has(prop) || compLocals[ci].has(mapName) && !compMaps[ci].has(mapName)) continue
      const keys = compMaps[ci].get(mapName) ?? env.objectMaps.get(mapName)
      if (keys && keys.length >= 2) addVariant({ prop, values: keys, source: 'object-map' })
    }

    // Tokens: own strings, plus module-level constants the component references
    const tokens: TokenBag = new Map(compTokens[ci])
    for (const [binding, b] of moduleTokens) {
      if (!compRefs[ci].has(binding)) continue
      for (const [k, c] of b) tokens.set(k, (tokens.get(k) ?? 0) + c)
    }

    for (const binding of compClassRefs[ci]) {
      if (compLocals[ci].has(binding)) continue
      for (const [k, c] of moduleClasses.get(binding) ?? []) if (!tokens.has(k)) tokens.set(k, c)
    }

    const jsx = visibleUses(compJsx[ci], compLocals[ci])
    const elements = compElements[ci]
    if (d.styled?.tag) elements[d.styled.tag] = (elements[d.styled.tag] ?? 0) + 1
    if (d.styled?.comp) jsx.push({ tag: d.styled.comp.join('.'), root: d.styled.comp[0], members: d.styled.comp.slice(1), line: d.site.loc.start.line, column: d.site.loc.start.column + 1, props: [], via: 'hoc' })
    if (d.wraps) jsx.push({ tag: d.wraps, root: d.wraps, members: [], line: d.wrapNode!.loc.start.line, column: d.wrapNode!.loc.start.column + 1, props: [], via: 'hoc' })

    // Style facts: class names from the component and the constants it uses, CSS module keys, own declarations
    const classes = new Set(compClassNames[ci])
    for (const [binding, set] of moduleClassNamesCtx) if (compRefs[ci].has(binding) && !compLocals[ci].has(binding)) for (const c of set) classes.add(c)
    for (const binding of compClassRefs[ci]) if (!compLocals[ci].has(binding)) for (const c of moduleClassNamesAny.get(binding) ?? []) classes.add(c)
    const style: StyleFacts = { classes: [...classes].slice(0, 120) }
    if (compModuleKeys[ci].size) style.moduleKeys = Object.fromEntries([...compModuleKeys[ci]].map(([b, k]) => [b, [...k].sort()]))
    if (d.kind === 'styled' && d.root?.type === 'TaggedTemplateExpression') {
      // An interpolation in a value becomes a hole (that declaration is dropped); one standing alone between
      // declarations (a mixin such as `${focusRing}`) becomes a separator, so the next declaration survives
      const parts: string[] = d.root.quasi.quasis.map((q: N) => q.value.cooked ?? q.value.raw ?? '')
      const css = parts.reduce((acc, part, i) => (i === 0 ? part : acc + (/(^|[;{}])\s*$/.test(acc) ? ';' : TEMPLATE_HOLE) + part), '')
      const decls = templateDecls(css)
      if (Object.keys(decls).length) style.styled = decls
    }
    if (Object.keys(compInline[ci]).length) style.inline = compInline[ci].base ?? {}
    for (const [state, decls] of Object.entries(compInline[ci]) as Array<[StyleState, Record<string, string[]>]>) {
      if (state === 'base') continue
      const target = (style.styled ??= {})
      for (const [prop, values] of Object.entries(decls)) for (const v of values) addDecl(target, state, prop, v)
    }

    const sig = compSig[ci].join('|')
    const comp: ComponentAnalysis = {
      name: d.name,
      line: d.site.loc.start.line,
      column: d.site.loc.start.column + 1,
      kind: d.kind,
      loc: d.site.loc.end.line - d.site.loc.start.line + 1,
      props: res.props.map(cleanProp),
      variants,
      hooks: [...compHooks[ci]].sort(),
      elements,
      tokens: bagToRefs(tokens),
      jsx,
      fingerprint: sig ? hashContent(sig) : '',
      jsxCount: compJsxCount[ci],
      status: partial ? 'partial' : 'analyzed',
      notes,
    }
    if (Object.keys(res.refs).length) comp.propTypeRefs = res.refs
    if (res.propsRefs.length) comp.propsRefs = res.propsRefs
    if (d.aliases.length) comp.aliases = d.aliases
    if (hasDeprecated) {
      const dep = deprecatedAbove(srcLines ??= src.split('\n'), comp.line)
      if (dep) comp.deprecated = dep
    }
    if (style.classes.length || style.moduleKeys || style.styled || style.inline) comp.style = style
    if (compSemantics[ci].size) comp.semantics = [...compSemantics[ci]].sort()
    out.components.push(comp)
  })

  // Exported types the linker may need for components in other files
  for (const x of out.exports) {
    if (!x.local || x.from) continue
    const values = typeValuesOf(x.local, env)
    if (values) { out.typeValues[x.local] = values; continue }
    if (env.interfaces.has(x.local) || env.aliases.has(x.local)) {
      const r = propsOfNamed(x.local, env)
      if (r.props.length || r.propsRefs.length) {
        out.propTypes[x.local] = { props: r.props.map(cleanProp), notes: r.notes, partial: r.partial || r.propsRefs.length > 0, ...(Object.keys(r.refs).length ? { propTypeRefs: r.refs } : {}) }
      }
    }
  }
  const registrations = componentRegistrations(src)
  if (registrations.length) out.registrations = registrations
  if (/\b(props|mixins|extends)\s*:/.test(src)) {
    const opts = optionExports(program, env, out.exports.find((x) => x.name === 'default' && !x.from)?.local)
    if (Object.keys(opts).length) out.vueOptions = opts
  }
  return out
}

const REGISTRATION = /\.component\(\s*(['"`])([A-Za-z][\w-]*)\1\s*,\s*([A-Za-z_$][\w$]*)\s*[,)]/g

/** Vue global registrations, `app.component('MyButton', MyButton)` or `Vue.component('my-button', MyButton)`, read from the text */
export function componentRegistrations(src: string): Array<{ name: string; local: string; line: number }> {
  if (src.indexOf('.component(') < 0) return []
  const found: Array<{ name: string; local: string; line: number }> = []
  REGISTRATION.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = REGISTRATION.exec(src))) {
    let line = 1
    for (let i = 0; i < m.index; i++) if (src.charCodeAt(i) === 10) line++
    found.push({ name: m[2], local: m[3], line })
  }
  return found
}

function cleanProp(p: PropInfo): PropInfo {
  const out: PropInfo = { name: p.name, required: p.required }
  if (p.type !== undefined) out.type = p.type
  if (p.defaultValue !== undefined) out.defaultValue = p.defaultValue
  if (p.values) out.values = p.values
  if (p.description) out.description = p.description
  return out
}

export const reactAnalyzer: LanguageAnalyzer = {
  id: 'react-typescript',
  extensions: ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', '.mts', '.cts'],
  analyze: analyzeScript,
}
