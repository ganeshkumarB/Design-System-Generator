/**
 * Minimal helpers over the Babel AST. Nodes are treated as loosely typed records: the analyzer only reads
 * a handful of well-known fields, and a hand-written walker keeps the engine free of extra dependencies.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type N = { type: string; start: number; end: number; loc: { start: { line: number; column: number }; end: { line: number; column: number } }; [key: string]: any }

const SKIP_KEYS = new Set([
  'type', 'start', 'end', 'loc', 'range', 'extra', 'leadingComments', 'trailingComments', 'innerComments', 'comments', 'tokens', 'errors',
  'typeAnnotation', 'typeParameters', 'returnType', 'superTypeParameters', 'implements', 'typeArguments', 'predicate',
])

/** Calls `cb` for every child node, skipping type-level syntax, comments and positions */
export function eachChild(node: N, cb: (child: N, key: string) => void): void {
  for (const key in node) {
    if (SKIP_KEYS.has(key)) continue
    const value = node[key]
    if (!value || typeof value !== 'object') continue
    if (Array.isArray(value)) {
      for (const item of value) if (item && typeof item.type === 'string') cb(item, key)
    } else if (typeof value.type === 'string') cb(value, key)
  }
}

/** Depth-first search with early exit; `test` returning true stops the walk. `skip` prunes a subtree. */
export function some(node: N, test: (n: N) => boolean, skip?: (n: N) => boolean): boolean {
  if (test(node)) return true
  let found = false
  eachChild(node, (child) => {
    if (found || (skip && skip(child))) return
    if (some(child, test, skip)) found = true
  })
  return found
}

const WRAPPERS = new Set(['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression', 'TSTypeAssertion', 'ParenthesizedExpression', 'TSInstantiationExpression', 'TypeCastExpression'])

/** Strips `as X`, `satisfies X`, `!` and parentheses */
export function unwrap(node: N): N {
  let n = node
  while (n && WRAPPERS.has(n.type) && n.expression) n = n.expression
  return n
}

export function isExpressionWrapper(type: string): boolean { return WRAPPERS.has(type) }

/** `memo` for `memo(...)`, `React.memo(...)`; '' when the callee is anything else */
export function calleeName(callee: N | undefined): string {
  if (!callee) return ''
  const c = unwrap(callee)
  if (c.type === 'Identifier') return c.name
  if ((c.type === 'MemberExpression' || c.type === 'OptionalMemberExpression') && !c.computed && c.property?.type === 'Identifier') return c.property.name
  return ''
}

/** Static string of a string literal or an expression-free template literal */
export function stringValue(node: N | null | undefined): string | undefined {
  if (!node) return undefined
  if (node.type === 'StringLiteral') return node.value
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis.map((q: N) => q.value.cooked ?? q.value.raw).join('')
  return undefined
}

/** Name of a non-computed object or class member key */
export function keyName(member: N): string | undefined {
  if (member.computed) return undefined
  const k = member.key
  if (!k) return undefined
  if (k.type === 'Identifier') return k.name
  if (k.type === 'StringLiteral') return k.value
  if (k.type === 'NumericLiteral') return String(k.value)
  return undefined
}

/** Finds a non-computed property by name in an object expression */
export function objectProp(obj: N, name: string): N | undefined {
  if (obj.type !== 'ObjectExpression') return undefined
  for (const p of obj.properties) if ((p.type === 'ObjectProperty' || p.type === 'ObjectMethod') && keyName(p) === name) return p
  return undefined
}

/** Keys of an object literal when every member is a plain, non-computed property; undefined otherwise */
export function staticKeys(obj: N): string[] | undefined {
  if (obj.type !== 'ObjectExpression') return undefined
  const keys: string[] = []
  for (const p of obj.properties) {
    if (p.type !== 'ObjectProperty') return undefined
    const k = keyName(p)
    if (k === undefined) return undefined
    keys.push(k)
  }
  return keys
}

/** `Tabs.List` → `['Tabs', 'List']` for JSX names; `this.x` keeps `this` as the root */
export function jsxNamePath(name: N): string[] | undefined {
  if (name.type === 'JSXIdentifier') return [name.name]
  if (name.type === 'JSXMemberExpression') {
    const left = jsxNamePath(name.object)
    return left ? [...left, name.property.name] : undefined
  }
  return undefined
}

export const isCapitalized = (name: string): boolean => /^[A-Z]/.test(name)
