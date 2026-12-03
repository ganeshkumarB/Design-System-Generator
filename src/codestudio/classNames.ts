/**
 * Rewrites the class names of generated React and HTML so they can point at CSS Module names
 * or Tailwind utilities. React `className` values are wrapped in a mapping call located by the
 * parser (never by regex on JSX); HTML `class` attributes are mapped token by token.
 */
import { parseTs } from './strip'

interface AstNode { type: string; start?: number | null; end?: number | null; [key: string]: unknown }
const isNode = (v: unknown): v is AstNode => Boolean(v) && typeof v === 'object' && typeof (v as AstNode).type === 'string'

/** Wrap every JSX `className` value in `fn(…)`; returns the new source and how many were wrapped */
export function wrapClassNames(source: string, fn: string): { source: string; count: number } {
  const ast = parseTs(source)
  const edits: Array<{ start: number; end: number; text: string }> = []
  const visit = (n: AstNode) => {
    if (n.type === 'JSXAttribute') {
      const name = n.name as AstNode & { name?: string }
      const value = n.value as AstNode | null
      if (name.type === 'JSXIdentifier' && name.name === 'className' && value) {
        if (value.type === 'StringLiteral') edits.push({ start: value.start!, end: value.end!, text: `{${fn}(${JSON.stringify(value.value)})}` })
        else if (value.type === 'JSXExpressionContainer') {
          const expr = value.expression as AstNode
          if (expr.type !== 'JSXEmptyExpression') edits.push({ start: expr.start!, end: expr.end!, text: `${fn}(${source.slice(expr.start!, expr.end!)})` })
        }
      }
    }
    for (const key of Object.keys(n)) {
      if (key === 'loc' || key.endsWith('Comments')) continue
      const v = n[key]
      if (Array.isArray(v)) { for (const c of v) if (isNode(c)) visit(c) }
      else if (isNode(v)) visit(v)
    }
  }
  visit(ast.program as unknown as AstNode)
  edits.sort((a, b) => b.start - a.start)
  let out = source
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end)
  return { source: out, count: edits.length }
}

/** Class name literals a React source can produce: string literals and the fixed prefixes of template literals */
export function classLiteralsInReact(source: string): { exact: string[]; prefixes: string[] } {
  const ast = parseTs(source)
  const exact = new Set<string>(), prefixes = new Set<string>()
  const visit = (n: AstNode) => {
    if (n.type === 'StringLiteral') for (const t of String(n.value).split(/\s+/)) if (t) exact.add(t)
    if (n.type === 'TemplateLiteral') {
      const quasis = n.quasis as Array<AstNode & { value: { cooked: string } }>
      quasis.forEach((q, i) => {
        const text = q.value.cooked ?? ''
        const tokens = text.split(/\s+/)
        tokens.forEach((t, k) => { if (!t) return; if (k === tokens.length - 1 && i < quasis.length - 1) prefixes.add(t); else exact.add(t) })
      })
    }
    for (const key of Object.keys(n)) {
      if (key === 'loc' || key.endsWith('Comments')) continue
      const v = n[key]
      if (Array.isArray(v)) { for (const c of v) if (isNode(c)) visit(c) }
      else if (isNode(v)) visit(v)
    }
  }
  visit(ast.program as unknown as AstNode)
  return { exact: [...exact].sort(), prefixes: [...prefixes].sort() }
}

/** Map each token of every `class="…"` attribute; tokens the map leaves undefined are kept */
export function mapHtmlClasses(html: string, map: (token: string) => string | undefined): string {
  return html.replace(/\sclass="([^"]*)"/g, (_m, value: string) => {
    const mapped = value.split(/\s+/).filter(Boolean).map((t) => map(t) ?? t).join(' ')
    return ` class="${mapped.replace(/"/g, '&quot;')}"`
  })
}
