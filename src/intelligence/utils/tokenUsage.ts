/**
 * Where tokens are consumed. Three sources are combined:
 *   1. `var(--ds-…)` references in the component stylesheet (`preview.css`)
 *   2. token declarations on the component registry (`COMPONENTS[].tokens`)
 *   3. other tokens pointing at the token (`referencedBy` from the token index)
 *
 * The stylesheet and the registry are the only consumers the engine can see, so
 * usage here is a proxy for how a product would consume the system, not proof.
 */
import previewCss from '../../styles/preview.css?raw'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { buildTokenIndex, type TokenEntry } from '../../engine/tokenModel'
import { COMPONENTS, type ComponentDef, type TokenUsage } from '../../components/ui-library/registry'

type TokenKind = TokenUsage['kind']

/* ------------------------------------------------------------------ css */

export interface CssRule { selectors: string[]; body: string }
export interface HardcodedColor { selector: string; property: string; literal: string; block: string }

export interface CssScan {
  rules: CssRule[]
  /** `--ds-color-text-primary` → number of `var()` references */
  varCounts: Map<string, number>
  /** `.ds-<block>` → variables its rules reference */
  blockVars: Map<string, Set<string>>
  hardcoded: HardcodedColor[]
}

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** Flatten nested at-rules into a list of plain rules; keyframes bodies are kept as a rule with the `@keyframes` selector */
function parseRules(css: string, out: CssRule[] = []): CssRule[] {
  let i = 0
  while (i < css.length) {
    const open = css.indexOf('{', i)
    if (open < 0) break
    const prelude = css.slice(i, open).trim()
    let depth = 1, j = open + 1
    while (j < css.length && depth > 0) {
      if (css[j] === '{') depth++
      else if (css[j] === '}') depth--
      j++
    }
    const body = css.slice(open + 1, j - 1)
    i = j
    if (!prelude) continue
    if (prelude.startsWith('@media') || prelude.startsWith('@supports')) parseRules(body, out)
    else if (!prelude.startsWith('@')) out.push({ selectors: prelude.split(',').map((s) => s.trim()).filter(Boolean), body: body.trim() })
  }
  return out
}

/** `.ds-btn--primary:hover .ds-icon` → `ds-btn` (first block in the selector) */
export function blockOfSelector(selector: string): string | null {
  const m = /\.(ds-[a-z0-9]+(?:-[a-z0-9]+)*?)(?=--|__|[^a-z0-9-]|$)/i.exec(selector)
  return m ? m[1] : null
}

const COLOR_LITERAL = /#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b|\b(?:rgb|rgba|hsl|hsla)\((?!\s*var)[^)]*\)/gi

const cache = new Map<string, CssScan>()

/** The bundled stylesheet source. Empty under test runners that stub CSS modules; pass the source explicitly there. */
export const BUNDLED_PREVIEW_CSS: string = typeof previewCss === 'string' ? previewCss : ''

/**
 * Parse a component stylesheet (the bundled `preview.css` by default): variable
 * usage per `.ds-*` block and hard-coded colour literals. Cached per source.
 */
export function scanPreviewCss(source: string = BUNDLED_PREVIEW_CSS): CssScan {
  const hit = cache.get(source)
  if (hit) return hit
  const rules = parseRules(stripComments(source))
  const varCounts = new Map<string, number>()
  const blockVars = new Map<string, Set<string>>()
  const hardcoded: HardcodedColor[] = []
  for (const rule of rules) {
    const vars = [...rule.body.matchAll(/var\((--ds-[a-z0-9-]+)/gi)].map((m) => m[1])
    for (const v of vars) varCounts.set(v, (varCounts.get(v) ?? 0) + 1)
    const blocks = new Set(rule.selectors.map(blockOfSelector).filter((b): b is string => b !== null && b !== 'ds-preview'))
    for (const b of blocks) {
      const set = blockVars.get(b) ?? new Set<string>()
      for (const v of vars) set.add(v)
      blockVars.set(b, set)
    }
    if (!blocks.size) continue
    for (const decl of rule.body.split(';')) {
      const idx = decl.indexOf(':')
      if (idx < 0) continue
      const property = decl.slice(0, idx).trim()
      const value = decl.slice(idx + 1)
      for (const m of value.matchAll(COLOR_LITERAL)) {
        for (const b of blocks) hardcoded.push({ selector: rule.selectors.join(', '), property, literal: m[0], block: b })
      }
    }
  }
  const scan: CssScan = { rules, varCounts, blockVars, hardcoded }
  cache.set(source, scan)
  return scan
}

/* ------------------------------------------------------------------ path mapping */

/** Helper variables <DsPreview> injects from density; they stand in for sizing tokens */
const HELPER_VARS: Record<string, string> = {
  '--ds-control-h-sm': 'sizing.control-sm',
  '--ds-control-h-md': 'sizing.control-md',
  '--ds-control-h-lg': 'sizing.control-lg',
  '--ds-control-px': 'sizing.control-padding-x',
  '--ds-gap': 'sizing.control-gap',
}

const PRIMITIVE_HEADS = ['radius', 'shadow', 'spacing', 'sizing', 'font', 'opacity', 'z', 'breakpoint', 'container']

/**
 * A registry token (`interactive.primary`, `control.h.md`, `neutral.950`,
 * `radius.md`, `text.label.size`, `font.body`) → the token-index path. The
 * usage `kind` disambiguates names that exist in two tiers (`border.default`
 * is a colour when kind is 'color', a width otherwise; `text.x.y` is a type
 * style, `text.x` a colour).
 */
export function componentTokenToPath(token: string, kind?: TokenKind): string {
  const m = /^control\.h\.(sm|md|lg)$/.exec(token)
  if (m) return `sizing.control-${m[1]}`
  if (kind === 'color') return `color.${token}`
  const parts = token.split('.')
  const [head] = parts
  if (PRIMITIVE_HEADS.includes(head)) return token
  if (head === 'text' && parts.length === 3) return token
  if (head === 'border' && kind !== undefined) return token
  return `color.${token}`
}

/** Map every `--ds-*` variable to a token path using the index (so component tokens such as `--ds-button-radius` resolve too) */
export function cssVarToPath(varName: string, index: TokenEntry[]): string | null {
  if (varName in HELPER_VARS) return HELPER_VARS[varName]
  const key = varName.replace(/^--ds-/, '--')
  const entry = index.find((e) => e.cssVar === key)
  return entry?.path ?? null
}

/* ------------------------------------------------------------------ usage map */

export interface TokenUsageInfo {
  path: string
  /** css + components + references */
  count: number
  css: number
  components: number
  references: number
  /** Component ids that declare the token */
  usedBy: string[]
}

export type UsageMap = Map<string, TokenUsageInfo>

/** Build usage for every path in the index (0 for unused) using the union of all themes' indexes for lookups */
export function buildUsageMap(indexes: Map<string, TokenEntry[]>, scan: CssScan = scanPreviewCss(), components: ComponentDef[] = COMPONENTS): UsageMap {
  const usage: UsageMap = new Map()
  const union: TokenEntry[] = []
  const seen = new Set<string>()
  for (const idx of indexes.values()) for (const e of idx) if (!seen.has(e.path)) { seen.add(e.path); union.push(e) }
  const ensure = (path: string) => {
    let u = usage.get(path)
    if (!u) { u = { path, count: 0, css: 0, components: 0, references: 0, usedBy: [] }; usage.set(path, u) }
    return u
  }
  for (const e of union) ensure(e.path)

  for (const [v, n] of scan.varCounts) {
    const path = cssVarToPath(v, union)
    if (path && usage.has(path)) ensure(path).css += n
  }
  for (const c of components) {
    for (const t of c.tokens) {
      const path = componentTokenToPath(t.token, t.kind)
      if (!usage.has(path)) continue
      const u = ensure(path)
      if (!u.usedBy.includes(c.id)) { u.usedBy.push(c.id); u.components += 1 }
    }
  }
  // Reverse references: a token aliased by another is in use. Count distinct referrers across themes.
  const referrers = new Map<string, Set<string>>()
  for (const idx of indexes.values()) for (const e of idx) for (const r of e.referencedBy) {
    const set = referrers.get(e.path) ?? new Set<string>()
    set.add(r)
    referrers.set(e.path, set)
  }
  for (const [path, set] of referrers) if (usage.has(path)) ensure(path).references = set.size
  for (const u of usage.values()) u.count = u.css + u.components + u.references
  return usage
}

/** Build one token index per theme */
export function buildIndexes(ds: DesignSystem): Map<string, TokenEntry[]> {
  const out = new Map<string, TokenEntry[]>()
  for (const t of ds.themes as Theme[]) out.set(t.id, buildTokenIndex(ds, t))
  return out
}

/** Does the stylesheet reference any variable of this typography style (`--ds-text-<id>-*`)? */
export function styleUsedInCss(styleId: string, scan: CssScan): boolean {
  for (const v of scan.varCounts.keys()) if (v.startsWith(`--ds-text-${styleId}-`)) return true
  return false
}
