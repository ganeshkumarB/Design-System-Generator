import { SHADE_KEYS, type ColorFamily, type DesignSystem, type FlatToken, type ShadeKey, type Theme, type TokenValue } from '../types/designSystem'
import { SEMANTIC_TOKEN_DEFS } from './themes'

export function isReference(value: TokenValue): boolean {
  return /^[a-z0-9-]+\.(50|100|200|300|400|500|600|700|800|900|950)$/i.test(value)
}

export function parseReference(value: TokenValue): { family: string; shade: ShadeKey } | null {
  if (!isReference(value)) return null
  const [family, shade] = value.split('.')
  return { family, shade: shade as ShadeKey }
}

/** Resolve a semantic value (`primary.500`, `#fff`, `transparent`) to a CSS colour */
export function resolveTokenValue(value: TokenValue, colors: ColorFamily[]): string {
  const ref = parseReference(value)
  if (!ref) return value
  const family = colors.find((c) => c.id === ref.family)
  return family?.scale[ref.shade] ?? '#ff00ff'
}

export function getTheme(ds: DesignSystem, themeId = ds.activeThemeId): Theme {
  return ds.themes.find((t) => t.id === themeId) ?? ds.themes[0]
}

export function semanticColor(ds: DesignSystem, name: string, themeId?: string): string {
  const theme = getTheme(ds, themeId)
  return resolveTokenValue(theme.semantic[name] ?? '#ff00ff', ds.colors)
}

export const toVarName = (path: string) => path.replace(/\./g, '-')

/**
 * Every CSS custom property the system defines, resolved for one theme.
 * `prefix` is `--ds-` inside the app (so Tailwind's own `--color-*` and
 * `--radius-*` variables are never shadowed) and `--` in exports.
 */
export function cssVariables(ds: DesignSystem, theme: Theme, prefix = '--ds-'): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const f of ds.colors) for (const k of SHADE_KEYS) vars[`${prefix}color-${f.id}-${k}`] = f.scale[k]
  for (const def of SEMANTIC_TOKEN_DEFS) {
    const raw = theme.semantic[def.name]
    if (raw !== undefined) vars[`${prefix}color-${toVarName(def.name)}`] = resolveTokenValue(raw, ds.colors)
  }
  // Custom semantic keys a user may have added through a theme
  for (const [name, raw] of Object.entries(theme.semantic)) {
    const key = `${prefix}color-${toVarName(name)}`
    if (!(key in vars)) vars[key] = resolveTokenValue(raw, ds.colors)
  }
  vars[`${prefix}font-heading`] = ds.typography.heading.stack
  vars[`${prefix}font-body`] = ds.typography.body.stack
  vars[`${prefix}font-mono`] = ds.typography.mono.stack
  for (const s of ds.typography.styles) {
    vars[`${prefix}text-${s.id}-size`] = `${s.fontSize}px`
    vars[`${prefix}text-${s.id}-weight`] = String(s.fontWeight)
    vars[`${prefix}text-${s.id}-line-height`] = String(s.lineHeight)
    vars[`${prefix}text-${s.id}-letter-spacing`] = `${s.letterSpacing}em`
  }
  for (const s of ds.spacing) vars[`${prefix}spacing-${s.name}`] = `${s.value}px`
  for (const r of ds.radius) vars[`${prefix}radius-${r.id}`] = `${r.value}px`
  for (const s of ds.shadows) vars[`${prefix}shadow-${s.id}`] = s.value
  for (const c of ds.layout.containers) vars[`${prefix}container-${c.name}`] = `${c.value}px`
  for (const b of ds.layout.breakpoints) vars[`${prefix}breakpoint-${b.name}`] = `${b.value}px`
  vars[`${prefix}grid-columns`] = String(ds.layout.gridColumns)
  vars[`${prefix}grid-gutter`] = `${ds.layout.gutter}px`
  vars[`${prefix}grid-margin`] = `${ds.layout.margin}px`
  for (const s of ds.sizing ?? []) vars[`${prefix}sizing-${s.id}`] = `${s.value}px`
  for (const b of ds.borders ?? []) vars[`${prefix}border-${b.id}`] = `${b.value}px`
  for (const o of ds.opacity ?? []) vars[`${prefix}opacity-${o.id}`] = String(o.value)
  for (const z of ds.zIndex ?? []) vars[`${prefix}z-${z.id}`] = String(z.value)
  // Component and custom tokens resolve through the index so aliases follow their targets
  for (const c of ds.componentTokens ?? []) {
    const r = resolveAlias(ds, theme, c.value)
    if (r !== null) vars[`${prefix}${toVarName(c.name)}`] = r
  }
  for (const c of ds.customTokens ?? []) {
    const r = resolveAlias(ds, theme, c.value)
    vars[`${prefix}${toVarName(c.name)}`] = r ?? c.value
  }
  return vars
}

/** `{path}` → resolved value using the variables above; literals pass through. Null when the path is unknown. */
function resolveAlias(ds: DesignSystem, theme: Theme, value: string): string | null {
  const m = /^\{([a-z0-9.-]+)\}$/i.exec(value.trim())
  if (!m) return value
  const path = m[1].split('.')
  const [head, ...rest] = path
  switch (head) {
    case 'color': {
      if (rest.length === 2 && (SHADE_KEYS as readonly string[]).includes(rest[1])) return ds.colors.find((c) => c.id === rest[0])?.scale[rest[1] as ShadeKey] ?? null
      const raw = theme.semantic[rest.join('.')]
      return raw === undefined ? null : resolveTokenValue(raw, ds.colors)
    }
    case 'font': return ds.typography[rest[0] as 'heading' | 'body' | 'mono']?.stack ?? null
    case 'spacing': { const s = ds.spacing.find((x) => x.name === rest[0]); return s ? `${s.value}px` : null }
    case 'radius': { const r = ds.radius.find((x) => x.id === rest[0]); return r ? `${r.value}px` : null }
    case 'shadow': return ds.shadows.find((x) => x.id === rest[0])?.value ?? null
    case 'sizing': { const x = (ds.sizing ?? []).find((y) => y.id === rest[0]); return x ? `${x.value}px` : null }
    case 'border': { const x = (ds.borders ?? []).find((y) => y.id === rest[0]); return x ? `${x.value}px` : null }
    case 'opacity': { const x = (ds.opacity ?? []).find((y) => y.id === rest[0]); return x ? String(x.value) : null }
    case 'z': { const x = (ds.zIndex ?? []).find((y) => y.id === rest[0]); return x ? String(x.value) : null }
    case 'breakpoint': { const b = ds.layout.breakpoints.find((x) => x.name === rest[0]); return b ? `${b.value}px` : null }
    case 'container': { const c = ds.layout.containers.find((x) => x.name === rest[0]); return c ? `${c.value}px` : null }
    case 'text': {
      const st = ds.typography.styles.find((x) => x.id === rest[0])
      if (!st) return null
      return rest[1] === 'size' ? `${st.fontSize}px` : rest[1] === 'weight' ? String(st.fontWeight) : rest[1] === 'line-height' ? String(st.lineHeight) : rest[1] === 'letter-spacing' ? `${st.letterSpacing}em` : null
    }
    default: {
      const comp = (ds.componentTokens ?? []).find((c) => c.name === m[1])
      if (comp && comp.value !== value) return resolveAlias(ds, theme, comp.value)
      return null
    }
  }
}

/** Flat list for the token table and JSON export */
export function flattenTokens(ds: DesignSystem, theme: Theme): FlatToken[] {
  const out: FlatToken[] = []
  const push = (path: string, value: string, resolved: string, type: FlatToken['type'], group: string) =>
    out.push({ path, cssVar: `--${toVarName(path)}`, value, resolved, type, group })

  for (const f of ds.colors) for (const k of SHADE_KEYS) push(`color.${f.id}.${k}`, f.scale[k], f.scale[k], 'color', `Colour · ${f.name}`)
  for (const [name, raw] of Object.entries(theme.semantic)) {
    const group = name.split('.')[0]
    push(`color.${name}`, raw, resolveTokenValue(raw, ds.colors), 'color', `Semantic · ${group[0].toUpperCase()}${group.slice(1)} (${theme.name})`)
  }
  push('font.heading', ds.typography.heading.stack, ds.typography.heading.stack, 'fontFamily', 'Typography · Families')
  push('font.body', ds.typography.body.stack, ds.typography.body.stack, 'fontFamily', 'Typography · Families')
  push('font.mono', ds.typography.mono.stack, ds.typography.mono.stack, 'fontFamily', 'Typography · Families')
  for (const s of ds.typography.styles) {
    push(`text.${s.id}.size`, `${s.fontSize}px`, `${s.fontSize}px`, 'dimension', 'Typography · Scale')
    push(`text.${s.id}.weight`, String(s.fontWeight), String(s.fontWeight), 'fontWeight', 'Typography · Scale')
    push(`text.${s.id}.line-height`, String(s.lineHeight), String(s.lineHeight), 'number', 'Typography · Scale')
    push(`text.${s.id}.letter-spacing`, `${s.letterSpacing}em`, `${s.letterSpacing}em`, 'dimension', 'Typography · Scale')
  }
  for (const s of ds.spacing) push(`spacing.${s.name}`, `${s.value}px`, `${s.value}px`, 'dimension', 'Spacing')
  for (const r of ds.radius) push(`radius.${r.id}`, `${r.value}px`, `${r.value}px`, 'dimension', 'Radius')
  for (const s of ds.shadows) push(`shadow.${s.id}`, s.value, s.value, 'shadow', 'Elevation')
  for (const c of ds.layout.containers) push(`container.${c.name}`, `${c.value}px`, `${c.value}px`, 'dimension', 'Layout · Containers')
  for (const b of ds.layout.breakpoints) push(`breakpoint.${b.name}`, `${b.value}px`, `${b.value}px`, 'dimension', 'Layout · Breakpoints')
  push('grid.columns', String(ds.layout.gridColumns), String(ds.layout.gridColumns), 'number', 'Layout · Grid')
  push('grid.gutter', `${ds.layout.gutter}px`, `${ds.layout.gutter}px`, 'dimension', 'Layout · Grid')
  push('grid.margin', `${ds.layout.margin}px`, `${ds.layout.margin}px`, 'dimension', 'Layout · Grid')
  for (const s of ds.sizing ?? []) push(`sizing.${s.id}`, `${s.value}px`, `${s.value}px`, 'dimension', 'Sizing')
  for (const b of ds.borders ?? []) push(`border.${b.id}`, `${b.value}px`, `${b.value}px`, 'border', 'Borders')
  for (const o of ds.opacity ?? []) push(`opacity.${o.id}`, String(o.value), String(o.value), 'opacity', 'Opacity')
  for (const z of ds.zIndex ?? []) push(`z.${z.id}`, String(z.value), String(z.value), 'zIndex', 'Z-index')
  for (const c of ds.componentTokens ?? []) {
    const resolved = resolveAlias(ds, theme, c.value) ?? c.value
    // Imported component tokens (`component.<id>.<slot>`) hold colours and shadows as well as sizes
    const type: FlatToken['type'] = /^(#|rgb|hsl|oklch)/i.test(resolved) || /^(transparent|currentcolor)$/i.test(resolved) ? 'color' : /\b\d+(\.\d+)?px\s+-?\d+(\.\d+)?px\b/.test(resolved) && /shadow/.test(c.name) ? 'shadow' : 'dimension'
    const group = c.name.startsWith('component.') ? `Component · ${c.name.split('.')[1]}` : `Component · ${c.name.split('.')[0]}`
    push(c.name, c.value, resolved, type, group)
  }
  for (const c of ds.customTokens ?? []) push(c.name, c.value, resolveAlias(ds, theme, c.value) ?? c.value, c.type, `Custom · ${c.category}`)
  return out
}

/** Where a colour family shade is used by the active theme (for the Colour Studio usage preview) */
export function usagesOfShade(ds: DesignSystem, familyId: string, shade: ShadeKey, themeId?: string): string[] {
  const theme = getTheme(ds, themeId)
  return Object.entries(theme.semantic)
    .filter(([, raw]) => raw === `${familyId}.${shade}`)
    .map(([name]) => name)
}
