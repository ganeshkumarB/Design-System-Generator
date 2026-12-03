/**
 * Export packages: one component with everything it needs, or the whole system (components,
 * tokens in every format, theme helper, docs, package metadata). Each package is validated
 * before it is offered for download; packaging never writes anywhere except the downloaded ZIP.
 */
import type { DesignSystem } from '../types/designSystem'
import type { ComponentDefinition } from '../component-generator/types/component.types'
import { validateComponent } from '../component-generator/engine'
import { exportCss, exportJson, exportMarkdown, exportTailwindV4 } from '../engine/exporters'
import { slugify } from '../utils/id'
import { cssVarsDefined } from './css'
import { generateComponent, type ComponentOutput, type GenerateOptions } from './generate'
import { stripTypes } from './strip'
import { TAILWIND_STATES_CSS } from './tailwind'
import { exportLinkedCss, exportTokensTs } from './tokens'
import { DEPENDENCY_VERSIONS, TAILWIND_STATES_FILE, stylingNote, type StudioFile, type StudioIssue, type StudioSettings } from './types'
import { importedPackages, validateFiles } from './validate'

export interface ExportPackage {
  /** Folder name at the top of the ZIP */
  root: string
  files: StudioFile[]
  issues: StudioIssue[]
  outputs: ComponentOutput[]
}

export interface PackageOptions extends GenerateOptions {
  /** System package: leave out components these settings cannot express, with a warning each, instead of exporting them broken */
  skipUnsupported?: boolean
  /** Compiled Tailwind CSS for the static preview page; without it a Tailwind package has no preview.html */
  tailwindCss?: string
}

const A11Y_IDS = /^(a11y-|focus-|disabled-state-missing)/

/** Accessibility findings of the definition, in the studio's issue form */
export function definitionA11y(def: ComponentDefinition, ds: DesignSystem, library: Record<string, ComponentDefinition>): StudioIssue[] {
  return validateComponent(def, ds, library).issues.filter((i) => A11Y_IDS.test(i.id)).map((i) => ({ id: `a11y:${def.slug}:${i.id}`, severity: i.severity === 'error' ? 'error' : 'warning', check: 'accessibility' as const, message: `${def.name}: ${i.message}` }))
}

const prefixed = (dir: string, files: StudioFile[]) => files.map((f) => ({ ...f, path: `${dir}/${f.path}` }))
const tokenModule = (content: string, settings: StudioSettings) => (settings.language === 'ts' ? content : stripTypes(content))
const semver = (v: string) => (/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(v) ? v : '0.1.0')

function previewPage(title: string, sections: Array<{ name: string; html: string }>, styles: string[], inlineCss?: string): string {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${title.replace(/</g, '&lt;')}</title>`,
    ...styles.map((href) => `<link rel="stylesheet" href="${href}">`),
    '<style>body{margin:0;padding:32px;font-family:var(--font-body,system-ui);background:var(--color-background-canvas,#fff);color:var(--color-text-primary,#111)}section{margin:0 0 40px}h2{font:600 14px/1.4 system-ui;margin:0 0 12px;opacity:.7}</style>',
    ...(inlineCss ? ['<style>', inlineCss, '</style>'] : []),
    '</head>',
    '<body>',
    '<!-- Static preview: markup and styles only, no script. Switch theme with <html data-theme="dark">. -->',
    ...sections.flatMap((s) => [`<section aria-label="${s.name.replace(/"/g, '&quot;')}">`, `<h2>${s.name.replace(/</g, '&lt;')}</h2>`, s.html.trim(), '</section>']),
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

/** One component: source, styles, types, the tokens it uses (and their aliases), docs, preview */
export function buildComponentPackage(def: ComponentDefinition, ds: DesignSystem, library: Record<string, ComponentDefinition>, settings: StudioSettings, opts: PackageOptions = {}): ExportPackage {
  const out = generateComponent(def, ds, library, settings, opts)
  const root = def.slug
  const files: StudioFile[] = [
    ...prefixed('src', out.files.filter((f) => f.role !== 'docs' && f.role !== 'definition')),
    { path: 'README.md', language: 'markdown', role: 'docs', content: out.docs.replace('## Files\n', '## Files\n\nComponent files are in `src/`; the tokens it uses are in `tokens/`.\n') },
    { path: 'tokens/tokens.css', language: 'css', role: 'tokens', content: exportLinkedCss(ds, { only: out.tokens, title: `${def.name} · tokens it uses from ${ds.name} v${ds.version}` }) },
    { path: `definition/${def.slug}.json`, language: 'json', role: 'definition', content: out.files.find((f) => f.role === 'definition')!.content },
  ]
  if (settings.framework === 'react') files.push({ path: `tokens/tokens.${settings.language}`, language: settings.language, role: 'tokens', content: tokenModule(exportTokensTs(ds, { only: out.tokens }), settings) })
  const styleFile = out.files.find((f) => f.role === 'styles')
  if (settings.styling !== 'tailwind' || opts.tailwindCss) {
    files.push({ path: 'preview.html', language: 'html', role: 'docs', content: previewPage(`${def.name} preview`, [{ name: def.name, html: out.preview.html.replace(/^<!--.*-->\n/, '') }], ['tokens/tokens.css', ...(styleFile ? [`src/${styleFile.path}`] : [])], opts.tailwindCss) })
  }
  const declared = settings.framework === 'react' ? ['react', ...out.dependencies] : out.dependencies
  const issues = [
    ...out.blockers,
    ...validateFiles(files, { declaredDependencies: declared }),
    ...definitionA11y(def, ds, library),
  ]
  return { root, files: files.map((f) => ({ ...f, path: `${root}/${f.path}` })), issues: dedupe(issues), outputs: [out] }
}

function dedupe(issues: StudioIssue[]): StudioIssue[] {
  const seen = new Set<string>()
  return issues.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)))
}

function themeModule(ds: DesignSystem): string {
  const base = ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]
  return [
    `/** Themes of ${ds.name}. Their values live in tokens/tokens.css: ${base.name} on :root, the others on [data-theme]. */`,
    `export const themes = ${JSON.stringify(ds.themes.map((t) => ({ id: t.id, name: t.name, mode: t.mode })), null, 2)} as const`,
    '',
    'export type ThemeId = (typeof themes)[number][\'id\']',
    `export const defaultTheme: ThemeId = ${JSON.stringify(base.id)}`,
    '',
    '/** Apply a theme to an element, the document root by default */',
    'export function setTheme(id: ThemeId, root: HTMLElement = document.documentElement): void {',
    "  root.setAttribute('data-theme', id)",
    '}',
    '',
    '/** The theme an element shows */',
    'export function currentTheme(root: HTMLElement = document.documentElement): ThemeId {',
    "  const id = root.getAttribute('data-theme')",
    '  return (themes.find((t) => t.id === id)?.id ?? defaultTheme) as ThemeId',
    '}',
    '',
  ].join('\n')
}

/** The whole system: every saved component, tokens in every format, theme helper, docs and metadata */
export function buildSystemPackage(ds: DesignSystem, defs: ComponentDefinition[], library: Record<string, ComponentDefinition>, settings: StudioSettings, opts: PackageOptions = {}): ExportPackage {
  const root = slugify(ds.name) || 'design-system'
  const seenSlugs = new Set<string>()
  const duplicates: ComponentDefinition[] = []
  const sorted = [...defs].sort((a, b) => a.slug.localeCompare(b.slug)).filter((d) => (seenSlugs.has(d.slug) ? (duplicates.push(d), false) : (seenSlugs.add(d.slug), true)))
  const generated = sorted.map((d) => generateComponent(d, ds, library, settings, opts))
  const left = opts.skipUnsupported ? generated.filter((o) => !o.supported) : []
  const outputs = generated.filter((o) => !left.includes(o))
  const react = settings.framework === 'react'
  const ext = settings.language
  const files: StudioFile[] = []
  const add = (f: StudioFile) => files.push(f)

  add({ path: 'tokens/tokens.css', language: 'css', role: 'tokens', content: exportLinkedCss(ds) })
  add({ path: 'tokens/tokens.resolved.css', language: 'css', role: 'tokens', content: exportCss(ds) })
  add({ path: 'tokens/tokens.json', language: 'json', role: 'tokens', content: exportJson(ds) })
  add({ path: 'tokens/tailwind.css', language: 'css', role: 'tokens', content: exportTailwindV4(ds) })
  if (react) {
    add({ path: `tokens/tokens.${ext}`, language: ext, role: 'tokens', content: tokenModule(exportTokensTs(ds), settings) })
    add({ path: `theme/theme.${ext}`, language: ext, role: 'utility', content: tokenModule(themeModule(ds), settings) })
  }
  if (settings.styling === 'tailwind') add({ path: `src/${TAILWIND_STATES_FILE}`, language: 'css', role: 'utility', content: TAILWIND_STATES_CSS })
  if (react && ext === 'ts' && settings.styling === 'css-modules') add({ path: 'src/css-modules.d.ts', language: 'ts', role: 'types', content: "declare module '*.module.css' {\n  const classes: { readonly [name: string]: string }\n  export default classes\n}\n" })

  for (const out of outputs) {
    const dir = react ? `src/components/${out.pascal}` : `components/${out.def.slug}`
    for (const f of out.files) {
      if (f.role === 'utility') continue // shared cg-states.css above
      if (f.role === 'definition') add({ ...f, path: `definitions/${f.path}` })
      else add({ ...f, path: `${dir}/${f.path}` })
    }
  }
  if (react) {
    const lines = ['// Generated by Design System Generator: every component, the tokens and the theme helper.']
    for (const out of outputs) {
      const file = `./components/${out.pascal}/${out.entry.replace(/\.(tsx|jsx)$/, '')}`
      lines.push(`export { ${out.pascal} } from '${file}'`)
      if (ext === 'ts') lines.push(`export type { ${out.pascal}Props, ${out.pascal}Variant, ${out.pascal}Size, ${out.pascal}State } from '${file}'`)
    }
    lines.push(`export { tokens, vars, themes as themeValues, references } from '../tokens/tokens'`, `export { themes, defaultTheme, setTheme, currentTheme } from '../theme/theme'`, '')
    add({ path: `src/index.${ext}`, language: ext, role: 'source', content: lines.join('\n') })
    if (ext === 'js') {
      add({ path: 'src/index.d.ts', language: 'ts', role: 'types', content: [...outputs.map((o) => `export * from './components/${o.pascal}/${o.entry.replace(/\.jsx$/, '')}'`), ''].join('\n') })
    }
  }

  const sections = outputs.map((o) => ({ name: o.def.name, html: o.preview.html.replace(/^<!--.*-->\n/, '') }))
  const styleLinks = ['tokens/tokens.css', ...outputs.flatMap((o) => { const s = o.files.find((f) => f.role === 'styles'); return s ? [`${react ? `src/components/${o.pascal}` : `components/${o.def.slug}`}/${s.path}`] : [] })]
  if (outputs.length && (settings.styling !== 'tailwind' || opts.tailwindCss)) add({ path: 'preview.html', language: 'html', role: 'docs', content: previewPage(`${ds.name} components`, sections, styleLinks, opts.tailwindCss) })

  const imported = importedPackages(files)
  const deps: Record<string, string> = {}, peers: Record<string, string> = {}
  for (const p of imported) (p === 'react' ? peers : deps)[p] = DEPENDENCY_VERSIONS[p] ?? '*'
  if (react) { peers.react = DEPENDENCY_VERSIONS.react; peers['react-dom'] = DEPENDENCY_VERSIONS['react-dom'] }
  if (settings.styling === 'tailwind') peers.tailwindcss = DEPENDENCY_VERSIONS.tailwindcss
  const exportsMap: Record<string, string> = {
    './tokens.css': './tokens/tokens.css',
    './tokens.resolved.css': './tokens/tokens.resolved.css',
    './tokens.json': './tokens/tokens.json',
    './tailwind.css': './tokens/tailwind.css',
    ...(react ? { '.': `./src/index.${ext}`, './tokens': `./tokens/tokens.${ext}`, './theme': `./theme/theme.${ext}` } : {}),
    ...(settings.styling === 'tailwind' ? { [`./${TAILWIND_STATES_FILE}`]: `./src/${TAILWIND_STATES_FILE}` } : {}),
  }
  const pkg = {
    name: `${root}-design-system`,
    version: semver(ds.version),
    private: true,
    description: `${ds.name}: design tokens${outputs.length ? ' and components' : ''}, generated by Design System Generator (${stylingNote(settings)})`,
    type: 'module',
    sideEffects: ['*.css'],
    exports: exportsMap,
    ...(react && ext === 'js' ? { types: './src/index.d.ts' } : {}),
    files: ['src', 'tokens', 'theme', 'components', 'docs', 'definitions'].filter((d) => files.some((f) => f.path.startsWith(`${d}/`))),
    ...(Object.keys(deps).length ? { dependencies: deps } : {}),
    ...(Object.keys(peers).length ? { peerDependencies: peers } : {}),
  }
  add({ path: 'package.json', language: 'json', role: 'meta', content: JSON.stringify(pkg, null, 2) + '\n' })
  add({ path: 'docs/tokens.md', language: 'markdown', role: 'docs', content: exportMarkdown(ds) })
  add({ path: 'README.md', language: 'markdown', role: 'docs', content: systemReadme(ds, outputs, settings, files) })

  const issues: StudioIssue[] = [
    ...outputs.flatMap((o) => o.blockers.map((b) => ({ ...b, id: `${o.def.slug}:${b.id}`, message: `${o.def.name}: ${b.message}` }))),
    ...validateFiles(files, { declaredDependencies: [...Object.keys(deps), ...Object.keys(peers)], definedVars: cssVarsDefined(files[0].content) }),
    ...outputs.flatMap((o) => definitionA11y(o.def, ds, library)),
  ]
  for (const o of left) issues.push({ id: `left-out:${o.def.id}`, severity: 'warning', check: 'unsupported', message: `${o.def.name} is left out: ${o.blockers[0]?.message ?? 'not supported with these settings'}` })
  for (const d of duplicates) issues.push({ id: `duplicate:${d.id}`, severity: 'error', check: 'imports', message: `${d.name}: another component already uses the slug “${d.slug}”, so its files would overwrite; rename one and export again.` })
  if (!outputs.length) issues.push({ id: 'no-components', severity: 'warning', check: 'dependencies', message: 'No saved components: the package has tokens, theme and docs only.' })
  if (settings.styling === 'tailwind' && !opts.tailwindCss && outputs.length) issues.push({ id: 'tailwind-preview', severity: 'info', check: 'unsupported', message: 'preview.html is left out: the Tailwind build for it has not been compiled.' })
  return { root, files: files.map((f) => ({ ...f, path: `${root}/${f.path}` })), issues: dedupe(issues), outputs }
}

function systemReadme(ds: DesignSystem, outputs: ComponentOutput[], settings: StudioSettings, files: StudioFile[]): string {
  const react = settings.framework === 'react'
  const tree = [...new Set(files.map((f) => f.path.split('/').slice(0, f.path.includes('components/') ? 3 : 1).join('/')))].sort()
  return [
    `# ${ds.name}`, '',
    ds.description || '', '',
    `Version ${ds.version}. ${stylingNote(settings)}. Generated from templates by Design System Generator: the output is deterministic, so regenerating with the same system and settings gives the same files.`, '',
    '## Contents', '',
    '```', ...tree, '```', '',
    '## Tokens', '',
    '- `tokens/tokens.css`: CSS custom properties with aliases kept as `var()` links; base theme on `:root`, other themes on `[data-theme]`.',
    '- `tokens/tokens.resolved.css`: the same properties with every value resolved.',
    '- `tokens/tokens.json`: W3C Design Tokens format.',
    '- `tokens/tailwind.css`: a Tailwind v4 `@theme`.',
    ...(react ? [`- \`tokens/tokens.${settings.language}\`: a ${settings.language === 'ts' ? 'typed ' : ''}token object (\`tokens\`, \`vars\`, \`themes\`, \`references\`).`] : []),
    '',
    '## Themes', '',
    ds.themes.map((t) => `- ${t.name} (\`${t.id}\`, ${t.mode})`).join('\n'), '',
    react ? 'Switch with `setTheme(id)` from `theme/theme`, or set `data-theme` on any element.' : 'Switch by setting `data-theme` on `<html>` or any container.', '',
    '## Components', '',
    outputs.length ? outputs.map((o) => `- **${o.def.name}**: ${o.def.description || o.def.docs.description || ''} (\`${react ? `src/components/${o.pascal}` : `components/${o.def.slug}`}\`)`.trimEnd()).join('\n') : '_No saved components yet._', '',
    '## Use', '',
    '1. Load `tokens/tokens.css` once, before any component styles.',
    react ? `2. Import components from \`src/index.${settings.language}\` (or this package's root export).` : '2. Copy a component\'s HTML and link its stylesheet.',
    ...(settings.styling === 'tailwind' ? [`3. In your Tailwind entry stylesheet, after \`@import "tailwindcss";\`, import \`src/${TAILWIND_STATES_FILE}\` and make sure Tailwind scans this folder (\`@source\`).`] : []),
    ...(settings.styling === 'css-modules' ? ['3. Your bundler must support CSS Modules (`*.module.css`).'] : []),
    '',
    'Each component folder has its own README with props, variants, states, accessibility notes and the tokens it uses.', '',
  ].join('\n')
}
