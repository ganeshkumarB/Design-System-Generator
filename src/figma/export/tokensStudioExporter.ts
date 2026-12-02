/**
 * Tokens Studio (Figma plugin) JSON export. One `global` set holds the
 * primitives, one `theme-<id>` set per theme holds semantic colours as
 * aliases, component tokens alias primitives, and `$themes` / `$metadata`
 * wire the sets together so Tokens Studio can switch themes.
 *
 * Limits: alias syntax is `{group.name}` with no set prefix, so paths must be
 * unique across sets; multi-layer shadows become arrays of layer objects;
 * z-index has no Tokens Studio type and is emitted as `other`; letter-spacing
 * stays in em (Tokens Studio accepts em and %).
 */
import type { DesignSystem, Theme } from '../../types/designSystem'
import { SHADE_KEYS } from '../../types/designSystem'
import { isReference } from '../../engine/resolve'
import { buildTokenIndex, parseBraceReference, type TokenCategory } from '../../engine/tokenModel'
import type { ExportResult, FigmaExportOptions } from '../types/figma.types'
import { baseThemeOf } from './w3cTokenExporter'

type TsToken = { value: unknown; type: string; description?: string }
type TsTree = { [key: string]: TsToken | TsTree }

export interface ShadowLayer { x: string; y: string; blur: string; spread: string; color: string; type: 'dropShadow' | 'innerShadow' }

const setAt = (tree: TsTree, path: string[], node: TsToken) => {
  let cur = tree
  for (const seg of path.slice(0, -1)) cur = (cur[seg] ??= {}) as TsTree
  cur[path[path.length - 1]] = node
}

/** Split a CSS `box-shadow` list on top-level commas (commas inside `rgba()` are kept) */
export function splitShadowLayers(css: string): string[] {
  const out: string[] = []
  let depth = 0, cur = ''
  for (const ch of css) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = '' } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

/** Parse one CSS shadow layer (`inset? x y blur? spread? color`) into a Tokens Studio layer object */
export function parseShadowLayer(layer: string): ShadowLayer | null {
  let rest = layer.trim()
  const inset = /\binset\b/.test(rest)
  rest = rest.replace(/\binset\b/, '').trim()
  const colorMatch = /(rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-f]{3,8}|\b[a-z]+\b(?!\s*px))\s*$/i.exec(rest)
  let color = 'rgba(0, 0, 0, 0.1)'
  if (colorMatch) { color = colorMatch[1]; rest = rest.slice(0, colorMatch.index).trim() }
  const lengths = rest.split(/\s+/).filter(Boolean)
  if (lengths.length < 2) return null
  const [x, y, blur = '0px', spread = '0px'] = lengths.map((l) => (l === '0' ? '0px' : l))
  return { x, y, blur, spread, color, type: inset ? 'innerShadow' : 'dropShadow' }
}

/** CSS box-shadow → Tokens Studio value: one layer object or an array of layers */
export function shadowToTokensStudio(css: string): ShadowLayer | ShadowLayer[] | string {
  const layers = splitShadowLayers(css).map(parseShadowLayer)
  if (layers.some((l) => l === null) || layers.length === 0) return css
  const parsed = layers as ShadowLayer[]
  return parsed.length === 1 ? parsed[0] : parsed
}

/** Tokens Studio alias for a stored value: `primary.500` → `{color.primary.500}`, `{radius.md}` stays */
const aliasOf = (raw: string): string | null => {
  if (isReference(raw)) return `{color.${raw}}`
  const ref = parseBraceReference(raw)
  return ref ? `{${ref}}` : null
}

const themeSetName = (t: Theme) => `theme-${t.id}`

/** Tokens Studio export honouring categories, themes and `includeThemesConfig` */
export function exportTokensStudio(ds: DesignSystem, opts: FigmaExportOptions): ExportResult {
  const cats = new Set<TokenCategory>(opts.categories)
  const base = baseThemeOf(ds)
  const themes = ds.themes.filter((t) => t.id === base.id || opts.themeIds.includes(t.id))
  const global: TsTree = {}
  const limitations: string[] = []
  let count = 0
  const add = (tree: TsTree, path: string, node: TsToken) => { setAt(tree, path.split('.'), node); count++ }

  if (cats.has('Colors')) for (const f of ds.colors) for (const k of SHADE_KEYS) add(global, `color.${f.id}.${k}`, { value: f.scale[k], type: 'color' })

  if (cats.has('Typography')) {
    for (const slot of ['heading', 'body', 'mono'] as const) add(global, `font.${slot}`, { value: ds.typography[slot].family, type: 'fontFamilies' })
    for (const s of ds.typography.styles) {
      add(global, `text.${s.id}.size`, { value: `${s.fontSize}px`, type: 'fontSizes' })
      add(global, `text.${s.id}.weight`, { value: String(s.fontWeight), type: 'fontWeights' })
      add(global, `text.${s.id}.line-height`, { value: String(s.lineHeight), type: 'lineHeights' })
      add(global, `text.${s.id}.letter-spacing`, { value: `${s.letterSpacing}em`, type: 'letterSpacing' })
      add(global, `typography.${s.id}`, { value: { fontFamily: `{font.${s.font}}`, fontWeight: `{text.${s.id}.weight}`, lineHeight: `{text.${s.id}.line-height}`, fontSize: `{text.${s.id}.size}`, letterSpacing: `{text.${s.id}.letter-spacing}` }, type: 'typography', description: s.name })
    }
    limitations.push('Typography composites reference the individual size/weight/line-height tokens; Tokens Studio creates text styles from them, Figma variables cannot.')
  }
  if (cats.has('Spacing')) for (const s of ds.spacing) add(global, `spacing.${s.name}`, { value: `${s.value}px`, type: 'spacing' })
  if (cats.has('Sizing')) for (const s of ds.sizing) add(global, `sizing.${s.id}`, { value: `${s.value}px`, type: 'sizing', description: s.name })
  if (cats.has('Radius')) for (const r of ds.radius) add(global, `radius.${r.id}`, { value: `${r.value}px`, type: 'borderRadius', description: r.name })
  if (cats.has('Borders')) for (const b of ds.borders) add(global, `border.${b.id}`, { value: `${b.value}px`, type: 'borderWidth', description: b.name })
  if (cats.has('Shadows')) {
    for (const s of ds.shadows) add(global, `shadow.${s.id}`, { value: shadowToTokensStudio(s.value), type: 'boxShadow', description: s.name })
    limitations.push('Shadows with several layers become arrays of boxShadow layers. Figma variables have no shadow type; Tokens Studio applies them as effect styles.')
  }
  if (cats.has('Opacity')) for (const o of ds.opacity) add(global, `opacity.${o.id}`, { value: String(o.value), type: 'opacity', description: o.description ?? o.name })
  if (cats.has('Z-index')) {
    for (const z of ds.zIndex) add(global, `z.${z.id}`, { value: String(z.value), type: 'other', description: z.description ?? z.name })
    limitations.push('Z-index has no Tokens Studio type and is exported as `other`; it will not apply to layers.')
  }
  if (cats.has('Breakpoints')) for (const b of ds.layout.breakpoints) add(global, `breakpoint.${b.name}`, { value: `${b.value}px`, type: 'dimension' })
  if (cats.has('Layout')) {
    for (const c of ds.layout.containers) add(global, `container.${c.name}`, { value: `${c.value}px`, type: 'dimension' })
    add(global, 'grid.columns', { value: String(ds.layout.gridColumns), type: 'other' })
    add(global, 'grid.gutter', { value: `${ds.layout.gutter}px`, type: 'spacing' })
    add(global, 'grid.margin', { value: `${ds.layout.margin}px`, type: 'spacing' })
  }
  const baseIndex = buildTokenIndex(ds, base)
  if (cats.has('Components')) {
    for (const e of baseIndex.filter((x) => x.tier === 'component')) add(global, e.path, { value: aliasOf(e.value) ?? e.value, type: tsTypeOf(e.type), description: e.description })
  }
  if (cats.has('Custom')) {
    for (const e of baseIndex.filter((x) => x.tier === 'custom')) add(global, e.path, { value: aliasOf(e.value) ?? e.value, type: tsTypeOf(e.type), ...(e.description ? { description: e.description } : {}) })
  }

  const file: Record<string, unknown> = { global }
  if (cats.has('Colors')) {
    for (const t of themes) {
      const setTree: TsTree = {}
      for (const [name, raw] of Object.entries(t.semantic)) add(setTree, `color.${name}`, { value: aliasOf(raw) ?? raw, type: 'color' })
      file[themeSetName(t)] = setTree
    }
  }
  if (opts.includeThemesConfig) {
    const order = ['global', ...(cats.has('Colors') ? themes.map(themeSetName) : [])]
    file.$themes = themes.map((t) => ({
      id: `dsg-${t.id}`,
      name: t.name,
      selectedTokenSets: { global: 'source', ...(cats.has('Colors') ? { [themeSetName(t)]: 'enabled' } : {}) },
      group: 'Theme',
    }))
    file.$metadata = { tokenSetOrder: order }
  }
  limitations.push('Aliases use Tokens Studio syntax `{group.name}` without a set prefix; keep token paths unique across sets.')

  return { format: 'tokens-studio', filename: 'tokens.tokens-studio.json', mime: 'application/json', content: JSON.stringify(file, null, 2) + '\n', tokenCount: count, limitations }
}

function tsTypeOf(type: string): string {
  switch (type) {
    case 'color': return 'color'
    case 'dimension': return 'dimension'
    case 'fontFamily': return 'fontFamilies'
    case 'fontWeight': return 'fontWeights'
    case 'shadow': return 'boxShadow'
    case 'opacity': return 'opacity'
    case 'border': return 'borderWidth'
    case 'typography': return 'typography'
    case 'number': return 'number'
    default: return 'other'
  }
}
