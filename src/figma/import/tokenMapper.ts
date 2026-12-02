/**
 * Maps parsed tokens onto the design system: proposes a destination per
 * top-level group, translates incoming paths to system paths, finds duplicates,
 * missing values, unresolved aliases and conflicts, then applies the user's
 * decisions through `setTokenValue` / `addCustomToken` only.
 *
 * Limits: the engine can change values, not structure. Unmatched tokens become
 * custom tokens when their group is mapped; they keep their incoming path
 * unless its head is a reserved system group (`color`, `spacing`, …), in which
 * case they are created under `imported.` because `resolvePath` would never
 * reach a custom token behind a reserved head. Conflicts are keyed by
 * `path` or `path@set` for tokens that come from a theme set.
 */
import type { DesignSystem, Theme, TokenType } from '../../types/designSystem'
import { SHADE_KEYS } from '../../types/designSystem'
import { isValidHex, normalizeHex } from '../../engine/color'
import { SEMANTIC_TOKEN_DEFS } from '../../engine/themes'
import { addCustomToken, setTokenValue } from '../../engine/tokenEdits'
import { buildTokenIndex, type TokenCategory, type TokenEntry } from '../../engine/tokenModel'
import { newId } from '../../utils/id'
import type { ApplyResult, ChangeRecord, DetectedFormat, GroupTarget, ImportConflict, ImportDecisions, ImportReview, ParsedToken } from '../types/figma.types'
import { aliasPath } from './figmaTokenImporter'

/* ------------------------------------------------------------------ group naming */

/** Incoming head names that mean a category; the first entry is the system's own head */
const HEADS: Array<[GroupTarget, string[]]> = [
  ['Colors', ['color', 'colors', 'colour', 'colours', 'palette', 'theme', 'themes']],
  ['Spacing', ['spacing', 'space', 'spaces', 'gap']],
  ['Radius', ['radius', 'radii', 'borderradius', 'border-radius', 'rounded']],
  ['Shadows', ['shadow', 'shadows', 'elevation', 'boxshadow', 'box-shadow', 'effect', 'effects']],
  ['Typography', ['typography', 'font', 'fonts', 'text', 'type']],
  ['Sizing', ['sizing', 'size', 'sizes']],
  ['Opacity', ['opacity', 'opacities', 'alpha']],
  ['Z-index', ['z', 'zindex', 'z-index', 'layer', 'layers']],
  ['Borders', ['border', 'borders', 'borderwidth', 'border-width', 'stroke']],
  ['Breakpoints', ['breakpoint', 'breakpoints', 'screen', 'screens']],
  ['Layout', ['layout', 'container', 'containers', 'grid']],
]
const CANONICAL: Partial<Record<GroupTarget, string>> = { Colors: 'color', semantic: 'color', Spacing: 'spacing', Radius: 'radius', Shadows: 'shadow', Sizing: 'sizing', Opacity: 'opacity', 'Z-index': 'z', Borders: 'border', Breakpoints: 'breakpoint' }
const RESERVED_HEADS = new Set(['color', 'font', 'text', 'spacing', 'radius', 'shadow', 'sizing', 'border', 'opacity', 'z', 'breakpoint', 'container', 'grid'])

const SEMANTIC_NAMES = new Set(SEMANTIC_TOKEN_DEFS.map((d) => d.name))
const SEMANTIC_GROUPS = new Set(SEMANTIC_TOKEN_DEFS.map((d) => d.name.split('.')[0]))
const isShade = (s: string) => (SHADE_KEYS as readonly string[]).includes(s)

export const groupOf = (path: string) => path.split('.')[0]

/** Propose a destination for one incoming top-level group */
export function proposeGroupTarget(group: string, tokens: ParsedToken[], ds: DesignSystem): GroupTarget {
  const g = group.toLowerCase()
  if (g === 'theme' || g === 'themes') return 'semantic'
  for (const [target, names] of HEADS) {
    if (!names.includes(g)) continue
    if (target === 'Colors') {
      // A colour group whose sub-groups are all semantic (text, surface …) and never family.shade → semantic
      const rests = tokens.map((t) => t.path.split('.').slice(1))
      const anyShade = rests.some((r) => r.length === 2 && isShade(r[1]))
      const allSemantic = rests.length > 0 && rests.every((r) => SEMANTIC_GROUPS.has(r[0]))
      return !anyShade && allSemantic ? 'semantic' : 'Colors'
    }
    return target
  }
  if (ds.componentTokens.some((c) => groupOf(c.name) === group)) return 'Components'
  if (ds.customTokens.some((c) => groupOf(c.name) === group)) return 'Custom'
  // A group whose tokens are all semantic-looking colours (text.primary …) → semantic
  if (SEMANTIC_GROUPS.has(g) && tokens.every((t) => t.type === 'color')) return 'semantic'
  return 'ignore'
}

/** Map set names (`theme-light`, `Dark`, `light`) to theme ids by id, name or mode */
export function proposeThemeMap(tokens: ParsedToken[], ds: DesignSystem): Record<string, string> {
  const out: Record<string, string> = {}
  const sets = [...new Set(tokens.map((t) => t.set).filter((s): s is string => !!s))]
  for (const set of sets) {
    const norm = set.toLowerCase().replace(/^themes?[-_. ]/, '')
    const hit = ds.themes.find((t) => t.id.toLowerCase() === norm || t.name.toLowerCase() === norm || t.mode === norm)
    if (hit) out[set] = hit.id
  }
  return out
}

/* ------------------------------------------------------------------ path translation */

export interface SystemTarget { path: string; theme?: string }

const TYPO_PROP: Record<string, string> = { fontSize: 'size', fontWeight: 'weight', lineHeight: 'line-height', letterSpacing: 'letter-spacing', size: 'size', weight: 'weight', 'line-height': 'line-height', 'letter-spacing': 'letter-spacing' }

/**
 * Translate an incoming path to the path the token index uses, without
 * consulting the system: W3C `theme.<id>.x.y` → `color.x.y` (theme id kept),
 * `typography.h1.fontSize` → `text.h1.size`, `layout.grid.columns` →
 * `grid.columns`, alias heads (`colour`, `space`, `radii` …) → system heads.
 */
export function toSystemPath(path: string, target?: GroupTarget): SystemTarget {
  const parts = path.split('.')
  const head = parts[0].toLowerCase()
  if ((head === 'theme' || head === 'themes') && parts.length >= 3) return { path: `color.${parts.slice(2).join('.')}`, theme: parts[1] }
  if (head === 'typography' || head === 'type') {
    if (parts[1] === 'fontFamily' || parts[1] === 'fontFamilies' || parts[1] === 'family') return { path: `font.${parts.slice(2).join('.')}` }
    if (parts.length === 3 && TYPO_PROP[parts[2]]) return { path: `text.${parts[1]}.${TYPO_PROP[parts[2]]}` }
    return { path }
  }
  if (head === 'layout' && parts.length >= 3) {
    const sub = parts[1] === 'breakpoints' ? 'breakpoint' : parts[1] === 'containers' ? 'container' : parts[1]
    return { path: `${sub}.${parts.slice(2).join('.')}` }
  }
  for (const [t, names] of HEADS) {
    if (names.includes(head) && CANONICAL[t] && (!target || target === t || (target === 'semantic' && t === 'Colors'))) return { path: [CANONICAL[t], ...parts.slice(1)].join('.') }
  }
  if (target && CANONICAL[target] && head !== CANONICAL[target]) return { path: [CANONICAL[target], ...parts.slice(1)].join('.') }
  return { path }
}

/* ------------------------------------------------------------------ review */

const baseThemeOf = (ds: DesignSystem) => ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]
const conflictKey = (t: ParsedToken) => (t.set ? `${t.path}@${t.set}` : t.path)

interface Indexes { base: Theme; byTheme: Map<string, Map<string, TokenEntry>> }
function indexes(ds: DesignSystem): Indexes {
  const base = baseThemeOf(ds)
  const byTheme = new Map(ds.themes.map((t) => [t.id, new Map(buildTokenIndex(ds, t).map((e) => [e.path, e]))]))
  return { base, byTheme }
}

/** Resolve the theme a token targets: explicit W3C theme segment, mapped set, or the base theme for global/unset */
function themeFor(token: ParsedToken, sys: SystemTarget, themeMap: Record<string, string>, ds: DesignSystem): Theme | null {
  const base = baseThemeOf(ds)
  const setName = sys.theme ?? token.set
  if (!setName || setName === 'global' || setName === 'base') return base
  const id = themeMap[setName] ?? (ds.themes.some((t) => t.id === setName) ? setName : undefined)
  return id ? ds.themes.find((t) => t.id === id) ?? null : null
}

const toPx = (v: string): string | null => {
  const m = /^(-?\d*\.?\d+)(px|rem|em)?$/.exec(v.trim())
  if (!m) return null
  const n = Number.parseFloat(m[1])
  return `${m[2] === 'rem' || m[2] === 'em' ? n * 16 : n}px`
}

/** The value `setTokenValue` should receive for `entry`, or null when the incoming value cannot be written there */
export function writeValueFor(entry: TokenEntry, token: ParsedToken, groupMapping: Record<string, GroupTarget>, ds: DesignSystem): string | null {
  const v = token.value.trim()
  const alias = token.alias ? aliasPath(token.alias) : null
  const aliasSys = alias ? toSystemPath(alias, groupMapping[groupOf(alias)]).path : null
  switch (entry.source.kind) {
    case 'shade': return isValidHex(v) ? normalizeHex(v) : null
    case 'semantic': {
      if (aliasSys) {
        const p = aliasSys.split('.')
        if (p[0] === 'color' && p.length === 3 && isShade(p[2]) && ds.colors.some((c) => c.id === p[1])) return `${p[1]}.${p[2]}`
      }
      if (isValidHex(v)) return normalizeHex(v)
      return v === 'transparent' || /^(rgb|hsl|oklch)a?\(/.test(v) ? v : null
    }
    case 'font': return v && !aliasPath(v) ? v : null
    case 'typeStyle': {
      if (entry.source.prop === 'letterSpacing') {
        const m = /^(-?\d*\.?\d+)(em|px|%)?$/.exec(v)
        if (!m) return null
        const n = Number.parseFloat(m[1])
        return `${m[2] === 'px' ? n / 16 : m[2] === '%' ? n / 100 : n}em`
      }
      if (entry.source.prop === 'lineHeight') {
        const m = /^(-?\d*\.?\d+)(%|px)?$/.exec(v)
        if (!m) return null
        const n = Number.parseFloat(m[1])
        if (m[2] === '%') return String(n / 100)
        if (m[2] === 'px') { const size = ds.typography.styles.find((s) => s.id === (entry.source as { id: string }).id)?.fontSize; return size ? String(Math.round((n / size) * 100) / 100) : null }
        return String(n)
      }
      if (entry.source.prop === 'fontWeight') return /^\d+$/.test(v) ? v : null
      return toPx(v)
    }
    case 'spacing': case 'radius': case 'sizing': case 'border': case 'breakpoint': case 'container': return toPx(v)
    case 'grid': return entry.source.prop === 'gridColumns' ? (/^\d+$/.test(v) ? v : null) : toPx(v)
    case 'shadow': return v && !aliasPath(v) ? v : null
    case 'opacity': { const n = Number.parseFloat(v); return Number.isFinite(n) ? String(/%$/.test(v) ? n / 100 : n) : null }
    case 'zIndex': return /^-?\d+$/.test(v) ? v : null
    case 'component': case 'custom': {
      if (aliasSys && aliasSys !== entry.path) return `{${aliasSys}}`
      return v && !aliasPath(v) ? v : null
    }
  }
}

/** Compare what would be written with what is stored, through resolved values when the forms differ */
function sameValue(entry: TokenEntry, write: string): boolean {
  const canon = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
  if (canon(entry.value) === canon(write)) return true
  if (canon(entry.resolved) === canon(write)) return true
  // `{radius.md}` vs `8px` and vice versa
  return false
}

/** Review a parsed token list against the system: proposes group mapping, lists problems, counts matches */
export function reviewImport(tokens: ParsedToken[], ds: DesignSystem, format: DetectedFormat = 'unknown'): ImportReview {
  const groups = new Map<string, ParsedToken[]>()
  for (const t of tokens) { const g = groupOf(t.path); groups.set(g, [...(groups.get(g) ?? []), t]) }
  const groupMapping: Record<string, GroupTarget> = {}
  for (const [g, list] of groups) groupMapping[g] = proposeGroupTarget(g, list, ds)
  const themeMap = proposeThemeMap(tokens, ds)

  const seen = new Map<string, Set<string>>()
  for (const t of tokens) { const k = conflictKey(t); seen.set(k, new Set([...(seen.get(k) ?? []), t.value])) }
  const duplicates = [...seen.entries()].filter(([, vals]) => vals.size > 1).map(([path, vals]) => ({ path, values: [...vals] }))
  const missingValues = [...new Set(tokens.filter((t) => t.value === '').map((t) => t.path))]
  const unresolvedAliases = [...new Set(tokens.filter((t) => aliasPath(t.value) !== null).map((t) => t.path))]

  const idx = indexes(ds)
  const conflicts: ImportConflict[] = []
  let matched = 0, unmatched = 0
  for (const t of tokens) {
    const target = groupMapping[groupOf(t.path)]
    if (target === 'ignore') continue
    const found = locate(t, target, idx, themeMap, ds)
    if (!found) { unmatched++; continue }
    matched++
    const write = writeValueFor(found.entry, t, groupMapping, ds)
    if (write !== null && !sameValue(found.entry, write)) conflicts.push({ path: conflictKey(t), incoming: t.value, existing: found.entry.value, existingPath: found.entry.path })
  }
  return { format, tokens, duplicates, missingValues, unresolvedAliases, conflicts, groupMapping, matched, unmatched }
}

interface Located { entry: TokenEntry; theme: Theme }

/** Find the index entry an incoming token lands on, for the theme it targets */
function locate(t: ParsedToken, target: GroupTarget, idx: Indexes, themeMap: Record<string, string>, ds: DesignSystem): Located | null {
  const sys = toSystemPath(t.path, target)
  let path = sys.path
  if (target === 'semantic') {
    const rest = sys.path.replace(/^color\./, '')
    path = `color.${rest}`
    if (!SEMANTIC_NAMES.has(rest) && !idx.base.semantic[rest]) {
      // Unknown head mapped to semantic: `brand.text.primary` → `color.text.primary`
      const tail = t.path.split('.').slice(1).join('.')
      path = `color.${tail}`
    }
  }
  const theme = themeFor(t, sys, themeMap, ds)
  if (!theme) return null
  const entry = idx.byTheme.get(theme.id)?.get(path)
  if (!entry) return null
  if (entry.tier === 'semantic' && target !== 'semantic' && target !== 'Colors') return null
  return { entry, theme }
}

/* ------------------------------------------------------------------ apply */

const now = () => new Date().toISOString()
const record = (systemId: string, path: string, previous: string | null, next: string | null, action: string): ChangeRecord => ({ id: newId('chg'), at: now(), systemId, path, previous, next, source: 'import', action })

const TYPE_FOR: Record<string, TokenType> = { color: 'color', dimension: 'dimension', fontFamily: 'fontFamily', fontWeight: 'fontWeight', number: 'number', shadow: 'shadow', typography: 'typography', opacity: 'opacity', border: 'border', other: 'dimension' }

/** Name for a custom token created from an unmatched or renamed incoming token */
export function customNameFor(path: string, suffix = ''): string {
  const clean = path.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/\.+/g, '.').replace(/^[.-]+|[.-]+$/g, '')
  const parts = clean.split('.').filter(Boolean)
  if (RESERVED_HEADS.has(parts[0]) || parts.length < 2) return `imported.${parts.join('-')}${suffix}`
  return `${parts.join('.')}${suffix}`
}

/**
 * Apply an import. Writes matched tokens through `setTokenValue`, creates
 * custom tokens for unmatched tokens whose group is mapped, never touches
 * ignored groups, and honours conflict choices (`keep-existing`,
 * `use-incoming` (default), `rename-incoming` → custom token with `-imported`).
 */
export function applyImport(ds: DesignSystem, review: ImportReview, decisions: ImportDecisions): { ds: DesignSystem; result: ApplyResult } {
  let next = ds
  const changes: ChangeRecord[] = []
  let applied = 0, skipped = 0, created = 0
  const conflictKeys = new Set(review.conflicts.map((c) => c.path))
  const groupMapping = { ...review.groupMapping, ...decisions.groupMapping }
  const existingNames = new Set([...ds.customTokens.map((c) => c.name), ...buildTokenIndex(ds, baseThemeOf(ds)).map((e) => e.path)])

  const create = (t: ParsedToken, name: string, category: string) => {
    if (existingNames.has(name)) { skipped++; return }
    const alias = t.alias ? aliasPath(t.alias) : aliasPath(t.value)
    const aliasSys = alias ? toSystemPath(alias, groupMapping[groupOf(alias)]).path : null
    const aliasKnown = aliasSys !== null && existingNames.has(aliasSys)
    const value = aliasKnown ? `{${aliasSys}}` : t.value
    // An alias the parser could not resolve and the system does not know has no usable value
    if (!value || (aliasPath(value) && !aliasKnown)) { skipped++; return }
    next = addCustomToken(next, { name, value, type: TYPE_FOR[t.type] ?? 'dimension', category, description: t.description })
    existingNames.add(name)
    created++
    changes.push(record(ds.id, name, null, value, 'import: created custom token'))
  }

  let idx = indexes(next)
  let indexedFor = next
  for (const t of review.tokens) {
    const target = groupMapping[groupOf(t.path)]
    if (!target || target === 'ignore') continue
    if (t.value === '') { skipped++; continue }
    if (indexedFor !== next) { idx = indexes(next); indexedFor = next }
    const found = locate(t, target, idx, decisions.themeMap, next)
    if (!found) { create(t, customNameFor(t.path), target === 'semantic' ? 'Colors' : target); continue }
    const key = conflictKey(t)
    const choice = conflictKeys.has(key) ? decisions.conflicts[key] ?? 'use-incoming' : 'use-incoming'
    if (choice === 'keep-existing') { skipped++; continue }
    if (choice === 'rename-incoming') { create(t, customNameFor(t.path, '-imported'), target === 'semantic' ? 'Colors' : (target as TokenCategory)); continue }
    const write = writeValueFor(found.entry, t, groupMapping, next)
    if (write === null) { skipped++; continue }
    if (sameValue(found.entry, write)) { skipped++; continue }
    next = setTokenValue(next, found.entry.source, write, found.theme.id)
    applied++
    const taggedPath = found.entry.themeDependent && found.entry.tier === 'semantic' ? `${found.entry.path}@${found.theme.id}` : found.entry.path
    changes.push(record(ds.id, taggedPath, found.entry.value, write, `import: ${review.format}`))
  }
  if (applied || created) next = { ...next, updatedAt: now() }
  return { ds: next, result: { applied, skipped, created, changes } }
}
