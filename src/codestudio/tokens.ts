/**
 * Token exports for the studio. The resolved CSS, W3C JSON and Tailwind themes already exist in
 * `engine/exporters`; this adds the forms code needs: CSS that keeps aliases as `var()` links,
 * a typed token object, and the subset one component depends on.
 */
import type { DesignSystem, Theme } from '../types/designSystem'
import { buildTokenIndex, type TokenEntry } from '../engine/tokenModel'
import { cssVarsUsed } from './css'

export const baseTheme = (ds: DesignSystem): Theme => ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]

const indexFor = (ds: DesignSystem, theme: Theme) => buildTokenIndex(ds, theme)

/** The value written for an entry: a link to the token it aliases when that token is exported too */
function linkedValue(e: TokenEntry, byPath: Map<string, TokenEntry>, keep: Set<string> | null): string {
  if (e.references.length === 1) {
    const target = byPath.get(e.references[0])
    if (target && (!keep || keep.has(target.path))) return `var(${target.cssVar})`
  }
  return e.resolved
}

/** Paths `paths` depend on, following aliases to the end */
export function closeOverReferences(ds: DesignSystem, paths: Iterable<string>): Set<string> {
  const out = new Set<string>()
  const themes = ds.themes.map((t) => new Map(indexFor(ds, t).map((e) => [e.path, e])))
  const stack = [...paths]
  while (stack.length) {
    const p = stack.pop()!
    if (out.has(p)) continue
    out.add(p)
    for (const m of themes) for (const r of m.get(p)?.references ?? []) if (!out.has(r)) stack.push(r)
  }
  return out
}

/** Token paths a stylesheet or source reaches through `var(--…)`, with their aliases */
export function tokensUsedBy(ds: DesignSystem, text: string): Set<string> {
  const byVar = new Map(indexFor(ds, baseTheme(ds)).map((e) => [e.cssVar, e.path]))
  const direct = cssVarsUsed(text).map((v) => byVar.get(v)).filter((p): p is string => Boolean(p))
  return closeOverReferences(ds, direct)
}

export interface LinkedCssOptions {
  /** Only these paths (a component's subset); everything when omitted */
  only?: Set<string>
  /** Header comment lines */
  title?: string
}

/**
 * CSS custom properties with aliases kept as `var()` links (semantic → primitive, component →
 * semantic), so changing a primitive in the browser flows through. Base theme on `:root`, every
 * other theme's changed values on `[data-theme="id"]`.
 */
export function exportLinkedCss(ds: DesignSystem, opts: LinkedCssOptions = {}): string {
  const base = baseTheme(ds)
  const keep = opts.only ?? null
  const baseIndex = indexFor(ds, base).filter((e) => !keep || keep.has(e.path))
  const byPath = new Map(indexFor(ds, base).map((e) => [e.path, e]))
  const lines = [`/* ${opts.title ?? `${ds.name} · design tokens v${ds.version}`}`, ` * Aliases are kept as var() links. Themes: ${ds.themes.map((t) => `${t.name} (${t.id === base.id ? ':root' : `[data-theme="${t.id}"]`})`).join(', ')} */`, '']
  if (!baseIndex.length) return [...lines, '/* This component uses no design tokens. */', ''].join('\n')
  lines.push(':root {')
  let group = ''
  for (const e of baseIndex) {
    const label = `${e.category} · ${e.tier === 'semantic' ? `semantic (${base.name})` : e.group}`
    if (label !== group) { if (group) lines.push(''); lines.push(`  /* ${label} */`); group = label }
    lines.push(`  ${e.cssVar}: ${linkedValue(e, byPath, keep)};`)
  }
  lines.push('}')
  for (const theme of ds.themes) {
    if (theme.id === base.id) continue
    const themed = indexFor(ds, theme)
    const tByPath = new Map(themed.map((e) => [e.path, e]))
    const changed = themed.filter((e) => e.themeDependent && (!keep || keep.has(e.path)) && linkedValue(e, tByPath, keep) !== linkedValue(byPath.get(e.path) ?? e, byPath, keep))
    if (!changed.length) continue
    lines.push('', `/* ${theme.name} theme (${theme.mode}) */`, `[data-theme="${theme.id}"] {`)
    for (const e of changed) lines.push(`  ${e.cssVar}: ${linkedValue(e, tByPath, keep)};`)
    lines.push('}')
  }
  return lines.join('\n') + '\n'
}

type Tree = { [key: string]: string | Tree }

function setPath(tree: Tree, path: string, value: string) {
  const parts = path.split('.')
  let node = tree
  for (let i = 0; i < parts.length - 1; i++) {
    const cur = node[parts[i]]
    if (typeof cur === 'string') node[parts[i]] = { DEFAULT: cur }
    node[parts[i]] ??= {}
    node = node[parts[i]] as Tree
  }
  const leaf = parts[parts.length - 1]
  if (typeof node[leaf] === 'object') (node[leaf] as Tree).DEFAULT = value
  else node[leaf] = value
}

function printTree(tree: Tree, indent: string): string {
  const keys = Object.keys(tree)
  if (!keys.length) return '{}'
  return `{\n${keys.map((k) => { const v = tree[k]; return `${indent}  ${/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k)}: ${typeof v === 'string' ? JSON.stringify(v) : printTree(v, indent + '  ')},` }).join('\n')}\n${indent}}`
}

/**
 * A TypeScript module: resolved values (`tokens`), the CSS variable for each (`vars`), the values
 * other themes change (`themes`) and which token each alias points at (`references`).
 */
export function exportTokensTs(ds: DesignSystem, opts: { only?: Set<string> } = {}): string {
  const base = baseTheme(ds)
  const entries = indexFor(ds, base).filter((e) => !opts.only || opts.only.has(e.path))
  const values: Tree = {}, vars: Tree = {}
  const refs: Record<string, string> = {}
  for (const e of entries) {
    setPath(values, e.path, e.resolved)
    setPath(vars, e.path, `var(${e.cssVar})`)
    if (e.references.length === 1) refs[e.path] = e.references[0]
  }
  const themes: Record<string, Record<string, string>> = {}
  for (const t of ds.themes) {
    if (t.id === base.id) continue
    const changed: Record<string, string> = {}
    const baseBy = new Map(entries.map((e) => [e.path, e.resolved]))
    for (const e of indexFor(ds, t)) if (e.themeDependent && baseBy.has(e.path) && baseBy.get(e.path) !== e.resolved) changed[e.path] = e.resolved
    themes[t.id] = changed
  }
  return [
    `/**`,
    ` * ${ds.name} · design tokens v${ds.version}, generated by Design System Generator.`,
    ` * \`tokens\` holds values resolved for the ${base.name} theme; \`vars\` the CSS custom property of each`,
    ` * (load tokens.css to use them); \`themes\` the values other themes change; \`references\` the alias links.`,
    ` */`,
    `export const tokens = ${printTree(values, '')} as const`,
    '',
    `export const vars = ${printTree(vars, '')} as const`,
    '',
    `export const themes = ${printTree(themes, '')} as const`,
    '',
    `export const references = ${printTree(refs, '')} as const`,
    '',
    `export const themeIds = ${JSON.stringify(ds.themes.map((t) => t.id))} as const`,
    `export type ThemeId = (typeof themeIds)[number]`,
    `export type Tokens = typeof tokens`,
    '',
  ].join('\n')
}
