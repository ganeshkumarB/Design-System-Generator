/**
 * One component, one output setting. Everything starts from the existing generator's TypeScript
 * React, CSS and HTML (`generateCode`), then is transformed: types stripped for JavaScript,
 * class names routed through a CSS Module or a Tailwind class map. Output is deterministic and
 * template-based; nothing here calls a model or executes the code it writes.
 */
import type { DesignSystem } from '../types/designSystem'
import type { ComponentDefinition } from '../component-generator/types/component.types'
import { componentFileBase, generateCode, pascalName, resolveRefs } from '../component-generator/engine'
import { slugify } from '../utils/id'
import { mapHtmlClasses, wrapClassNames } from './classNames'
import { buildDocs } from './docs'
import { declarationsFor, parseTs, stripTypes, StripError } from './strip'
import { TAILWIND_STATES_CSS, convertToTailwind, type ClassOrder, type TailwindConversion } from './tailwind'
import { tokensUsedBy } from './tokens'
import { TAILWIND_STATES_FILE, type FileLanguage, type StudioFile, type StudioIssue, type StudioSettings } from './types'


export interface ComponentOutput {
  settings: StudioSettings
  def: ComponentDefinition
  pascal: string
  /** False when these settings cannot give faithful output for this component; see `blockers` */
  supported: boolean
  blockers: StudioIssue[]
  /** Files for the component's own folder, flat names */
  files: StudioFile[]
  /** Path of the main source file in `files` */
  entry: string
  /** npm packages the source imports */
  dependencies: string[]
  /** Token paths the styles reach, aliases included */
  tokens: Set<string>
  /** Static markup and styles for the sandboxed preview (no script) */
  preview: { html: string; raw: string; css: string; candidates: string[] }
  tailwind: TailwindConversion | null
  docs: string
}

/** Whether a combination of settings exists at all, independent of the component */
export function settingsSupport(s: StudioSettings): { ok: true } | { ok: false; reason: string } {
  if (s.framework === 'html' && s.styling === 'css-modules') return { ok: false, reason: 'CSS Modules are imported from JavaScript by a bundler; plain HTML has no import to map class names through.' }
  return { ok: true }
}

const reactExt = (s: StudioSettings) => (s.language === 'ts' ? 'tsx' : 'jsx')

export const rootGroups = (def: ComponentDefinition) => ({
  root: `cg-${def.slug}`,
  variants: def.variants.map((v) => `cg-${def.slug}--${slugify(v.name)}`),
  sizes: def.sizes.map((s) => `cg-${def.slug}--${slugify(s.name)}`),
})

/** Insert text after the last top-level import */
function afterImports(source: string, text: string): string {
  const file = parseTs(source)
  const body = file.program.body
  const imports = body.filter((n) => n.type === 'ImportDeclaration')
  // No imports left: go below the file's header comment rather than above it
  const firstStart = body[0]?.start ?? source.length
  const header = (file.comments ?? []).filter((c) => c.end! <= firstStart).pop()
  const at = imports.length ? imports[imports.length - 1].end! : header?.end ?? 0
  return source.slice(0, at) + '\n\n' + text + source.slice(at).replace(/^\n+/, '\n')
}

const jsString = (s: string) => (s.includes('\\') && !s.includes('`') && !s.includes('${') ? `String.raw\`${s}\`` : JSON.stringify(s))

function cssModuleSource(tsx: string, slug: string): string {
  let src = tsx.replace(`import './${slug}.css'`, `import styles from './${slug}.module.css'`)
  src = src.replace(`Styles live in ./${slug}.css`, `Styles live in ./${slug}.module.css (a CSS Module)`)
  src = afterImports(src, [
    '/** Class names → their CSS Module names; names the module does not define (such as a className prop) pass through */',
    "const m = (names: string) => names.split(' ').filter(Boolean).map((n) => styles[n] ?? n).join(' ')",
  ].join('\n'))
  return wrapClassNames(src, 'm').source
}

function tailwindSource(tsx: string, slug: string, tw: TailwindConversion): string {
  let src = tsx.replace(`import './${slug}.css'\n`, '')
  src = src.replace(`Styles live in ./${slug}.css and reference the system's tokens (tokens.css)`, `Styled with Tailwind utilities that reference the system's tokens (tokens.css); states use ${TAILWIND_STATES_FILE}`)
  const entries = Object.entries(tw.map).map(([k, v]) => `  ${JSON.stringify(k)}: ${jsString(v)},`)
  src = afterImports(src, [
    '/** Tailwind utilities for each class name, converted from the component stylesheet */',
    'const tw: Record<string, string> = {',
    ...entries,
    '}',
    "const m = (names: string) => names.split(' ').filter(Boolean).map((n) => tw[n] ?? n).join(' ')",
  ].join('\n'))
  return wrapClassNames(src, 'm').source
}

function importsOf(source: string): string[] {
  try {
    return parseTs(source).program.body.filter((n) => n.type === 'ImportDeclaration').map((n) => String((n as unknown as { source: { value: string } }).source.value))
  } catch { return [] }
}

export interface GenerateOptions {
  /** Tailwind's sort (from the loaded compiler); without it some Tailwind orderings cannot be confirmed */
  tailwindOrder?: ClassOrder
}

export function generateComponent(def: ComponentDefinition, ds: DesignSystem, library: Record<string, ComponentDefinition>, settings: StudioSettings, opts: GenerateOptions = {}): ComponentOutput {
  const blockers: StudioIssue[] = []
  const support = settingsSupport(settings)
  if (!support.ok) blockers.push({ id: 'settings', severity: 'error', check: 'unsupported', message: support.reason })
  const code = generateCode(def, ds, library)
  const expanded = resolveRefs(def, library)
  const pascal = pascalName(def.slug)
  const base = componentFileBase(def.slug)
  const files: StudioFile[] = []
  let tailwind: TailwindConversion | null = null
  if (settings.styling === 'tailwind') {
    tailwind = convertToTailwind(code.css, rootGroups(expanded), opts.tailwindOrder)
    for (const i of tailwind.issues) blockers.push({ id: `tailwind:${i.id}`, severity: 'error', check: 'unsupported', message: `Tailwind: ${i.message}` })
  }

  let entry = ''
  let source = ''
  const add = (path: string, language: FileLanguage, role: StudioFile['role'], content: string) => files.push({ path, language, role, content })
  if (settings.framework === 'react') {
    let tsx = code.react
    if (settings.styling === 'css-modules') tsx = cssModuleSource(tsx, def.slug)
    else if (settings.styling === 'tailwind' && tailwind) tsx = tailwindSource(tsx, def.slug, tailwind)
    if (settings.language === 'js') {
      try { source = stripTypes(tsx) } catch (e) { blockers.push({ id: 'strip', severity: 'error', check: 'syntax', message: e instanceof StripError ? e.message : String(e) }); source = '' }
    } else source = tsx
    entry = `${base}.${reactExt(settings)}`
    add(entry, reactExt(settings), 'source', source)
    if (settings.language === 'js') add(`${base}.d.ts`, 'ts', 'types', declarationsFor(tsx))
  } else {
    const html = settings.styling === 'tailwind' && tailwind ? mapHtmlClasses(code.html, (t) => tailwind!.map[t]) : code.html
    source = settings.styling === 'tailwind' ? html.replace(`Load tokens.css and ${def.slug}.css.`, `Load tokens.css and the Tailwind build (with ${TAILWIND_STATES_FILE}).`) : html
    entry = `${def.slug}.html`
    add(entry, 'html', 'source', source)
  }
  if (settings.styling === 'css') add(`${def.slug}.css`, 'css', 'styles', code.css)
  else if (settings.styling === 'css-modules') add(`${def.slug}.module.css`, 'css', 'styles', code.css.replace(/^\/\* (.+) \(\.cg-[^)]+\)\n/, `/* $1, CSS Module: class names are local, the component maps them through \`styles\`\n`))
  else add(TAILWIND_STATES_FILE, 'css', 'utility', TAILWIND_STATES_CSS)

  const dependencies = settings.framework === 'react'
    ? [...new Set(importsOf(source).filter((s) => !s.startsWith('.')))].sort()
    : []
  if (settings.styling === 'tailwind') dependencies.push('tailwindcss')
  const styleText = tailwind ? tailwind.candidates.join(' ') : code.css
  const tokens = tokensUsedBy(ds, styleText)
  const previewHtml = settings.styling === 'tailwind' && tailwind ? mapHtmlClasses(code.html, (t) => tailwind!.map[t]) : code.html
  const out: ComponentOutput = {
    settings, def, pascal, supported: blockers.length === 0, blockers, files, entry, dependencies: [...new Set(dependencies)], tokens,
    preview: { html: previewHtml, raw: code.html, css: tailwind ? '' : code.css, candidates: tailwind?.candidates ?? [] },
    tailwind, docs: '',
  }
  out.docs = buildDocs(out, code.docs, ds)
  add('README.md', 'markdown', 'docs', out.docs)
  add(`${def.slug}.json`, 'json', 'definition', code.files.find((f) => f.language === 'json')!.content)
  return out
}
