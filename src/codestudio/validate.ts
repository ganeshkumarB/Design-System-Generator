/**
 * Checks a set of generated files before they are shown as ready or packaged: they parse,
 * relative imports resolve inside the set, package imports are declared, every `var(--…)`
 * without a fallback is defined, and the accessibility findings of the definition are carried
 * over. Files are parsed, never run.
 */
import { validateCss } from '../engine/exporters'
import { cssVarsDefined, parseCss, stripCssComments } from './css'
import { parseJs, parseTs } from './strip'
import type { StudioFile, StudioIssue } from './types'

const SOURCE = new Set(['tsx', 'jsx', 'ts', 'js'])
const RESOLVE_EXT = ['', '.tsx', '.ts', '.jsx', '.js', '.d.ts', '/index.tsx', '/index.ts', '/index.jsx', '/index.js']
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])

export interface ValidateContext {
  /** Custom properties defined outside these files (for example a tokens.css the files will sit next to) */
  definedVars?: Iterable<string>
  /** npm packages the files may import */
  declaredDependencies: Iterable<string>
}

const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')
function join(dir: string, rel: string): string {
  const parts = (dir ? dir.split('/') : [])
  for (const seg of rel.split('/')) { if (seg === '.' || seg === '') continue; if (seg === '..') parts.pop(); else parts.push(seg) }
  return parts.join('/')
}
const packageName = (spec: string) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0])

interface ImportRef { spec: string; line: number }
function importsIn(f: StudioFile): ImportRef[] {
  const out: ImportRef[] = []
  const ast = f.language === 'jsx' || f.language === 'js' ? parseJs(f.content) : parseTs(f.content)
  for (const n of ast.program.body) {
    if (n.type === 'ImportDeclaration' || ((n.type === 'ExportNamedDeclaration' || n.type === 'ExportAllDeclaration') && (n as { source?: unknown }).source)) {
      const src = (n as unknown as { source: { value: string } }).source
      out.push({ spec: src.value, line: n.loc?.start.line ?? 0 })
    }
  }
  return out
}

/** Unclosed or stray tags in generated HTML */
export function htmlBalance(html: string): string[] {
  const problems: string[] = []
  const stack: string[] = []
  const text = html.replace(/<!--[\s\S]*?-->/g, '')
  for (const m of text.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g)) {
    const [, close, rawTag, selfClose] = m
    const tag = rawTag.toLowerCase()
    if (VOID.has(tag) || selfClose) continue
    if (!close) stack.push(tag)
    else if (stack[stack.length - 1] === tag) stack.pop()
    else { problems.push(`Closing </${tag}> without a matching opening tag`); break }
  }
  if (stack.length) problems.push(`Unclosed <${stack[stack.length - 1]}>`)
  return problems
}

export function validateFiles(files: StudioFile[], ctx: ValidateContext): StudioIssue[] {
  const issues: StudioIssue[] = []
  const paths = new Set(files.map((f) => f.path))
  const declared = new Set(ctx.declaredDependencies)
  const defined = new Set(ctx.definedVars ?? [])
  for (const f of files) if (f.language === 'css') for (const v of cssVarsDefined(f.content)) defined.add(v)
  const used = new Set<string>()

  for (const f of files) {
    // Syntax
    try {
      if (f.language === 'tsx' || f.language === 'ts') parseTs(f.content)
      else if (f.language === 'jsx' || f.language === 'js') parseJs(f.content)
      else if (f.language === 'json') JSON.parse(f.content)
      else if (f.language === 'css') {
        const parsed = parseCss(f.content)
        const css = validateCss(f.content)
        const at = stripCssComments(f.content).match(/@[a-z-]+/g) ?? []
        // Tailwind directives are expected in Tailwind files; any other at-rule the parser skipped is reported
        const tailwindFile = at.some((a) => a === '@custom-variant' || a === '@theme' || a === '@import')
        for (const p of [...css.problems, ...(tailwindFile ? [] : parsed.problems)]) issues.push({ id: `syntax:${f.path}:${p}`, severity: 'error', check: 'syntax', message: p, file: f.path })
      } else if (f.language === 'html') for (const p of htmlBalance(f.content)) issues.push({ id: `syntax:${f.path}:${p}`, severity: 'error', check: 'syntax', message: p, file: f.path })
    } catch (e) {
      issues.push({ id: `syntax:${f.path}`, severity: 'error', check: 'syntax', message: `Does not parse: ${(e as Error).message}`, file: f.path })
      continue
    }
    // Imports
    if (SOURCE.has(f.language)) {
      for (const imp of importsIn(f)) {
        if (imp.spec.startsWith('.')) {
          const target = join(dirOf(f.path), imp.spec)
          if (!RESOLVE_EXT.some((ext) => paths.has(target + ext))) issues.push({ id: `imports:${f.path}:${imp.spec}`, severity: 'error', check: 'imports', message: `Imports “${imp.spec}”, which is not in the export`, file: f.path })
        } else if (!declared.has(packageName(imp.spec))) {
          issues.push({ id: `deps:${f.path}:${imp.spec}`, severity: 'error', check: 'dependencies', message: `Imports the package “${packageName(imp.spec)}”, which is not declared as a dependency`, file: f.path })
        } else used.add(packageName(imp.spec))
      }
    }
    // Token variables: a var() with no fallback must be defined somewhere in the export
    if (f.language === 'css' || SOURCE.has(f.language) || f.language === 'html') {
      for (const m of f.content.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)\s*(,)?/g)) {
        if (m[2] || defined.has(m[1])) continue
        const id = `tokens:${f.path}:${m[1]}`
        if (!issues.some((i) => i.id === id)) issues.push({ id, severity: 'error', check: 'tokens', message: `Uses ${m[1]}, which no exported token defines`, file: f.path })
      }
    }
    // Motion: transitions only for users who allow motion
    if (f.language === 'css') {
      for (const r of parseCss(f.content).rules) if (r.decls.some((d) => d.prop === 'transition' || d.prop === 'animation') && !/prefers-reduced-motion:\s*no-preference/.test(r.media ?? '')) {
        issues.push({ id: `a11y:motion:${f.path}:${r.order}`, severity: 'warning', check: 'accessibility', message: `${r.selectors[0]} animates without a prefers-reduced-motion guard`, file: f.path })
      }
    }
    if (f.language === 'html' || f.language === 'tsx' || f.language === 'jsx') {
      for (const m of f.content.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/g)) issues.push({ id: `a11y:img:${f.path}:${m.index}`, severity: 'error', check: 'accessibility', message: 'An <img> has no alt attribute', file: f.path })
    }
  }
  return issues
}

/** Packages imported by any source file */
export function importedPackages(files: StudioFile[]): string[] {
  const out = new Set<string>()
  for (const f of files) if (SOURCE.has(f.language)) { try { for (const i of importsIn(f)) if (!i.spec.startsWith('.')) out.add(packageName(i.spec)) } catch { /* reported by validateFiles */ } }
  return [...out].sort()
}

export const issueCounts = (issues: StudioIssue[]) => ({ errors: issues.filter((i) => i.severity === 'error').length, warnings: issues.filter((i) => i.severity === 'warning').length })
