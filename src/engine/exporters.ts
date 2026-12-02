import { SHADE_KEYS, type DesignSystem, type Theme } from '../types/designSystem'
import { cssVariables, resolveTokenValue, toVarName } from './resolve'
import { SEMANTIC_TOKEN_DEFS } from './themes'

const header = (ds: DesignSystem, comment: (s: string) => string) =>
  comment(`${ds.name} · design tokens v${ds.version} · generated ${new Date(ds.updatedAt).toISOString().slice(0, 10)}`)

/* ---------------------------------------------------------------- CSS */

export function exportCss(ds: DesignSystem): string {
  const light = ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]
  const others = ds.themes.filter((t) => t.id !== light.id)
  const lines: string[] = [header(ds, (s) => `/* ${s} */`), '']

  const vars = cssVariables(ds, light, '--')
  lines.push(':root {')
  let group = ''
  for (const [k, v] of Object.entries(vars)) {
    const g = k.split('-')[2] ?? ''
    if (g !== group) { if (group) lines.push(''); group = g }
    lines.push(`  ${k}: ${v};`)
  }
  lines.push('}')

  for (const theme of others) {
    lines.push('', `[data-theme="${theme.id}"] {`)
    for (const def of SEMANTIC_TOKEN_DEFS) {
      const raw = theme.semantic[def.name]
      if (raw !== undefined) lines.push(`  --color-${toVarName(def.name)}: ${resolveTokenValue(raw, ds.colors)};`)
    }
    for (const [name, raw] of Object.entries(theme.semantic)) {
      if (!SEMANTIC_TOKEN_DEFS.some((d) => d.name === name)) lines.push(`  --color-${toVarName(name)}: ${resolveTokenValue(raw, ds.colors)};`)
    }
    lines.push('}')
  }

  lines.push('', '/* Typography utility classes */')
  for (const s of ds.typography.styles) {
    lines.push(
      `.text-${s.id} {`,
      `  font-family: var(--font-${s.font});`,
      `  font-size: var(--text-${s.id}-size);`,
      `  font-weight: var(--text-${s.id}-weight);`,
      `  line-height: var(--text-${s.id}-line-height);`,
      `  letter-spacing: var(--text-${s.id}-letter-spacing);`,
      ...(s.textTransform === 'uppercase' ? ['  text-transform: uppercase;'] : []),
      '}',
    )
  }
  return lines.join('\n') + '\n'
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
  }
}

export const exportJson = (ds: DesignSystem) => JSON.stringify(tokensJson(ds), null, 2) + '\n'

/* ---------------------------------------------------------------- Tailwind */

export function exportTailwind(ds: DesignSystem): string {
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

/* ---------------------------------------------------------------- Markdown */

export function exportMarkdown(ds: DesignSystem): string {
  const lines: string[] = [`# ${ds.name} design system`, '', ds.description, '', `_Version ${ds.version} · updated ${new Date(ds.updatedAt).toLocaleDateString()}_`, '']
  for (const g of ds.guidelines) lines.push(`## ${g.title}`, '', g.content.replace(/^## /gm, '### '), '')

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
  return lines.join('\n') + '\n'
}

export interface ExportArtifact {
  id: 'css' | 'json' | 'tailwind' | 'markdown'
  label: string
  filename: string
  mime: string
  language: string
  build: (ds: DesignSystem) => string
}

export const EXPORTS: ExportArtifact[] = [
  { id: 'css', label: 'CSS variables', filename: 'tokens.css', mime: 'text/css', language: 'css', build: exportCss },
  { id: 'json', label: 'Design tokens (JSON)', filename: 'tokens.json', mime: 'application/json', language: 'json', build: exportJson },
  { id: 'tailwind', label: 'Tailwind config', filename: 'tailwind.config.js', mime: 'text/javascript', language: 'javascript', build: exportTailwind },
  { id: 'markdown', label: 'Documentation (Markdown)', filename: 'DESIGN-SYSTEM.md', mime: 'text/markdown', language: 'markdown', build: exportMarkdown },
]

export const slugFilename = (ds: DesignSystem, filename: string) =>
  `${ds.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design-system'}-${filename}`
