/**
 * Writes behind the Token Explorer. Every edit goes through here so the UI
 * never reaches into the model directly, and so the same code can serve
 * quick fixes and imports later.
 */
import type { CustomToken, DesignSystem, Theme, TokenType } from '../types/designSystem'
import { isValidHex, normalizeHex } from './color'
import { generateDesignSystem } from './generator'
import { isReference } from './resolve'
import { buildTokenIndex, parseBraceReference, resolvePath, type TokenEntry, type TokenSource } from './tokenModel'
import { newId } from '../utils/id'

const num = (v: string) => Number.parseFloat(String(v).replace(/px|em|rem$/i, ''))

/** Apply a new raw value to the token described by `source`. Returns a new system; the input is not mutated. */
export function setTokenValue(ds: DesignSystem, source: TokenSource, value: string, themeId: string): DesignSystem {
  const v = value.trim()
  switch (source.kind) {
    case 'shade':
      return { ...ds, colors: ds.colors.map((f) => (f.id === source.familyId ? { ...f, scale: { ...f.scale, [source.shade]: normalizeHex(v) }, base: f.scale[source.shade as keyof typeof f.scale] === f.base ? normalizeHex(v) : f.base } : f)) }
    case 'semantic':
      return { ...ds, themes: ds.themes.map((t) => (t.id === themeId ? { ...t, semantic: { ...t.semantic, [source.name]: v } } : t)) }
    case 'font':
      return { ...ds, typography: { ...ds.typography, [source.slot]: { ...ds.typography[source.slot], stack: v, family: v.split(',')[0].replace(/["']/g, '').trim() || ds.typography[source.slot].family, googleQuery: undefined } } }
    case 'typeStyle':
      return { ...ds, typography: { ...ds.typography, styles: ds.typography.styles.map((s) => (s.id === source.id ? { ...s, [source.prop]: num(v) } : s)) } }
    case 'spacing':
      return { ...ds, spacing: ds.spacing.map((s) => (s.id === source.id ? { ...s, value: num(v) } : s)) }
    case 'radius':
      return { ...ds, radius: ds.radius.map((r) => (r.id === source.id ? { ...r, value: num(v) } : r)) }
    case 'shadow':
      return { ...ds, shadows: ds.shadows.map((s) => (s.id === source.id ? { ...s, value: v } : s)) }
    case 'sizing':
      return { ...ds, sizing: ds.sizing.map((s) => (s.id === source.id ? { ...s, value: num(v) } : s)) }
    case 'border':
      return { ...ds, borders: ds.borders.map((b) => (b.id === source.id ? { ...b, value: num(v) } : b)) }
    case 'opacity':
      return { ...ds, opacity: ds.opacity.map((o) => (o.id === source.id ? { ...o, value: num(v) } : o)) }
    case 'zIndex':
      return { ...ds, zIndex: ds.zIndex.map((z) => (z.id === source.id ? { ...z, value: Math.round(num(v)) } : z)) }
    case 'breakpoint':
      return { ...ds, layout: { ...ds.layout, breakpoints: ds.layout.breakpoints.map((b) => (b.id === source.id ? { ...b, value: num(v) } : b)) } }
    case 'container':
      return { ...ds, layout: { ...ds.layout, containers: ds.layout.containers.map((c) => (c.id === source.id ? { ...c, value: num(v) } : c)) } }
    case 'grid':
      return { ...ds, layout: { ...ds.layout, [source.prop]: Math.round(num(v)) } }
    case 'component':
      return { ...ds, componentTokens: ds.componentTokens.map((c) => (c.id === source.id ? { ...c, value: v } : c)) }
    case 'custom':
      return { ...ds, customTokens: ds.customTokens.map((c) => (c.id === source.id ? { ...c, value: v } : c)) }
  }
}

/** What the generator would produce from this system's input; used for "reset to generated" */
export function generatedSystem(ds: DesignSystem): DesignSystem {
  return generateDesignSystem(ds.input, ds)
}

/** The generated value for a token, matched by path (semantic tokens by theme mode) */
export function generatedValueFor(generated: DesignSystem, theme: Theme, entry: TokenEntry): string | undefined {
  if (entry.tier === 'custom') return undefined
  const genTheme = generated.themes.find((t) => t.mode === theme.mode) ?? generated.themes[0]
  const match = buildTokenIndex(generated, genTheme).find((e) => e.path === entry.path)
  return match?.value
}

/* ---------------------------------------------------------------- custom tokens */

const PATH_RE = /^[a-z][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$/

/** Null when valid, otherwise a user-facing message */
export function validateTokenName(name: string, existingPaths: Iterable<string>, ownId?: string, ds?: DesignSystem): string | null {
  const n = name.trim()
  if (!n) return 'Give the token a name.'
  if (!PATH_RE.test(n)) return 'Use lowercase dot paths: group.name or group.sub.name (letters, digits and hyphens).'
  for (const p of existingPaths) {
    if (p === n) {
      const own = ds?.customTokens.find((c) => c.name === n)
      if (!own || own.id !== ownId) return 'A token with this path already exists.'
    }
  }
  return null
}

export function validateTokenValue(value: string, type: TokenType, ds: DesignSystem, theme: Theme): string | null {
  const v = value.trim()
  if (!v) return 'Enter a value or a {reference}.'
  const ref = parseBraceReference(v)
  if (ref) {
    const r = resolvePath(ds, theme, ref)
    if (!r) return `{${ref}} does not point at an existing token.`
    return null
  }
  if (v.startsWith('{') || v.endsWith('}')) return 'References are written as {group.name}.'
  switch (type) {
    case 'color':
      if (isValidHex(v) || /^(rgb|hsl|oklch)a?\(/.test(v) || v === 'transparent' || isReference(v)) return null
      return 'Colours are hex (#1f2937), rgb()/hsl()/oklch(), transparent or a family.shade reference.'
    case 'dimension':
    case 'border':
      return /^-?\d*\.?\d+(px|rem|em|%)$/.test(v) ? null : 'Dimensions need a unit, e.g. 12px or 0.5rem.'
    case 'opacity': {
      const n = Number(v)
      return Number.isFinite(n) && n >= 0 && n <= 1 ? null : 'Opacity is a number between 0 and 1.'
    }
    case 'zIndex':
    case 'number':
    case 'fontWeight':
      return /^-?\d+(\.\d+)?$/.test(v) ? null : 'Enter a plain number.'
    default:
      return null
  }
}

export function addCustomToken(ds: DesignSystem, token: Omit<CustomToken, 'id'>): DesignSystem {
  return { ...ds, customTokens: [...ds.customTokens, { ...token, id: newId('tok'), name: token.name.trim() }] }
}

export function updateCustomToken(ds: DesignSystem, id: string, patch: Partial<Omit<CustomToken, 'id'>>): DesignSystem {
  return { ...ds, customTokens: ds.customTokens.map((c) => (c.id === id ? { ...c, ...patch } : c)) }
}

/** Removes the token and rewrites any reference to it with its resolved literal so nothing breaks */
export function deleteCustomToken(ds: DesignSystem, id: string, theme: Theme): DesignSystem {
  const victim = ds.customTokens.find((c) => c.id === id)
  if (!victim) return ds
  const literal = resolvePath(ds, theme, victim.name)?.resolved ?? victim.value
  const swap = (v: string) => (parseBraceReference(v) === victim.name ? literal : v)
  return {
    ...ds,
    customTokens: ds.customTokens.filter((c) => c.id !== id).map((c) => ({ ...c, value: swap(c.value) })),
    componentTokens: ds.componentTokens.map((c) => ({ ...c, value: swap(c.value) })),
  }
}
