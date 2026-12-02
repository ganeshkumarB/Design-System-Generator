/**
 * Entry point for token exports in the Figma workflow: dispatches on format,
 * provides sensible default options and a grouped preview for the UI.
 */
import type { DesignSystem } from '../../types/designSystem'
import { appTokensJson, exportCss } from '../../engine/exporters'
import { TOKEN_CATEGORIES, buildTokenIndex, type TokenCategory } from '../../engine/tokenModel'
import type { ExportResult, FigmaExportOptions, TokenFormat } from '../types/figma.types'
import { exportTokensStudio } from './tokensStudioExporter'
import { baseThemeOf, exportW3c } from './w3cTokenExporter'

export const FORMAT_INFO: Record<TokenFormat, { name: string; description: string; extension: string; limitations: string[] }> = {
  w3c: {
    name: 'W3C Design Tokens',
    description: 'Standard nested JSON with $value/$type. Read by the Figma plugin in this repo, Style Dictionary and most token tools.',
    extension: '.json',
    limitations: ['No modes: each theme is a separate group.', 'Shadows and composite typography are not Figma variable types.'],
  },
  'tokens-studio': {
    name: 'Tokens Studio',
    description: 'Sets, themes and aliases for the Tokens Studio Figma plugin.',
    extension: '.json',
    limitations: ['Aliases are `{group.name}` without a set prefix.', 'Z-index has no Tokens Studio type.'],
  },
  json: {
    name: 'App JSON (flat)',
    description: 'This app’s own flat token list with resolved values per theme, tiers and references.',
    extension: '.json',
    limitations: ['Not read by Figma or Tokens Studio; use it for backups and scripts.'],
  },
  css: {
    name: 'CSS variables',
    description: 'Production stylesheet with :root primitives and [data-theme] overrides.',
    extension: '.css',
    limitations: ['Not importable into Figma.'],
  },
}

/** Every category, every theme, no renames, themes config on */
export function defaultExportOptions(ds: DesignSystem): FigmaExportOptions {
  return { format: 'w3c', categories: [...TOKEN_CATEGORIES], themeIds: ds.themes.map((t) => t.id), groupNames: {}, includeThemesConfig: true }
}

/** Export in the requested format; `json` and `css` filter the app's existing exporters by category and theme */
export function exportTokens(ds: DesignSystem, opts: FigmaExportOptions): ExportResult {
  switch (opts.format) {
    case 'w3c': return exportW3c(ds, opts)
    case 'tokens-studio': return exportTokensStudio(ds, opts)
    case 'css': {
      const content = exportCss(ds, { categories: opts.categories })
      const count = buildTokenIndex(ds, baseThemeOf(ds)).filter((e) => opts.categories.includes(e.category)).length
      return { format: 'css', filename: 'tokens.css', mime: 'text/css', content, tokenCount: count, limitations: [...FORMAT_INFO.css.limitations, 'Theme filter does not apply: every theme is written as a [data-theme] block.'] }
    }
    case 'json': {
      const base = baseThemeOf(ds)
      const keep = new Set([base.id, ...opts.themeIds])
      const json = appTokensJson(ds) as { themes: Array<{ id: string }>; tokens: Array<{ category: TokenCategory; resolved: unknown }> }
      json.themes = json.themes.filter((t) => keep.has(t.id))
      json.tokens = json.tokens.filter((t) => opts.categories.includes(t.category)).map((t) => (t.resolved && typeof t.resolved === 'object' ? { ...t, resolved: Object.fromEntries(Object.entries(t.resolved as Record<string, unknown>).filter(([id]) => keep.has(id))) } : t))
      return { format: 'json', filename: 'tokens.app.json', mime: 'application/json', content: JSON.stringify(json, null, 2) + '\n', tokenCount: json.tokens.length, limitations: [...FORMAT_INFO.json.limitations] }
    }
  }
}

/** Grouped summary of what the export will contain: top-level group, token count and a few sample paths */
export function previewTree(ds: DesignSystem, opts: FigmaExportOptions): { group: string; count: number; sample: string[] }[] {
  const base = baseThemeOf(ds)
  const index = buildTokenIndex(ds, base).filter((e) => opts.categories.includes(e.category))
  const groups = new Map<string, string[]>()
  for (const e of index) {
    const head = e.tier === 'semantic' ? 'theme' : e.path.split('.')[0]
    const name = opts.groupNames[head] || head
    const list = groups.get(name) ?? []
    list.push(e.path)
    groups.set(name, list)
  }
  const themeCount = ds.themes.filter((t) => t.id === base.id || opts.themeIds.includes(t.id)).length
  return [...groups.entries()].map(([group, paths]) => ({ group, count: group === (opts.groupNames.theme || 'theme') ? paths.length * themeCount : paths.length, sample: paths.slice(0, 3) }))
}
