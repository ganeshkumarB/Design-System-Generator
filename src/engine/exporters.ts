import previewCss from '../styles/preview.css?raw'
import { applyKeyCase, camelPath, exportConfig, jsonIndent } from './exportConfig'

export { jsonIndent }
import { SHADE_KEYS, type DesignSystem, type Theme } from '../types/designSystem'
import { flattenTokens, getTheme, resolveTokenValue } from './resolve'
import { SEMANTIC_TOKEN_DEFS } from './themes'
import { TOKEN_CATEGORIES, buildTokenIndex, type TokenCategory, type TokenEntry } from './tokenModel'
import { COMPONENT_SOURCE_FILES } from './componentSource'
import { mobileSize } from './typeScale'
import { effectiveGuidelines } from './guidelines'

const header = (ds: DesignSystem, comment: (s: string) => string) =>
  comment(`${ds.name} · design tokens v${ds.version} · generated ${new Date(ds.updatedAt).toISOString().slice(0, 10)}`)

/* ---------------------------------------------------------------- CSS */

export interface CssExportOptions {
  /** Restrict to these categories; everything when omitted */
  categories?: TokenCategory[]
  /** Append `.text-*` utility classes for the type scale (Typography must be included) */
  utilities?: boolean
}

const baseThemeOf = (ds: DesignSystem) => ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]

function cssBlock(selector: string, lines: string[]): string[] {
  return lines.length ? [`${selector} {`, ...lines, '}'] : []
}

/**
 * Production CSS: primitives, component aliases and the base theme's semantic
 * colours on `:root`, every other theme as a `[data-theme]` override. Grouped by
 * category with a comment per group so the file reads like documentation.
 */
export function exportCss(ds: DesignSystem, opts: CssExportOptions = {}): string {
  const cats = opts.categories ?? [...TOKEN_CATEGORIES]
  const cfg = exportConfig()
  const utilities = opts.utilities ?? cfg.utilities
  const base = baseThemeOf(ds)
  const index = buildTokenIndex(ds, base).filter((e) => cats.includes(e.category))
  const lines: string[] = [header(ds, (s) => `/* ${s} */`), `/* Themes: ${ds.themes.map((t) => `${t.name} (${t.id === base.id ? ':root' : `[data-theme="${t.id}"]`})`).join(', ')} */`, '']

  const root: string[] = []
  for (const cat of TOKEN_CATEGORIES) {
    const inCat = index.filter((e) => e.category === cat)
    if (!inCat.length) continue
    const groups = new Map<string, TokenEntry[]>()
    for (const e of inCat) { const key = e.tier === 'semantic' ? `${cat} · semantic (${base.name})` : e.tier === 'component' ? `${cat} · ${e.group}` : e.tier === 'custom' ? `Custom · ${e.group}` : `${cat} · ${e.group}`; (groups.get(key) ?? groups.set(key, []).get(key)!).push(e) }
    for (const [label, entries] of groups) {
      root.push(`  /* ${label} */`)
      for (const e of entries) root.push(`  ${e.cssVar}: ${e.resolved};`)
      root.push('')
    }
  }
  if (root[root.length - 1] === '') root.pop()
  lines.push(...cssBlock(':root', root))

  if (cats.includes('Colors')) {
    for (const theme of ds.themes) {
      if (theme.id === base.id) continue
      const themed = buildTokenIndex(ds, theme).filter((e) => e.themeDependent && cats.includes(e.category))
      lines.push('', `/* ${theme.name} theme (${theme.mode}) */`)
      lines.push(...cssBlock(`[data-theme="${theme.id}"]`, themed.map((e) => `  ${e.cssVar}: ${e.resolved};`)))
    }
  }

  // Headings step down a tighter ratio on small screens when the system sets one
  if (cats.includes('Typography')) {
    const mobile = ds.typography.styles.flatMap((st) => {
      const px = mobileSize(ds.typography, st)
      const v = index.find((e) => e.path === `text.${st.id}.size`)?.cssVar
      return px && v ? [`    ${v}: ${px}px;`] : []
    })
    if (mobile.length) lines.push('', `/* Small screens: headings on a ${ds.typography.mobileRatio} ratio */`, '@media (max-width: 640px) {', '  :root {', ...mobile, '  }', '}')
  }

  if (utilities && cats.includes('Typography')) {
    lines.push('', '/* Typography utility classes */')
    for (const st of ds.typography.styles) {
      lines.push(
        `.${cfg.utilityPrefix}text-${st.id} {`,
        `  font-family: var(--font-${st.font});`,
        `  font-size: var(--text-${st.id}-size);`,
        `  font-weight: var(--text-${st.id}-weight);`,
        `  line-height: var(--text-${st.id}-line-height);`,
        `  letter-spacing: var(--text-${st.id}-letter-spacing);`,
        ...(st.textTransform === 'uppercase' ? ['  text-transform: uppercase;'] : []),
        ...(st.features?.includes('tnum') ? ['  font-variant-numeric: tabular-nums;'] : []),
        '}',
      )
    }
  }
  return lines.join('\n') + '\n'
}

/** Component stylesheet: the same rules the studio renders with, on the exported variable names */
export function exportComponentCss(ds: DesignSystem): string {
  const body = previewCss
    .replace(/--ds-/g, '--')
    .replace(/\.ds-preview/g, '.ds-root')
    .replace(/\[data-ds-theme=/g, '[data-theme=')
  return `${header(ds, (s) => `/* ${s} */`)}
/* Wrap your app in <div class="ds-root" data-theme="light|dark"> and load the tokens CSS first. */

${body}`
}

/** Checks that count as structural validity for a CSS variables file */
export function validateCss(css: string): { valid: boolean; problems: string[] } {
  const problems: string[] = []
  const opens = (css.match(/\{/g) ?? []).length, closes = (css.match(/\}/g) ?? []).length
  if (opens !== closes) problems.push(`Unbalanced braces: ${opens} “{” vs ${closes} “}”`)
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of stripped.matchAll(/^\s*(--[a-zA-Z0-9_*-]+)\s*:\s*([^;\n{}]*)$/gm)) problems.push(`Missing semicolon after ${m[1]}`)
  for (const m of stripped.matchAll(/(--[a-zA-Z0-9_*-]+)\s*:\s*[^;{}\n]*\}/g)) problems.push(`Missing semicolon after ${m[1]}`)
  // `--color-*: initial` is Tailwind v4 namespace syntax, so `*` is allowed in names
  for (const m of stripped.matchAll(/^\s*(--[^:\s]*[^a-zA-Z0-9_*\-:][^:\s]*)\s*:/gm)) problems.push(`Invalid custom property name ${m[1]}`)
  for (const m of stripped.matchAll(/^\s*--[a-zA-Z0-9_-]+\s*:\s*;/gm)) problems.push(`Empty value: ${m[0].trim()}`)
  return { valid: problems.length === 0, problems }
}

/* ---------------------------------------------------------------- JSON (W3C Design Tokens format) */

type TokenNode = { $type?: string; $value: unknown; $description?: string }
type TokenTree = { [key: string]: TokenNode | TokenTree }

export function tokensJson(ds: DesignSystem): Record<string, unknown> {
  const color: TokenTree = {}
  for (const f of ds.colors) {
    const node: TokenTree = {}
    for (const k of SHADE_KEYS) node[k] = { $type: 'color', $value: f.scale[k] }
    color[f.id] = node
  }
  const themeNode = (theme: Theme): TokenTree => {
    const out: TokenTree = {}
    for (const [name, raw] of Object.entries(theme.semantic)) {
      const [group, role] = name.split('.')
      const g = (out[group] ??= {}) as TokenTree
      const isRef = /^[a-z0-9-]+\.\d+$/.test(raw)
      g[role] = {
        $type: 'color',
        $value: isRef ? `{color.${raw}}` : raw,
        ...(isRef ? { $extensions: { 'com.dsg.resolved': resolveTokenValue(raw, ds.colors) } } : {}),
        $description: SEMANTIC_TOKEN_DEFS.find((d) => d.name === name)?.description,
      } as TokenNode
    }
    return out
  }
  const typography: TokenTree = {
    fontFamily: {
      heading: { $type: 'fontFamily', $value: ds.typography.heading.stack },
      body: { $type: 'fontFamily', $value: ds.typography.body.stack },
      mono: { $type: 'fontFamily', $value: ds.typography.mono.stack },
    },
    scale: { base: { $type: 'dimension', $value: `${ds.typography.baseSize}px` }, ratio: { $type: 'number', $value: ds.typography.scaleRatio } },
  }
  for (const s of ds.typography.styles) {
    typography[s.id] = {
      $type: 'typography',
      $value: {
        fontFamily: `{typography.fontFamily.${s.font}}`,
        fontSize: `${s.fontSize}px`,
        fontWeight: s.fontWeight,
        lineHeight: s.lineHeight,
        letterSpacing: `${s.letterSpacing}em`,
      },
    }
  }
  const spacing: TokenTree = {}
  for (const s of ds.spacing) spacing[s.name] = { $type: 'dimension', $value: `${s.value}px` }
  const radius: TokenTree = {}
  for (const r of ds.radius) radius[r.id] = { $type: 'dimension', $value: `${r.value}px` }
  const shadow: TokenTree = {}
  for (const s of ds.shadows) shadow[s.id] = { $type: 'shadow', $value: s.value }
  const layout: TokenTree = {
    grid: {
      columns: { $type: 'number', $value: ds.layout.gridColumns },
      gutter: { $type: 'dimension', $value: `${ds.layout.gutter}px` },
      margin: { $type: 'dimension', $value: `${ds.layout.margin}px` },
    },
    container: Object.fromEntries(ds.layout.containers.map((c) => [c.name, { $type: 'dimension', $value: `${c.value}px` }])),
    breakpoint: Object.fromEntries(ds.layout.breakpoints.map((b) => [b.name, { $type: 'dimension', $value: `${b.value}px` }])),
  }
  // Component tokens, resolved for the default theme. Many point at tokens this tree does not
  // hold (sizing, semantic roles), so the source token is kept as a plain path in $extensions
  // rather than as a W3C alias that would not resolve
  const component: TokenTree = {}
  const names = new Set(ds.componentTokens.map((t) => t.name))
  for (const t of flattenTokens(ds, getTheme(ds))) {
    if (!names.has(t.path)) continue
    const parts = t.path.replace(/^component\./, '').split('.')
    let node = component
    for (const p of parts.slice(0, -1)) node = (node[p] ??= {}) as TokenTree
    const alias = /^\{.+\}$/.test(t.value) ? t.value.slice(1, -1) : undefined
    node[parts[parts.length - 1]] = {
      ...(t.type === 'color' || t.type === 'shadow' || (t.type === 'dimension' && /^-?\d*\.?\d+(px|rem|em)$/.test(t.resolved)) ? { $type: t.type } : {}),
      $value: t.resolved,
      ...(alias ? { $extensions: { 'com.dsg.token': alias } } : {}),
      $description: ds.componentTokens.find((c) => c.name === t.path)?.description,
    } as TokenNode
  }
  return {
    $schema: 'https://design-tokens.github.io/community-group/format/',
    $name: ds.name,
    $version: ds.version,
    $description: ds.description,
    $generated: ds.updatedAt,
    color,
    theme: Object.fromEntries(ds.themes.map((t) => [t.id, themeNode(t)])),
    typography,
    spacing,
    radius,
    shadow,
    layout,
    ...(Object.keys(component).length ? { component } : {}),
  }
}

/** The W3C tree with the naming convention from the export settings applied */
export const tokensJsonCased = (ds: DesignSystem) => applyKeyCase(tokensJson(ds))

export const exportJson = (ds: DesignSystem) => JSON.stringify(tokensJsonCased(ds), null, jsonIndent()) + '\n'

/** Readable application format: one flat record per token with its relationships and per-theme values */
export function appTokensJson(ds: DesignSystem): Record<string, unknown> {
  const base = baseThemeOf(ds)
  const perTheme = new Map(ds.themes.map((t) => [t.id, buildTokenIndex(ds, t)]))
  const baseIndex = perTheme.get(base.id)!
  return {
    $format: 'dsg-tokens',
    $formatVersion: 1,
    name: ds.name,
    version: ds.version,
    description: ds.description,
    generated: ds.updatedAt,
    themes: ds.themes.map((t) => ({ id: t.id, name: t.name, mode: t.mode, default: t.id === base.id })),
    tokens: baseIndex.map((e) => ({
      name: e.path,
      cssVariable: e.cssVar,
      value: e.value,
      resolved: e.themeDependent ? Object.fromEntries(ds.themes.map((t) => [t.id, perTheme.get(t.id)!.find((x) => x.path === e.path)?.resolved ?? null])) : e.resolved,
      type: e.type,
      tier: e.tier,
      category: e.category,
      group: e.group,
      description: e.description ?? '',
      references: e.references,
      referencedBy: e.referencedBy,
    })),
  }
}

/** The app format is a flat list, so the naming convention applies to token names and their relationships */
export function appJsonCased(ds: DesignSystem): Record<string, unknown> {
  const json = appTokensJson(ds)
  if (exportConfig().jsonKeyCase === 'kebab') return json
  const tokens = (json.tokens as Array<Record<string, unknown>>).map((t) => ({ ...t, name: camelPath(t.name as string), value: applyKeyCase(t.value), references: (t.references as string[]).map(camelPath), referencedBy: (t.referencedBy as string[]).map(camelPath) }))
  return { ...json, tokens }
}

export const exportAppJson = (ds: DesignSystem) => JSON.stringify(appJsonCased(ds), null, jsonIndent()) + '\n'

export interface JsonValidation { valid: boolean; problems: string[]; tokenCount: number }

/** Parse check plus W3C structure rules: every `$value` node carries or inherits a `$type` and no empty groups */
export function validateTokensJson(text: string): JsonValidation {
  const problems: string[] = []
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch (e) { return { valid: false, problems: [`Not valid JSON: ${(e as Error).message}`], tokenCount: 0 } }
  let count = 0
  const walk = (node: unknown, path: string, inheritedType?: string) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return
    const obj = node as Record<string, unknown>
    if ('$value' in obj) {
      count++
      const type = (obj.$type as string | undefined) ?? inheritedType
      if (!type) problems.push(`${path}: $value without a $type`)
      if (obj.$value === '' || obj.$value === null || obj.$value === undefined) problems.push(`${path}: empty $value`)
      if (typeof obj.$value === 'string' && /^\{.*\}$/.test(obj.$value) && !/^\{[a-z0-9.-]+\}$/i.test(obj.$value)) problems.push(`${path}: malformed alias ${obj.$value}`)
      return
    }
    const children = Object.keys(obj).filter((k) => !k.startsWith('$'))
    if (path && children.length === 0) problems.push(`${path}: empty group`)
    for (const k of children) walk(obj[k], path ? `${path}.${k}` : k, (obj.$type as string | undefined) ?? inheritedType)
  }
  if (parsed && typeof parsed === 'object' && '$format' in (parsed as Record<string, unknown>)) {
    const tokens = (parsed as { tokens?: unknown[] }).tokens
    if (!Array.isArray(tokens)) problems.push('tokens must be an array')
    else {
      count = tokens.length
      tokens.forEach((t, i) => { const r = t as Record<string, unknown>; for (const k of ['name', 'value', 'type', 'category']) if (!(k in r)) problems.push(`tokens[${i}] is missing ${k}`) })
    }
  } else walk(parsed, '')
  return { valid: problems.length === 0, problems, tokenCount: count }
}

/* ---------------------------------------------------------------- Tailwind */

export function exportTailwindV3(ds: DesignSystem): string {
  const colors: string[] = []
  for (const f of ds.colors) {
    colors.push(`      '${f.id}': {`)
    for (const k of SHADE_KEYS) colors.push(`        ${k}: 'var(--color-${f.id}-${k})',`)
    colors.push('      },')
  }
  const light = ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]
  const semantic: Record<string, string[]> = {}
  for (const name of Object.keys(light.semantic)) {
    const [group, role] = name.split('.')
    ;(semantic[group] ??= []).push(`        '${role}': 'var(--color-${group}-${role})',`)
  }
  for (const [group, rows] of Object.entries(semantic)) colors.push(`      '${group}': {`, ...rows, '      },')

  const fontSize = ds.typography.styles
    .map((s) => `      '${s.id}': ['${s.fontSize}px', { lineHeight: '${s.lineHeight}', letterSpacing: '${s.letterSpacing}em', fontWeight: '${s.fontWeight}' }],`)
    .join('\n')
  const spacing = ds.spacing.map((s) => `      '${s.name}': '${s.value}px',`).join('\n')
  const radius = ds.radius.map((r) => `      '${r.id === 'none' ? 'none' : r.id}': '${r.value === 9999 ? '9999px' : `${r.value}px`}',`).join('\n')
  const shadows = ds.shadows.map((s) => `      '${s.id}': 'var(--shadow-${s.id})',`).join('\n')
  const screens = ds.layout.breakpoints.map((b) => `      '${b.name}': '${b.value}px',`).join('\n')
  const containers = ds.layout.containers.map((c) => `        '${c.name}': '${c.value}px',`).join('\n')

  return `${header(ds, (s) => `// ${s}`)}
// Tailwind v3 configuration (legacy). For Tailwind v4 use the @theme stylesheet export instead.
// Pair with the exported CSS variables file (tokens.css) so themes switch via [data-theme].
/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    screens: {
${screens}
    },
    extend: {
      colors: {
${colors.join('\n')}
      },
      fontFamily: {
        heading: ['${ds.typography.heading.family}', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        body: ['${ds.typography.body.family}', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['${ds.typography.mono.family}', 'ui-monospace', 'monospace'],
      },
      fontSize: {
${fontSize}
      },
      spacing: {
${spacing}
      },
      borderRadius: {
${radius}
      },
      boxShadow: {
${shadows}
      },
      maxWidth: {
${containers}
      },
    },
  },
}
`
}


/**
 * Tailwind v4 theme stylesheet. Utilities read the exported CSS variables through
 * `@theme inline reference`, so `bg-primary-600` and `text-text-primary` follow
 * `[data-theme]` at runtime. Breakpoints and containers are literal because media
 * queries cannot read custom properties.
 */
export function exportTailwindV4(ds: DesignSystem): string {
  const base = baseThemeOf(ds)
  const index = buildTokenIndex(ds, base)
  const by = (cat: TokenCategory, tier?: string) => index.filter((e) => e.category === cat && (!tier || e.tier === tier))
  const lines: string[] = [header(ds, (s) => `/* ${s} */`), `/* Tailwind CSS v4. Import this after the tokens stylesheet so the variables exist. */`, '@import "tailwindcss";', `@import "./${slugFilename(ds, 'tokens.css')}";`, '']
  lines.push('/* Static values: media queries cannot read custom properties */', '@theme {')
  for (const b of ds.layout.breakpoints) lines.push(`  --breakpoint-${b.name}: ${b.value}px;`)
  for (const c of ds.layout.containers) lines.push(`  --container-${c.name}: ${c.value}px;`)
  lines.push('}', '')
  lines.push('/* Utilities read the design-token variables, so themes switch via [data-theme] */', '@theme inline reference {')
  lines.push('  /* Replace the default palette with the system palette */', '  --color-*: initial;')
  for (const e of by('Colors')) lines.push(`  ${e.cssVar}: var(${e.cssVar});`)
  lines.push('', '  /* Fonts */')
  for (const slot of ['heading', 'body', 'mono'] as const) lines.push(`  --font-${slot}: var(--font-${slot});`)
  lines.push('', '  /* Type scale: text-h1, text-body … carry size, line-height, weight and tracking */')
  for (const st of ds.typography.styles) {
    lines.push(`  --text-${st.id}: var(--text-${st.id}-size);`, `  --text-${st.id}--line-height: var(--text-${st.id}-line-height);`, `  --text-${st.id}--font-weight: var(--text-${st.id}-weight);`, `  --text-${st.id}--letter-spacing: var(--text-${st.id}-letter-spacing);`)
  }
  lines.push('', '  /* Spacing (p-4, gap-6 …) */')
  for (const e of by('Spacing')) lines.push(`  ${e.cssVar}: var(${e.cssVar});`)
  lines.push('', '  /* Radius (rounded-md …) */')
  for (const e of by('Radius')) lines.push(`  ${e.cssVar}: var(${e.cssVar});`)
  lines.push('', '  /* Shadows (shadow-md …) */')
  for (const e of by('Shadows')) lines.push(`  ${e.cssVar}: var(${e.cssVar});`)
  lines.push('}', '')
  lines.push('/* Dark theme utilities: dark:bg-… */', `@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));`)
  return lines.join('\n') + '\n'
}

/* ---------------------------------------------------------------- Markdown */

export function exportMarkdown(ds: DesignSystem): string {
  const lines: string[] = [`# ${ds.name} design system`, '', ds.description, '', `_Version ${ds.version} · updated ${new Date(ds.updatedAt).toLocaleDateString()}_`, '']
  for (const g of effectiveGuidelines(ds)) lines.push(`## ${g.title}`, '', g.content.replace(/^## /gm, '### '), '')

  lines.push('## Token reference', '', '### Colour families', '')
  lines.push(`| Family | ${SHADE_KEYS.join(' | ')} |`, `|---|${SHADE_KEYS.map(() => '---').join('|')}|`)
  for (const f of ds.colors) lines.push(`| ${f.name} | ${SHADE_KEYS.map((k) => `\`${f.scale[k]}\``).join(' | ')} |`)

  for (const theme of ds.themes) {
    lines.push('', `### Semantic tokens · ${theme.name}`, '', '| Token | Value | Resolved | Use |', '|---|---|---|---|')
    for (const [name, raw] of Object.entries(theme.semantic)) {
      lines.push(`| \`${name}\` | \`${raw}\` | \`${resolveTokenValue(raw, ds.colors)}\` | ${SEMANTIC_TOKEN_DEFS.find((d) => d.name === name)?.description ?? ''} |`)
    }
  }
  lines.push('', '### Spacing', '', '| Token | Value |', '|---|---|', ...ds.spacing.map((s) => `| \`spacing-${s.name}\` | ${s.value}px |`))
  lines.push('', '### Radius', '', '| Token | Value |', '|---|---|', ...ds.radius.map((r) => `| \`radius-${r.id}\` | ${r.value === 9999 ? '9999px (pill)' : `${r.value}px`} |`))
  lines.push('', '### Elevation', '', '| Token | Value |', '|---|---|', ...ds.shadows.map((s) => `| \`shadow-${s.id}\` | \`${s.value}\` |`))
  lines.push('', '### Sizing', '', '| Token | Value |', '|---|---|', ...ds.sizing.map((s) => `| \`sizing-${s.id}\` | ${s.value}px |`))
  lines.push('', '### Component tokens', '', '| Token | Alias | Use |', '|---|---|---|', ...ds.componentTokens.map((c) => `| \`${c.name}\` | \`${c.value}\` | ${c.description} |`))
  if (ds.customTokens.length) lines.push('', '### Custom tokens', '', '| Token | Value | Type | Description |', '|---|---|---|---|', ...ds.customTokens.map((c) => `| \`${c.name}\` | \`${c.value}\` | ${c.type} | ${c.description ?? ''} |`))
  return lines.join('\n') + '\n'
}

export interface ExportArtifact {
  id: 'css' | 'components-css' | 'json' | 'json-app' | 'tailwind' | 'tailwind-v3' | 'markdown'
  label: string
  filename: string
  mime: string
  language: string
  /** Included in "Download all" */
  bundle: boolean
  build: (ds: DesignSystem) => string
}

export const EXPORTS: ExportArtifact[] = [
  { id: 'css', label: 'CSS variables', filename: 'tokens.css', mime: 'text/css', language: 'css', bundle: true, build: (ds) => exportCss(ds) },
  { id: 'components-css', label: 'Component stylesheet', filename: 'components.css', mime: 'text/css', language: 'css', bundle: true, build: exportComponentCss },
  { id: 'json', label: 'Design tokens (W3C JSON)', filename: 'tokens.json', mime: 'application/json', language: 'json', bundle: true, build: exportJson },
  { id: 'json-app', label: 'Design tokens (app JSON)', filename: 'tokens.app.json', mime: 'application/json', language: 'json', bundle: false, build: exportAppJson },
  { id: 'tailwind', label: 'Tailwind v4 theme', filename: 'tailwind.css', mime: 'text/css', language: 'css', bundle: true, build: exportTailwindV4 },
  { id: 'tailwind-v3', label: 'Tailwind v3 config (legacy)', filename: 'tailwind.config.js', mime: 'text/javascript', language: 'javascript', bundle: false, build: exportTailwindV3 },
  { id: 'markdown', label: 'Documentation (Markdown)', filename: 'DESIGN-SYSTEM.md', mime: 'text/markdown', language: 'markdown', bundle: true, build: exportMarkdown },
]

export const BUNDLE = EXPORTS.filter((a) => a.bundle)
export const artifact = (id: ExportArtifact['id']) => EXPORTS.find((a) => a.id === id)!

/** React component sources as downloadable files */
export { COMPONENT_SOURCE_FILES }

export const slugFilename = (ds: DesignSystem, filename: string) =>
  !exportConfig().filePrefix ? filename : `${ds.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design-system'}-${filename}`
