/**
 * W3C Design Tokens export for the Figma workflow. Builds on the app's
 * `tokensJson` tree and adds the groups that tree omits (sizing, borders,
 * opacity, z-index, component aliases and custom tokens), then applies the
 * export options: category filter, theme filter and top-level group renames.
 *
 * Limits: Figma variables have no composite typography or shadow type, so the
 * plugin imports typography numbers individually and skips shadows. Component
 * aliases that point at semantic colours are rewritten to the base theme path
 * because W3C JSON has no notion of modes.
 */
import type { DesignSystem } from '../../types/designSystem'
import { tokensJson } from '../../engine/exporters'
import { buildTokenIndex, parseBraceReference, type TokenCategory } from '../../engine/tokenModel'
import type { ExportResult, FigmaExportOptions } from '../types/figma.types'

type TokenNode = { $type?: string; $value: unknown; $description?: string; $extensions?: Record<string, unknown> }
type TokenTree = { [key: string]: TokenNode | TokenTree | unknown }

export const isTokenNode = (n: unknown): n is TokenNode => !!n && typeof n === 'object' && !Array.isArray(n) && '$value' in (n as object)

export const baseThemeOf = (ds: DesignSystem) => ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]

/** Top-level group → category, for the groups `tokensJson` emits. `layout` is split by sub-group. */
const GROUP_CATEGORY: Record<string, TokenCategory> = {
  color: 'Colors', theme: 'Colors', typography: 'Typography', spacing: 'Spacing', radius: 'Radius', shadow: 'Shadows',
  sizing: 'Sizing', border: 'Borders', opacity: 'Opacity', z: 'Z-index',
}

const set = (tree: TokenTree, path: string[], node: TokenNode) => {
  let cur = tree
  for (const seg of path.slice(0, -1)) cur = (cur[seg] ??= {}) as TokenTree
  cur[path[path.length - 1]] = node
}

/** Rewrite `{a.b}` aliases: semantic colour paths move under the base theme, renamed groups follow their new name. */
function rewriteAlias(value: string, baseThemeId: string, ds: DesignSystem, renames: Record<string, string>): string {
  const ref = parseBraceReference(value)
  if (!ref) return value
  let parts = ref.split('.')
  // Shade aliases (`color.primary.500`) stay; semantic ones move under the base theme group
  if (parts[0] === 'color' && parts.length === 3 && !ds.colors.some((c) => c.id === parts[1])) parts = ['theme', baseThemeId, parts[1], parts[2]]
  if (renames[parts[0]]) parts[0] = renames[parts[0]]
  return `{${parts.join('.')}}`
}

function countTokens(node: unknown): number {
  if (isTokenNode(node)) return 1
  if (!node || typeof node !== 'object' || Array.isArray(node)) return 0
  return Object.entries(node as TokenTree).filter(([k]) => !k.startsWith('$')).reduce((n, [, v]) => n + countTokens(v), 0)
}

function walkAliases(node: unknown, fn: (v: string) => string): void {
  if (isTokenNode(node)) {
    if (typeof node.$value === 'string') node.$value = fn(node.$value)
    else if (node.$value && typeof node.$value === 'object') for (const [k, v] of Object.entries(node.$value as Record<string, unknown>)) if (typeof v === 'string') (node.$value as Record<string, unknown>)[k] = fn(v)
    return
  }
  if (!node || typeof node !== 'object' || Array.isArray(node)) return
  for (const [k, v] of Object.entries(node as TokenTree)) if (!k.startsWith('$')) walkAliases(v, fn)
}

/**
 * Full W3C tree for the system, before options: `tokensJson` plus sizing,
 * border, opacity, z, component aliases (under their component head, e.g.
 * `button.radius`) and custom tokens (under their own head).
 */
export function fullW3cTree(ds: DesignSystem): TokenTree {
  const tree = tokensJson(ds) as TokenTree
  const base = baseThemeOf(ds)
  const index = buildTokenIndex(ds, base)
  for (const e of index) {
    if (['Sizing', 'Borders', 'Opacity', 'Z-index'].includes(e.category)) {
      const type = e.category === 'Opacity' ? 'number' : e.category === 'Z-index' ? 'number' : 'dimension'
      set(tree, e.path.split('.'), { $type: type, $value: type === 'number' ? Number(e.resolved) : e.resolved, ...(e.description ? { $description: e.description } : {}) })
    } else if (e.tier === 'component') {
      set(tree, e.path.split('.'), { $type: w3cType(e.type), $value: e.value, $description: e.description, $extensions: { 'com.dsg.tier': 'component', 'com.dsg.resolved': e.resolved } })
    } else if (e.tier === 'custom') {
      set(tree, e.path.split('.'), { $type: w3cType(e.type), $value: e.value, ...(e.description ? { $description: e.description } : {}), $extensions: { 'com.dsg.tier': 'custom', 'com.dsg.category': e.group } })
    }
  }
  return tree
}

const w3cType = (t: string): string => (t === 'zIndex' || t === 'opacity' ? 'number' : t === 'border' ? 'dimension' : t)

/** Category of a top-level group in the full tree; component and custom heads resolve through the system. */
export function categoryOfGroup(group: string, ds: DesignSystem): TokenCategory | 'Layout+Breakpoints' {
  if (group === 'layout') return 'Layout+Breakpoints'
  if (GROUP_CATEGORY[group]) return GROUP_CATEGORY[group]
  if (ds.componentTokens.some((c) => c.name.split('.')[0] === group)) return 'Components'
  return 'Custom'
}

/**
 * W3C export honouring categories, themes and group renames. Aliases are
 * rewritten so renamed groups and semantic colours still resolve inside the file.
 */
export function exportW3c(ds: DesignSystem, opts: FigmaExportOptions): ExportResult {
  const tree = fullW3cTree(ds)
  const base = baseThemeOf(ds)
  const cats = new Set<TokenCategory>(opts.categories)
  const themeIds = new Set([base.id, ...opts.themeIds])
  const limitations: string[] = []

  for (const group of Object.keys(tree)) {
    if (group.startsWith('$')) continue
    const cat = categoryOfGroup(group, ds)
    if (cat === 'Layout+Breakpoints') {
      const layout = tree.layout as TokenTree
      if (!cats.has('Breakpoints')) delete layout.breakpoint
      if (!cats.has('Layout')) { delete layout.grid; delete layout.container }
      if (Object.keys(layout).length === 0) delete tree.layout
      continue
    }
    if (!cats.has(cat)) delete tree[group]
  }
  if (tree.theme) {
    const themes = tree.theme as TokenTree
    for (const id of Object.keys(themes)) if (!themeIds.has(id)) delete themes[id]
  }
  if (tree.typography && !cats.has('Typography')) delete tree.typography

  const renames: Record<string, string> = {}
  for (const [from, to] of Object.entries(opts.groupNames)) if (to && to !== from && tree[from] !== undefined && tree[to] === undefined) renames[from] = to
  walkAliases(tree, (v) => rewriteAlias(v, base.id, ds, renames))
  for (const [from, to] of Object.entries(renames)) { tree[to] = tree[from]; delete tree[from] }

  if (cats.has('Typography')) limitations.push('Typography composite tokens are not supported by Figma variables; the plugin imports size, weight and line-height as numbers and the family as a string.')
  if (cats.has('Shadows')) limitations.push('Shadows are exported as CSS strings. Figma has no shadow variable type, so the plugin reports them as unsupported.')
  if (cats.has('Colors') && ds.themes.length > 1) limitations.push('W3C JSON has no modes: every theme is a separate `theme.<id>` group. Component aliases to semantic colours point at the base theme.')
  if (Object.keys(renames).length) limitations.push(`Renamed groups: ${Object.entries(renames).map(([a, b]) => `${a} → ${b}`).join(', ')}. Aliases were rewritten to match.`)
  if (cats.has('Opacity') || cats.has('Z-index')) limitations.push('Opacity and z-index use the W3C `number` type; Tokens Studio and Figma read them as plain floats.')

  const content = JSON.stringify(tree, null, 2) + '\n'
  return { format: 'w3c', filename: 'tokens.w3c.json', mime: 'application/json', content, tokenCount: countTokens(tree), limitations }
}
