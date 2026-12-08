/**
 * Token assistant: a fixed set of deterministic token operations read from a prompt with keyword rules.
 * Each operation is a pure function from a design system to a new one, so a proposal can be previewed,
 * edited (its parameters), and applied or thrown away without touching the system in between.
 */
import { NEUTRAL_TINT } from '../components/color/familyActions'
import { componentCatalog } from '../engine/componentCatalog'
import { auditAccessibility, type A11yCheck } from '../engine/a11y'
import { generateNeutralScale, generateScale, hexToOklch, isValidHex, normalizeHex } from '../engine/color'
import { generateTheme } from '../engine/themes'
import { buildTokenIndex, type TokenEntry } from '../engine/tokenModel'
import { rescaleTypography, SCALE_RATIOS } from '../engine/typography'
import type { ColorFamily, ColorRole, DesignSystem, Theme } from '../types/designSystem'
import type { ComponentDefinition } from '../component-generator/types/component.types'
import { tokenRefsIn } from '../component-generator/utils/tokenResolver'
import { findPhrase, hasPhrase, readColour, readFactor, type Evidence } from './text'

export type NeutralTint = 'brand' | 'pure' | 'warm' | 'cool'
export type ColourRole = Exclude<ColorRole, 'custom'>

export type TokenOperation =
  | { kind: 'neutral-palette'; tint: NeutralTint }
  | { kind: 'scale-spacing'; factor: number }
  | { kind: 'scale-radius'; factor: number }
  | { kind: 'dark-theme'; regenerate: boolean }
  | { kind: 'set-colour'; role: ColourRole; hex: string; regenerateThemes: boolean }
  | { kind: 'type-scale'; ratio: number; baseSize: number }
  /** The accessibility audit's suggested shades for failing contrast pairs */
  | { kind: 'contrast-fixes'; fixes: Array<{ themeId: string; token: string; value: string; label: string }> }

export const OPERATION_LABEL: Record<TokenOperation['kind'], string> = {
  'neutral-palette': 'Neutral palette', 'scale-spacing': 'Spacing scale', 'scale-radius': 'Corner radius scale', 'dark-theme': 'Dark theme', 'set-colour': 'Colour update', 'type-scale': 'Typography scale', 'contrast-fixes': 'Contrast fixes',
}

export interface ParsedTokenPrompt { op: TokenOperation; evidence: Evidence[]; assumptions: string[] }

const ROLE_WORDS: Array<[ColourRole, string[]]> = [
  ['primary', ['primary', 'brand', 'main']], ['secondary', ['secondary', 'accent']], ['neutral', ['neutral', 'gray', 'grey']],
  ['success', ['success', 'positive']], ['warning', ['warning', 'caution']], ['error', ['error', 'danger', 'destructive', 'negative']], ['info', ['info', 'informational']],
]

const RATIO_WORDS: Array<[number, string[]]> = [
  [1.125, ['major second']], [1.2, ['minor third']], [1.25, ['major third']], [1.333, ['perfect fourth']], [1.414, ['augmented fourth']], [1.5, ['perfect fifth']],
]

/** Read a token operation from a prompt; `null` when no operation matches */
export function parseTokenPrompt(prompt: string, ds: DesignSystem): ParsedTokenPrompt | null {
  const p = prompt
  const evidence: Evidence[] = []
  const assumptions: string[] = []
  const up = /\b(increase|more|bigger|larger|looser|loosen|airier|spacious|expand|grow|raise)\b/i.exec(p)
  const down = /\b(decrease|reduce|less|smaller|tighter|tighten|denser|compact|shrink|lower)\b/i.exec(p)

  // Dark theme
  const dark = findPhrase(p, ['dark theme', 'dark mode', 'night theme', 'dark version'])
  if (dark) {
    evidence.push({ field: 'Operation', value: 'Dark theme', phrase: dark })
    const has = ds.themes.some((t) => t.mode === 'dark')
    if (has) assumptions.push('The system already has a dark theme, so this regenerates its semantic tokens from the current palette. Manual edits to that theme are replaced.')
    return { op: { kind: 'dark-theme', regenerate: has }, evidence, assumptions }
  }

  // Typography scale
  const type = findPhrase(p, ['typography scale', 'type scale', 'typography', 'font sizes', 'font size', 'text sizes', 'type ramp', 'font scale', 'heading sizes'])
  if (type) {
    evidence.push({ field: 'Operation', value: 'Typography scale', phrase: type })
    let ratio = ds.typography.scaleRatio
    let baseSize = ds.typography.baseSize
    const named = RATIO_WORDS.find(([, w]) => hasPhrase(p, w))
    const num = /\b(1\.\d{1,3})\b/.exec(p)
    if (named) { ratio = named[0]; evidence.push({ field: 'Ratio', value: String(ratio), phrase: findPhrase(p, named[1])! }) }
    else if (num && Number(num[1]) >= 1.05 && Number(num[1]) <= 1.7) { ratio = Number(num[1]); evidence.push({ field: 'Ratio', value: num[1], phrase: num[0] }) }
    const base = /\b(1[0-9]|2[0-4])\s*px\b/.exec(p)
    if (base) { baseSize = Number(base[1]); evidence.push({ field: 'Base size', value: `${baseSize}px`, phrase: base[0] }) }
    if (!named && !num && !base) {
      if (up) { ratio = nextRatio(ratio, 1); evidence.push({ field: 'Direction', value: 'larger contrast between steps', phrase: up[0] }) }
      else if (down) { ratio = nextRatio(ratio, -1); evidence.push({ field: 'Direction', value: 'smaller contrast between steps', phrase: down[0] }) }
      else { ratio = 1.25; assumptions.push('No ratio was given, so the major third (1.25) is used. You can change it in the proposal.') }
    }
    return { op: { kind: 'type-scale', ratio, baseSize }, evidence, assumptions }
  }

  // Neutral palette
  const neutral = findPhrase(p, ['neutral palette', 'neutral colour palette', 'neutral color palette', 'neutral colors', 'neutral colours', 'gray palette', 'grey palette', 'gray scale', 'grey scale', 'greyscale', 'grayscale', 'neutrals'])
  if (neutral || (hasPhrase(p, ['neutral', 'gray', 'grey']) && hasPhrase(p, ['palette', 'scale', 'ramp']) && !readColour(p.replace(/\b(gray|grey)\b/gi, '')))) {
    evidence.push({ field: 'Operation', value: 'Neutral palette', phrase: neutral ?? 'neutral' })
    const tint: NeutralTint = hasPhrase(p, ['warm']) ? 'warm' : hasPhrase(p, ['cool', 'cold', 'blue-gray', 'blue gray']) ? 'cool' : hasPhrase(p, ['pure', 'true gray', 'true grey', 'untinted', 'no tint']) ? 'pure' : 'brand'
    if (tint !== 'brand') evidence.push({ field: 'Tint', value: tint, phrase: findPhrase(p, ['warm', 'cool', 'cold', 'blue-gray', 'blue gray', 'pure', 'true gray', 'true grey', 'untinted', 'no tint'])! })
    else assumptions.push('No tint was named, so the neutrals take a faint tint of the primary hue, as the generator does.')
    return { op: { kind: 'neutral-palette', tint }, evidence, assumptions }
  }

  // Spacing and radius
  const spacing = findPhrase(p, ['spacing', 'space', 'padding', 'gaps', 'whitespace', 'white space', 'density'])
  const radius = findPhrase(p, ['radius', 'radii', 'corners', 'rounding', 'roundness', 'rounder', 'border radius'])
  if (spacing || radius) {
    const which = radius && (!spacing || p.toLowerCase().indexOf(radius.toLowerCase()) < p.toLowerCase().indexOf(spacing!.toLowerCase())) ? 'radius' : 'spacing'
    evidence.push({ field: 'Operation', value: which === 'radius' ? 'Corner radius scale' : 'Spacing scale', phrase: (which === 'radius' ? radius : spacing)! })
    const f = readFactor(p)
    let factor: number
    if (f) { factor = f.factor; evidence.push({ field: 'Factor', value: `×${round2(factor)}`, phrase: f.phrase }) }
    else if (down || /\bsharper\b/i.test(p)) { factor = 0.8; evidence.push({ field: 'Direction', value: 'smaller', phrase: down?.[0] ?? 'sharper' }); assumptions.push('No amount was given, so values shrink by 20%. You can change the amount in the proposal.') }
    else if (up || /\brounder\b/i.test(p)) { factor = 1.25; evidence.push({ field: 'Direction', value: 'larger', phrase: up?.[0] ?? 'rounder' }); assumptions.push('No amount was given, so values grow by 25%. You can change the amount in the proposal.') }
    else return null
    return { op: which === 'radius' ? { kind: 'scale-radius', factor } : { kind: 'scale-spacing', factor }, evidence, assumptions }
  }

  // Colour update: "update primary color to teal", "make the brand colour #0d9488"
  const colourWord = findPhrase(p, ['colour', 'color', 'hue'])
  const colour = readColour(p)
  if (colour && (colourWord || /\b(update|change|set|make|use)\b/i.test(p))) {
    const roleHit = ROLE_WORDS.find(([, w]) => hasPhrase(p.replace(new RegExp(`\\b${colour.phrase}\\b`, 'i'), ''), w))
    const role: ColourRole = roleHit?.[0] ?? 'primary'
    if (roleHit) evidence.push({ field: 'Role', value: role, phrase: findPhrase(p, roleHit[1])! })
    else assumptions.push('No colour role was named, so this changes the primary colour.')
    evidence.push({ field: 'Operation', value: 'Colour update', phrase: colourWord ?? 'update' })
    evidence.push({ field: 'Colour', value: colour.hex, phrase: colour.phrase })
    if (!ds.colors.some((c) => c.role === role)) assumptions.push(`The system has no ${role} colour family yet; one is added.`)
    return { op: { kind: 'set-colour', role, hex: colour.hex, regenerateThemes: false }, evidence, assumptions }
  }
  return null
}

const round2 = (n: number) => Math.round(n * 100) / 100
function nextRatio(current: number, dir: 1 | -1): number {
  const list = SCALE_RATIOS.map((r) => r.value)
  const i = list.findIndex((v) => v >= current - 0.001)
  const at = i < 0 ? list.length - 1 : i
  return list[Math.min(list.length - 1, Math.max(0, at + dir))]
}

function uniqueThemeId(base: string, themes: Theme[]): string {
  let id = base
  let n = 2
  while (themes.some((t) => t.id === id)) id = `${base}-${n++}`
  return id
}

/** Apply an operation; pure, so the proposal can show the result before anything is saved */
export function applyTokenOperation(ds: DesignSystem, op: TokenOperation): DesignSystem {
  switch (op.kind) {
    case 'neutral-palette': {
      const primary = ds.colors.find((c) => c.role === 'primary')
      const hue = op.tint === 'warm' ? 70 : op.tint === 'cool' ? 250 : hexToOklch(primary?.base ?? '#64748b').h
      const tint = op.tint === 'pure' ? 0 : op.tint === 'brand' ? NEUTRAL_TINT : 0.015
      const scale = generateNeutralScale(hue, tint)
      const existing = ds.colors.find((c) => c.role === 'neutral')
      const family: ColorFamily = existing ? { ...existing, scale, base: scale['500'] } : { id: 'neutral', name: 'Neutral', role: 'neutral', base: scale['500'], scale, removable: false }
      return { ...ds, colors: existing ? ds.colors.map((c) => (c.id === existing.id ? family : c)) : [...ds.colors, family] }
    }
    case 'scale-spacing':
      return { ...ds, spacing: ds.spacing.map((s) => ({ ...s, value: s.value === 0 ? 0 : Math.max(1, Math.round(s.value * op.factor)) })) }
    case 'scale-radius':
      return { ...ds, radius: ds.radius.map((r) => ({ ...r, value: r.value >= 999 || r.value === 0 ? r.value : Math.min(64, Math.max(0, Math.round(r.value * op.factor))) })) }
    case 'dark-theme': {
      const generated = generateTheme('dark', ds.colors, ds.input.accessibility, ds.input.style)
      const existing = ds.themes.find((t) => t.mode === 'dark')
      if (existing && op.regenerate) return { ...ds, themes: ds.themes.map((t) => (t.id === existing.id ? { ...t, semantic: generated.semantic } : t)) }
      const theme: Theme = { ...generated, id: uniqueThemeId('dark', ds.themes), name: existing ? 'Dark (generated)' : 'Dark', removable: true }
      return { ...ds, themes: [...ds.themes, theme] }
    }
    case 'set-colour': {
      const hex = normalizeHex(op.hex)
      const family = ds.colors.find((c) => c.role === op.role)
      const scale = op.role === 'neutral' ? generateNeutralScale(hexToOklch(hex).h, Math.min(0.02, hexToOklch(hex).c)) : generateScale(hex)
      const nextFamily: ColorFamily = family ? { ...family, base: hex, scale } : { id: op.role, name: op.role.charAt(0).toUpperCase() + op.role.slice(1), role: op.role, base: hex, scale, removable: false }
      const colors = family ? ds.colors.map((c) => (c.id === family.id ? nextFamily : c)) : [...ds.colors, nextFamily]
      const input = op.role === 'primary' ? { ...ds.input, primaryColor: hex } : op.role === 'secondary' ? { ...ds.input, secondaryColor: hex } : ds.input
      const themes = op.regenerateThemes ? ds.themes.map((t) => ({ ...t, semantic: { ...t.semantic, ...generateTheme(t.mode, colors, ds.input.accessibility, ds.input.style).semantic } })) : ds.themes
      return { ...ds, input, colors, themes }
    }
    case 'type-scale':
      return { ...ds, typography: rescaleTypography(ds.typography, op.baseSize, op.ratio) }
    case 'contrast-fixes':
      return { ...ds, themes: ds.themes.map((t) => {
        const mine = op.fixes.filter((f) => f.themeId === t.id)
        return mine.length ? { ...t, semantic: { ...t.semantic, ...Object.fromEntries(mine.map((f) => [f.token, f.value])) } } : t
      }) }
  }
}

/** The audit's own shade suggestions for every failing contrast check, as one operation */
export function contrastFixOperation(ds: DesignSystem): TokenOperation | null {
  const fixes = auditAccessibility(ds).themes.flatMap((t) => t.checks.filter((c) => c.status === 'fail' && c.suggestion).map((c) => ({ themeId: t.themeId, token: c.suggestion!.token, value: c.suggestion!.value, label: `${t.themeName}: ${c.label} → ${c.suggestion!.value} (${c.suggestion!.ratio}:1)` })))
  const unique = [...new Map(fixes.map((f) => [`${f.themeId}|${f.token}`, f])).values()]
  return unique.length ? { kind: 'contrast-fixes', fixes: unique } : null
}

/** Problems with an operation's parameters, for the editable proposal */
export function validateOperation(op: TokenOperation): string | null {
  switch (op.kind) {
    case 'scale-spacing': case 'scale-radius': return op.factor > 0.25 && op.factor <= 4 ? null : 'Use a factor between 0.25 and 4.'
    case 'set-colour': return isValidHex(op.hex) ? null : 'Enter a hex colour such as #0d9488.'
    case 'contrast-fixes': return op.fixes.length ? null : 'Pick at least one fix.'
    case 'type-scale': return op.ratio >= 1.05 && op.ratio <= 1.7 && op.baseSize >= 10 && op.baseSize <= 24 ? null : 'Use a ratio between 1.05 and 1.7 and a base size between 10 and 24 px.'
    default: return null
  }
}

// ── What changes ──────────────────────────────────────────────────────────────

export interface TokenChangeRow {
  path: string
  theme?: string
  kind: 'added' | 'removed' | 'changed'
  before?: string
  after?: string
  /** `direct` when the stored value changed; `dependent` when only what it resolves to changed (it references a changed token) */
  how: 'direct' | 'dependent'
  /** Tokens this one points at, for dependent rows */
  via: string[]
}

const key = (e: TokenEntry, theme: Theme) => (e.themeDependent ? `${theme.id}|${e.path}` : e.path)

/** Every token whose stored or resolved value differs, per theme for theme-dependent tokens */
export function diffSystems(before: DesignSystem, after: DesignSystem): TokenChangeRow[] {
  const rows = new Map<string, TokenChangeRow>()
  const themeIds = new Set([...before.themes.map((t) => t.id), ...after.themes.map((t) => t.id)])
  for (const id of themeIds) {
    const tb = before.themes.find((t) => t.id === id)
    const ta = after.themes.find((t) => t.id === id)
    const b = tb ? new Map(buildTokenIndex(before, tb).map((e) => [key(e, tb), e])) : new Map<string, TokenEntry>()
    const a = ta ? new Map(buildTokenIndex(after, ta).map((e) => [key(e, ta), e])) : new Map<string, TokenEntry>()
    const themeName = (ta ?? tb)!.name
    for (const [k, ea] of a) {
      if (rows.has(k)) continue
      const eb = b.get(k)
      if (!eb) {
        // A token outside themes is compared under a theme both systems have
        if (!tb && !ea.themeDependent) continue
        rows.set(k, { path: ea.path, ...(ea.themeDependent ? { theme: themeName } : {}), kind: 'added', after: ea.resolved, how: 'direct', via: [] })
        continue
      }
      if (eb.value !== ea.value) rows.set(k, { path: ea.path, ...(ea.themeDependent ? { theme: themeName } : {}), kind: 'changed', before: eb.resolved, after: ea.resolved, how: 'direct', via: [] })
      else if (eb.resolved !== ea.resolved) rows.set(k, { path: ea.path, ...(ea.themeDependent ? { theme: themeName } : {}), kind: 'changed', before: eb.resolved, after: ea.resolved, how: 'dependent', via: ea.references })
    }
    for (const [k, eb] of b) if (!a.has(k) && !rows.has(k) && ta) rows.set(k, { path: eb.path, ...(eb.themeDependent ? { theme: themeName } : {}), kind: 'removed', before: eb.resolved, how: 'direct', via: [] })
  }
  return [...rows.values()].sort((x, y) => Number(x.how === 'dependent') - Number(y.how === 'dependent') || x.path.localeCompare(y.path, undefined, { numeric: true }))
}

export interface AffectedComponents {
  /** Studio components of the design system, by the semantic and component tokens they read */
  system: Array<{ id: string; name: string; tokens: string[] }>
  /** Components saved in the Component Generator */
  saved: Array<{ id: string; name: string; tokens: string[] }>
  /** Product components that reference a changed token's CSS variable, from the scan */
  product: Array<{ id: string; name: string; file: string; tokens: string[] }>
}

export interface ProductTokenUse { path: string; cssVar: string; users: string[] }

/** Components that read any of the changed token paths */
export function affectedComponents(rows: TokenChangeRow[], library: ComponentDefinition[], productUses: ProductTokenUse[] = [], productById: Map<string, { name: string; file: string }> = new Map()): AffectedComponents {
  const changed = new Set(rows.map((r) => r.path))
  const semantic = new Set([...changed].filter((p) => p.startsWith('color.')).map((p) => p.slice(6)))
  const system = componentCatalog().map((c) => ({ id: c.id, name: c.name, tokens: c.tokens.filter((t) => changed.has(t) || semantic.has(t)) })).filter((c) => c.tokens.length)
  const saved = library.map((d) => ({ id: d.id, name: d.name, tokens: tokenRefsIn(d).filter((t) => changed.has(t)) })).filter((c) => c.tokens.length)
  const byComponent = new Map<string, string[]>()
  for (const u of productUses) if (changed.has(u.path)) for (const id of u.users) byComponent.set(id, [...(byComponent.get(id) ?? []), u.path])
  const product = [...byComponent].map(([id, tokens]) => ({ id, name: productById.get(id)?.name ?? id, file: productById.get(id)?.file ?? '', tokens })).sort((a, b) => b.tokens.length - a.tokens.length)
  return { system, saved, product }
}

export interface ContrastShift { theme: string; label: string; before: string; after: string; required: number; ratioBefore: number | null; ratioAfter: number | null }

/** Contrast checks whose result changes between the two systems */
export function contrastShifts(before: DesignSystem, after: DesignSystem): { worse: ContrastShift[]; better: ContrastShift[]; counts: { before: Record<string, number>; after: Record<string, number> } } {
  const rb = auditAccessibility(before)
  const ra = auditAccessibility(after)
  const prior = new Map<string, A11yCheck>()
  for (const t of rb.themes) for (const c of t.checks) prior.set(`${t.themeId}|${c.id}`, c)
  const worse: ContrastShift[] = []
  const better: ContrastShift[] = []
  const rank = { pass: 0, warn: 1, fail: 2 }
  for (const t of ra.themes) for (const c of t.checks) {
    const p = prior.get(`${t.themeId}|${c.id}`)
    const shift: ContrastShift = { theme: t.themeName, label: c.label, before: p?.status ?? 'new', after: c.status, required: c.required, ratioBefore: p?.ratio ?? null, ratioAfter: c.ratio }
    if (!p) { if (c.status !== 'pass') worse.push(shift); continue }
    if (rank[c.status] > rank[p.status]) worse.push(shift)
    else if (rank[c.status] < rank[p.status]) better.push(shift)
  }
  return { worse, better, counts: { before: rb.counts, after: ra.counts } }
}

/** One-line description of an operation */
export function describeOperation(op: TokenOperation, ds: DesignSystem): string {
  switch (op.kind) {
    case 'neutral-palette': return `${ds.colors.some((c) => c.role === 'neutral') ? 'Regenerate' : 'Add'} the neutral scale (${op.tint === 'brand' ? 'tinted with the primary hue' : op.tint === 'pure' ? 'untinted' : `${op.tint} tint`})`
    case 'scale-spacing': return `Multiply every spacing step by ${round2(op.factor)} (${op.factor >= 1 ? '+' : ''}${Math.round((op.factor - 1) * 100)}%)`
    case 'scale-radius': return `Multiply every corner radius by ${round2(op.factor)}; none and full stay as they are`
    case 'dark-theme': return op.regenerate ? 'Regenerate the dark theme\'s semantic tokens from the palette' : 'Add a dark theme generated from the palette'
    case 'set-colour': return `Set the ${op.role} colour to ${op.hex} and regenerate its scale${op.regenerateThemes ? ', then re-pick theme shades for contrast' : ''}`
    case 'type-scale': return `Type scale ratio ${op.ratio} on a ${op.baseSize}px base`
    case 'contrast-fixes': return `Point ${op.fixes.length} semantic token${op.fixes.length === 1 ? '' : 's'} at the shades the accessibility audit suggests`
  }
}
