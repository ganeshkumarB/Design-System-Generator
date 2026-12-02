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
  return vars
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
  return out
}

/** Where a colour family shade is used by the active theme (for the Colour Studio usage preview) */
export function usagesOfShade(ds: DesignSystem, familyId: string, shade: ShadeKey, themeId?: string): string[] {
  const theme = getTheme(ds, themeId)
  return Object.entries(theme.semantic)
    .filter(([, raw]) => raw === `${familyId}.${shade}`)
    .map(([name]) => name)
}
