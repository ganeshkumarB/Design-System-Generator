/**
 * One index over every token the system defines, across tiers:
 * primitive (colour scales, type, spacing, sizing, radius, shadows, borders,
 * opacity, z-index, breakpoints), semantic (theme colour mappings), component
 * (aliases such as `button.radius`) and custom (user-added).
 *
 * References use two notations that already exist in the model:
 *   semantic colour → `primary.500`          (family.shade)
 *   component/custom → `{radius.md}`          (any token path in braces)
 */
import { SHADE_KEYS, type DesignSystem, type Theme, type TokenType } from '../types/designSystem'
import { SEMANTIC_TOKEN_DEFS } from './themes'
import { isReference, resolveTokenValue, toVarName } from './resolve'

export type TokenTier = 'primitive' | 'semantic' | 'component' | 'custom'

export const TOKEN_CATEGORIES = ['Colors', 'Typography', 'Spacing', 'Sizing', 'Radius', 'Shadows', 'Borders', 'Opacity', 'Breakpoints', 'Z-index', 'Layout', 'Components', 'Custom'] as const
export type TokenCategory = (typeof TOKEN_CATEGORIES)[number]

export interface TokenEntry {
  /** Dot path, e.g. `color.primary.500`, `color.text.primary`, `button.radius` */
  path: string
  cssVar: string
  /** Raw stored value (may be a reference) */
  value: string
  /** Fully resolved CSS value */
  resolved: string
  type: TokenType
  tier: TokenTier
  category: TokenCategory
  /** Sub-group for display, e.g. the colour family or semantic group */
  group: string
  description?: string
  /** Token paths this token points at */
  references: string[]
  /** Token paths that point at this token */
  referencedBy: string[]
  /** Semantic tokens differ per theme */
  themeDependent: boolean
  /** Where the value lives in the model, for edits */
  source: TokenSource
}

export type TokenSource =
  | { kind: 'shade'; familyId: string; shade: string }
  | { kind: 'semantic'; name: string }
  | { kind: 'font'; slot: 'heading' | 'body' | 'mono' }
  | { kind: 'typeStyle'; id: string; prop: 'fontSize' | 'fontWeight' | 'lineHeight' | 'letterSpacing' }
  | { kind: 'spacing'; id: string }
  | { kind: 'radius'; id: string }
  | { kind: 'shadow'; id: string }
  | { kind: 'sizing'; id: string }
  | { kind: 'border'; id: string }
  | { kind: 'opacity'; id: string }
  | { kind: 'zIndex'; id: string }
  | { kind: 'breakpoint'; id: string }
  | { kind: 'container'; id: string }
  | { kind: 'grid'; prop: 'gridColumns' | 'gutter' | 'margin' }
  | { kind: 'component'; id: string }
  | { kind: 'custom'; id: string }

const BRACE = /^\{([a-z0-9.-]+)\}$/i

/** `{radius.md}` → `radius.md`; anything else → null */
export function parseBraceReference(value: string): string | null {
  const m = BRACE.exec(value.trim())
  return m ? m[1] : null
}

/** Semantic `primary.500` → `color.primary.500` */
const shadePath = (ref: string) => `color.${ref}`

interface Primitive { resolved: string; type: TokenType }

/** Resolve any token path to a CSS value for one theme; null when the path does not exist */
export function resolvePath(ds: DesignSystem, theme: Theme, path: string, depth = 0): Primitive | null {
  if (depth > 8) return null
  const parts = path.split('.')
  const [head, ...rest] = parts
  switch (head) {
    case 'color': {
      if (rest.length === 2 && (SHADE_KEYS as readonly string[]).includes(rest[1])) {
        const f = ds.colors.find((c) => c.id === rest[0])
        return f ? { resolved: f.scale[rest[1] as keyof typeof f.scale], type: 'color' } : null
      }
      const name = rest.join('.')
      const raw = theme.semantic[name]
      return raw === undefined ? null : { resolved: resolveTokenValue(raw, ds.colors), type: 'color' }
    }
    case 'font': {
      const slot = rest[0] as 'heading' | 'body' | 'mono'
      return ds.typography[slot] ? { resolved: ds.typography[slot].stack, type: 'fontFamily' } : null
    }
    case 'text': {
      const s = ds.typography.styles.find((x) => x.id === rest[0])
      if (!s) return null
      switch (rest[1]) {
        case 'size': return { resolved: `${s.fontSize}px`, type: 'dimension' }
        case 'weight': return { resolved: String(s.fontWeight), type: 'fontWeight' }
        case 'line-height': return { resolved: String(s.lineHeight), type: 'number' }
        case 'letter-spacing': return { resolved: `${s.letterSpacing}em`, type: 'dimension' }
        default: return null
      }
    }
    case 'spacing': { const s = ds.spacing.find((x) => x.name === rest[0]); return s ? { resolved: `${s.value}px`, type: 'dimension' } : null }
    case 'radius': { const r = ds.radius.find((x) => x.id === rest[0]); return r ? { resolved: `${r.value}px`, type: 'dimension' } : null }
    case 'shadow': { const s = ds.shadows.find((x) => x.id === rest[0]); return s ? { resolved: s.value, type: 'shadow' } : null }
    case 'sizing': { const s = ds.sizing.find((x) => x.id === rest[0]); return s ? { resolved: `${s.value}px`, type: 'dimension' } : null }
    case 'border': { const b = ds.borders.find((x) => x.id === rest[0]); return b ? { resolved: `${b.value}px`, type: 'border' } : null }
    case 'opacity': { const o = ds.opacity.find((x) => x.id === rest[0]); return o ? { resolved: String(o.value), type: 'opacity' } : null }
    case 'z': { const z = ds.zIndex.find((x) => x.id === rest[0]); return z ? { resolved: String(z.value), type: 'zIndex' } : null }
    case 'breakpoint': { const b = ds.layout.breakpoints.find((x) => x.name === rest[0]); return b ? { resolved: `${b.value}px`, type: 'dimension' } : null }
    case 'container': { const c = ds.layout.containers.find((x) => x.name === rest[0]); return c ? { resolved: `${c.value}px`, type: 'dimension' } : null }
    default: {
      const comp = ds.componentTokens.find((c) => c.name === path)
      if (comp) return resolveValue(ds, theme, comp.value, depth + 1)
      const custom = ds.customTokens.find((c) => c.name === path)
      if (custom) { const r = resolveValue(ds, theme, custom.value, depth + 1); return r ? { ...r, type: custom.type } : { resolved: custom.value, type: custom.type } }
      return null
    }
  }
}

/** Resolve a raw value that may be a `{path}` reference or a literal */
export function resolveValue(ds: DesignSystem, theme: Theme, value: string, depth = 0): Primitive | null {
  const ref = parseBraceReference(value)
  if (ref) return resolvePath(ds, theme, ref, depth)
  return { resolved: value, type: inferType(value) }
}

function inferType(value: string): TokenType {
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) || /^(rgb|hsl|oklch)a?\(/.test(value) || value === 'transparent') return 'color'
  if (/^-?\d+(\.\d+)?(px|rem|em|%)$/.test(value)) return 'dimension'
  if (/^\d+(\.\d+)?$/.test(value)) return 'number'
  if (/\d+px .*\d+px/.test(value)) return 'shadow'
  return 'dimension'
}

const CATEGORY_OF_HEAD: Record<string, TokenCategory> = {
  color: 'Colors', font: 'Typography', text: 'Typography', spacing: 'Spacing', sizing: 'Sizing', radius: 'Radius', shadow: 'Shadows',
  border: 'Borders', opacity: 'Opacity', z: 'Z-index', breakpoint: 'Breakpoints', container: 'Layout', grid: 'Layout',
}

export const categoryOfPath = (path: string): TokenCategory => CATEGORY_OF_HEAD[path.split('.')[0]] ?? 'Custom'

/** Build the full index for one theme. Order is the order the explorer and exports show. */
export function buildTokenIndex(ds: DesignSystem, theme: Theme): TokenEntry[] {
  const out: TokenEntry[] = []
  const add = (e: Omit<TokenEntry, 'cssVar' | 'referencedBy'>) => out.push({ ...e, cssVar: `--${toVarName(e.path)}`, referencedBy: [] })

  for (const f of ds.colors) for (const k of SHADE_KEYS) add({ path: `color.${f.id}.${k}`, value: f.scale[k], resolved: f.scale[k], type: 'color', tier: 'primitive', category: 'Colors', group: f.name, references: [], themeDependent: false, source: { kind: 'shade', familyId: f.id, shade: k } })

  for (const [name, raw] of Object.entries(theme.semantic)) {
    const def = SEMANTIC_TOKEN_DEFS.find((d) => d.name === name)
    add({ path: `color.${name}`, value: raw, resolved: resolveTokenValue(raw, ds.colors), type: 'color', tier: 'semantic', category: 'Colors', group: `Semantic · ${name.split('.')[0]}`, description: def?.description, references: isReference(raw) ? [shadePath(raw)] : [], themeDependent: true, source: { kind: 'semantic', name } })
  }

  for (const slot of ['heading', 'body', 'mono'] as const) add({ path: `font.${slot}`, value: ds.typography[slot].stack, resolved: ds.typography[slot].stack, type: 'fontFamily', tier: 'primitive', category: 'Typography', group: 'Families', references: [], themeDependent: false, source: { kind: 'font', slot } })
  for (const s of ds.typography.styles) {
    add({ path: `text.${s.id}.size`, value: `${s.fontSize}px`, resolved: `${s.fontSize}px`, type: 'dimension', tier: 'primitive', category: 'Typography', group: 'Scale', description: `${s.name} size`, references: [], themeDependent: false, source: { kind: 'typeStyle', id: s.id, prop: 'fontSize' } })
    add({ path: `text.${s.id}.weight`, value: String(s.fontWeight), resolved: String(s.fontWeight), type: 'fontWeight', tier: 'primitive', category: 'Typography', group: 'Scale', description: `${s.name} weight`, references: [], themeDependent: false, source: { kind: 'typeStyle', id: s.id, prop: 'fontWeight' } })
    add({ path: `text.${s.id}.line-height`, value: String(s.lineHeight), resolved: String(s.lineHeight), type: 'number', tier: 'primitive', category: 'Typography', group: 'Scale', description: `${s.name} line height`, references: [], themeDependent: false, source: { kind: 'typeStyle', id: s.id, prop: 'lineHeight' } })
    add({ path: `text.${s.id}.letter-spacing`, value: `${s.letterSpacing}em`, resolved: `${s.letterSpacing}em`, type: 'dimension', tier: 'primitive', category: 'Typography', group: 'Scale', description: `${s.name} tracking`, references: [], themeDependent: false, source: { kind: 'typeStyle', id: s.id, prop: 'letterSpacing' } })
  }

  for (const s of ds.spacing) add({ path: `spacing.${s.name}`, value: `${s.value}px`, resolved: `${s.value}px`, type: 'dimension', tier: 'primitive', category: 'Spacing', group: 'Scale', references: [], themeDependent: false, source: { kind: 'spacing', id: s.id } })
  for (const s of ds.sizing) add({ path: `sizing.${s.id}`, value: `${s.value}px`, resolved: `${s.value}px`, type: 'dimension', tier: 'primitive', category: 'Sizing', group: s.id.startsWith('control') ? 'Controls' : s.id.startsWith('icon') ? 'Icons' : 'Targets', description: s.name, references: [], themeDependent: false, source: { kind: 'sizing', id: s.id } })
  for (const r of ds.radius) add({ path: `radius.${r.id}`, value: `${r.value}px`, resolved: `${r.value}px`, type: 'dimension', tier: 'primitive', category: 'Radius', group: 'Scale', description: r.name, references: [], themeDependent: false, source: { kind: 'radius', id: r.id } })
  for (const s of ds.shadows) add({ path: `shadow.${s.id}`, value: s.value, resolved: s.value, type: 'shadow', tier: 'primitive', category: 'Shadows', group: 'Elevation', description: s.name, references: [], themeDependent: false, source: { kind: 'shadow', id: s.id } })
  for (const b of ds.borders) add({ path: `border.${b.id}`, value: `${b.value}px`, resolved: `${b.value}px`, type: 'border', tier: 'primitive', category: 'Borders', group: 'Widths', description: b.name, references: [], themeDependent: false, source: { kind: 'border', id: b.id } })
  for (const o of ds.opacity) add({ path: `opacity.${o.id}`, value: String(o.value), resolved: String(o.value), type: 'opacity', tier: 'primitive', category: 'Opacity', group: 'Scale', description: o.description ?? o.name, references: [], themeDependent: false, source: { kind: 'opacity', id: o.id } })
  for (const z of ds.zIndex) add({ path: `z.${z.id}`, value: String(z.value), resolved: String(z.value), type: 'zIndex', tier: 'primitive', category: 'Z-index', group: 'Layers', description: z.description ?? z.name, references: [], themeDependent: false, source: { kind: 'zIndex', id: z.id } })
  for (const b of ds.layout.breakpoints) add({ path: `breakpoint.${b.name}`, value: `${b.value}px`, resolved: `${b.value}px`, type: 'dimension', tier: 'primitive', category: 'Breakpoints', group: 'Screens', references: [], themeDependent: false, source: { kind: 'breakpoint', id: b.id } })
  for (const c of ds.layout.containers) add({ path: `container.${c.name}`, value: `${c.value}px`, resolved: `${c.value}px`, type: 'dimension', tier: 'primitive', category: 'Layout', group: 'Containers', references: [], themeDependent: false, source: { kind: 'container', id: c.id } })
  add({ path: 'grid.columns', value: String(ds.layout.gridColumns), resolved: String(ds.layout.gridColumns), type: 'number', tier: 'primitive', category: 'Layout', group: 'Grid', references: [], themeDependent: false, source: { kind: 'grid', prop: 'gridColumns' } })
  add({ path: 'grid.gutter', value: `${ds.layout.gutter}px`, resolved: `${ds.layout.gutter}px`, type: 'dimension', tier: 'primitive', category: 'Layout', group: 'Grid', references: [], themeDependent: false, source: { kind: 'grid', prop: 'gutter' } })
  add({ path: 'grid.margin', value: `${ds.layout.margin}px`, resolved: `${ds.layout.margin}px`, type: 'dimension', tier: 'primitive', category: 'Layout', group: 'Grid', references: [], themeDependent: false, source: { kind: 'grid', prop: 'margin' } })

  for (const c of ds.componentTokens) {
    const ref = parseBraceReference(c.value)
    const r = resolveValue(ds, theme, c.value)
    add({ path: c.name, value: c.value, resolved: r?.resolved ?? c.value, type: r?.type ?? 'dimension', tier: 'component', category: 'Components', group: c.name.split('.')[0], description: c.description, references: ref ? [ref] : [], themeDependent: ref?.startsWith('color.') === true && ref.split('.').length === 3 && !(SHADE_KEYS as readonly string[]).includes(ref.split('.')[2]), source: { kind: 'component', id: c.id } })
  }
  for (const c of ds.customTokens) {
    const ref = parseBraceReference(c.value)
    const r = resolveValue(ds, theme, c.value)
    add({ path: c.name, value: c.value, resolved: r?.resolved ?? c.value, type: c.type, tier: 'custom', category: 'Custom', group: c.category || 'Custom', description: c.description, references: ref ? [ref] : [], themeDependent: false, source: { kind: 'custom', id: c.id } })
  }

  // Reverse references
  const byPath = new Map(out.map((e) => [e.path, e]))
  for (const e of out) for (const ref of e.references) byPath.get(ref)?.referencedBy.push(e.path)
  return out
}

/** All paths a value could legally reference, for pickers and validation */
export function referencablePaths(ds: DesignSystem, theme: Theme): string[] {
  return buildTokenIndex(ds, theme).filter((e) => e.tier !== 'custom').map((e) => e.path)
}

export const TYPE_LABEL: Record<TokenType, string> = {
  color: 'Color', dimension: 'Dimension', fontFamily: 'Font family', fontWeight: 'Font weight', number: 'Number', shadow: 'Shadow', typography: 'Typography', opacity: 'Opacity', zIndex: 'Z-index', border: 'Border',
}
