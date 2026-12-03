/**
 * TypeScript → JavaScript for generated sources, by deleting type syntax at the positions the
 * parser reports. The rest of the text (formatting, comments) is kept as written. The result
 * is re-parsed without the TypeScript plugin, so a construct this does not handle fails loudly
 * instead of producing broken JavaScript. Nothing is evaluated.
 */
import { parse } from '@babel/parser'

interface AstNode { type: string; start?: number | null; end?: number | null; [key: string]: unknown }

const isNode = (v: unknown): v is AstNode => Boolean(v) && typeof v === 'object' && typeof (v as AstNode).type === 'string'
const SKIP_KEYS = new Set(['loc', 'leadingComments', 'trailingComments', 'innerComments', 'extra', 'range', 'comments', 'tokens'])
const TYPE_DECLS = new Set(['TSTypeAliasDeclaration', 'TSInterfaceDeclaration', 'TSDeclareFunction', 'TSModuleDeclaration'])
const UNSUPPORTED = new Set(['TSEnumDeclaration', 'TSParameterProperty', 'TSImportEqualsDeclaration', 'TSExportAssignment'])

export class StripError extends Error {}

export const parseTs = (source: string) => parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] })
export const parseJs = (source: string) => parse(source, { sourceType: 'module', plugins: ['jsx'] })

function walk(node: AstNode, visit: (n: AstNode) => boolean | void) {
  if (visit(node) === false) return
  for (const key of Object.keys(node)) {
    if (SKIP_KEYS.has(key)) continue
    const v = node[key]
    if (Array.isArray(v)) { for (const c of v) if (isNode(c)) walk(c, visit) }
    else if (isNode(v)) walk(v, visit)
  }
}

/** JavaScript with every TypeScript-only construct removed */
export function stripTypes(source: string): string {
  let ast
  try { ast = parseTs(source) } catch (e) { throw new StripError(`The TypeScript source does not parse: ${(e as Error).message}`) }
  const cuts: Array<[number, number]> = []
  const statement = (n: AstNode, withComments = false) => {
    let start = n.start!
    const lead = n.leadingComments as Array<{ start: number }> | undefined
    if (withComments && lead?.length) start = Math.min(start, lead[0].start)
    let end = n.end!
    while (source[end] === ' ') end++
    if (source[end] === '\n') end++
    cuts.push([start, end])
  }
  walk(ast.program as unknown as AstNode, (n) => {
    if (UNSUPPORTED.has(n.type)) throw new StripError(`${n.type} has no JavaScript equivalent here`)
    if (n.type === 'ImportDeclaration') {
      const specs = (n.specifiers as AstNode[]) ?? []
      if (n.importKind === 'type' || (specs.length && specs.every((s) => s.importKind === 'type'))) { statement(n); return false }
      if (specs.some((s) => s.importKind === 'type')) throw new StripError('Mixed type and value import specifiers are not handled')
      return false
    }
    if (n.type === 'ExportNamedDeclaration') {
      const decl = n.declaration as AstNode | null
      if (n.exportKind === 'type' || (decl && TYPE_DECLS.has(decl.type))) { statement(n, true); return false }
      return
    }
    if (TYPE_DECLS.has(n.type)) { statement(n, true); return false }
    if (n.type === 'TSTypeAnnotation' || n.type === 'TSTypeParameterInstantiation' || n.type === 'TSTypeParameterDeclaration') { cuts.push([n.start!, n.end!]); return false }
    if (n.type === 'TSNonNullExpression' || n.type === 'TSAsExpression' || n.type === 'TSSatisfiesExpression' || n.type === 'TSTypeAssertion') {
      if (n.type === 'TSTypeAssertion') throw new StripError('Angle-bracket type assertions are not handled')
      if (n.type === 'TSNonNullExpression') { cuts.push([n.end! - 1, n.end!]); return }
      // From the keyword to the end of the type; parentheses around the expression stay
      const ta = n.typeAnnotation as AstNode
      const keyword = n.type === 'TSAsExpression' ? 'as' : 'satisfies'
      let k = source.lastIndexOf(keyword, ta.start! - 1)
      while (k > 0 && /\s/.test(source[k - 1])) k--
      cuts.push([k, ta.end!])
      return
    }
    if ((n.type === 'Identifier' || n.type === 'ObjectPattern') && n.optional) throw new StripError('Optional parameters are not handled')
  })
  cuts.sort((a, b) => a[0] - b[0] || b[1] - a[1])
  let out = ''
  let pos = 0
  for (const [s, e] of cuts) {
    if (s < pos) continue // inside an earlier cut
    out += source.slice(pos, s)
    pos = e
  }
  out += source.slice(pos)
  out = out.replace(/\n{3,}/g, '\n\n')
  try { parseJs(out) } catch (e) { throw new StripError(`The JavaScript output does not parse: ${(e as Error).message}`) }
  return out
}

/**
 * Declaration file for a stripped component: the exported types, verbatim, and a
 * `declare function` for each exported function with its parameter type.
 */
export function declarationsFor(tsSource: string): string {
  const ast = parseTs(tsSource)
  const parts: string[] = []
  let needsJsx = false
  for (const st of ast.program.body as unknown as AstNode[]) {
    if (st.type !== 'ExportNamedDeclaration') continue
    const decl = st.declaration as AstNode | null
    if (!decl) continue
    const lead = (st.leadingComments as Array<{ start: number; end: number }> | undefined) ?? []
    const doc = lead.filter((c) => tsSource.slice(c.start, c.start + 3) === '/**' && !tsSource.slice(c.start, c.end).includes('generated by')).map((c) => tsSource.slice(c.start, c.end)).join('\n')
    if (TYPE_DECLS.has(decl.type)) parts.push((doc ? doc + '\n' : '') + tsSource.slice(st.start!, st.end!))
    else if (decl.type === 'FunctionDeclaration') {
      const id = (decl.id as AstNode & { name: string }).name
      const params = (decl.params as AstNode[]).map((p) => {
        const ann = p.typeAnnotation as AstNode | undefined
        return `props${ann ? tsSource.slice(ann.start!, ann.end!) : ': Record<string, unknown>'}`
      })
      needsJsx = true
      parts.push(`${doc ? doc + '\n' : ''}export declare function ${id}(${params.join(', ')}): JSX.Element`)
    }
  }
  return [...(needsJsx ? ["import type { JSX } from 'react'", ''] : []), parts.join('\n\n'), ''].join('\n')
}
