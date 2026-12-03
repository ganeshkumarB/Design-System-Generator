/**
 * Stylesheet front end: token references (`var(--x)`, raw hex colours) and the focus-outline check.
 * A small brace-matching scanner is enough here; no CSS is ever applied or evaluated.
 */
import type { SourceFile } from '../types'
import { emptyAnalysis, type FileA11y, type FileAnalysis, type LanguageAnalyzer } from './analysis'
import { STYLE_EXTENSIONS } from './excludes'
import { bagToRefs, collectCssVars, collectHex, type TokenBag } from './react/tokens'
import { collapse } from './util'

interface Rule { selector: string; decls: Array<{ prop: string; value: string }>; offset: number }

/** Blank out comments, keeping offsets and line breaks */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"])\/\/[^\n]*/g, (m, lead: string) => lead + ' '.repeat(m.length - lead.length))
}

function combine(parent: string, child: string): string {
  if (!parent) return child
  if (child.includes('&')) return child.replace(/&/g, parent)
  return `${parent} ${child}`
}

function parseRules(src: string): Rule[] {
  const rules: Rule[] = []
  const walk = (start: number, parent: string, own: Rule | null): number => {
    let i = start
    let buf = ''
    let bufStart = start
    const flush = () => {
      const text = buf.trim()
      buf = ''
      if (!text || !own) return
      const colon = text.indexOf(':')
      if (colon > 0) own.decls.push({ prop: text.slice(0, colon).trim().toLowerCase(), value: text.slice(colon + 1).trim() })
    }
    while (i < src.length) {
      const c = src[i]
      if (c === '"' || c === "'") {
        const end = src.indexOf(c, i + 1)
        const stop = end < 0 ? src.length : end + 1
        buf += src.slice(i, stop)
        i = stop
        continue
      }
      if (c === '#' && src[i + 1] === '{') {
        const end = src.indexOf('}', i)
        const stop = end < 0 ? src.length : end + 1
        buf += src.slice(i, stop)
        i = stop
        continue
      }
      if (c === ';') { flush(); i++; bufStart = i; continue }
      if (c === '{') {
        const selector = buf.trim().replace(/\s+/g, ' ')
        buf = ''
        const atRule = selector.startsWith('@')
        const full = atRule ? parent : combine(parent, selector)
        const rule: Rule | null = atRule && !/^@(media|supports|layer|container|include|at-root|scope)/.test(selector) ? null : { selector: full, decls: [], offset: bufStart }
        i = walk(i + 1, full, rule)
        if (rule && rule.decls.length) rules.push(rule)
        bufStart = i
        continue
      }
      if (c === '}') { flush(); return i + 1 }
      if (!buf) {
        if (c === ' ' || c === '\n' || c === '\t' || c === '\r') { i++; continue }
        bufStart = i
      }
      buf += c
      i++
    }
    flush()
    return i
  }
  walk(0, '', null)
  return rules
}

const FOCUS = /:focus(-visible|-within)?/
const stripFocus = (sel: string): string => sel.replace(/:not\(\s*:focus-visible\s*\)/g, '').replace(/:focus(-visible|-within)?/g, '').replace(/\s+/g, ' ').trim()

function removesOutline(rule: Rule): boolean {
  return rule.decls.some((d) => (d.prop === 'outline' && /^(none|0(px)?)\b/.test(d.value)) || (d.prop === 'outline-style' && /^none\b/.test(d.value)) || (d.prop === 'outline-width' && /^0(px)?\b/.test(d.value)))
}

/** A visible focus treatment declared in the rule: an outline, ring, border or background change */
function hasIndicator(rule: Rule): boolean {
  return rule.decls.some((d) =>
    (d.prop === 'outline' && !/^(none|0(px)?)\b/.test(d.value)) || (d.prop === 'outline-color') || (d.prop === 'outline-width' && !/^0(px)?\b/.test(d.value)) ||
    (d.prop === 'box-shadow' && !/^none\b/.test(d.value)) || d.prop.startsWith('border') || d.prop === 'background' || d.prop === 'background-color' || d.prop === 'text-decoration' || d.prop.startsWith('--tw-ring'))
}

export function analyzeStyles(file: SourceFile): FileAnalysis {
  const out = emptyAnalysis('css')
  out.parsed = true
  const src = stripComments(file.content)
  const bag: TokenBag = new Map()
  collectCssVars(src, bag)
  // Hex colours only count inside declaration values, never id selectors
  for (const m of src.matchAll(/:\s*([^;{}]*#[0-9a-fA-F]{3,8}[^;{}]*)[;}]/g)) collectHex(m[1], bag)
  out.tokens = bagToRefs(bag)

  let rules: Rule[]
  try { rules = parseRules(src) } catch { rules = [] }
  const replacements = rules.filter((r) => FOCUS.test(r.selector) && hasIndicator(r) && !removesOutlineOnly(r))
  const replacementBases = new Set<string>()
  for (const r of replacements) for (const sel of r.selector.split(',')) if (FOCUS.test(sel)) replacementBases.add(stripFocus(sel))
  const global = replacementBases.has('') || replacementBases.has('*')
  const lineOf = (offset: number): number => {
    let line = 1
    for (let i = 0; i < offset && i < src.length; i++) if (src.charCodeAt(i) === 10) line++
    return line
  }
  for (const rule of rules) {
    if (!removesOutline(rule) || global) continue
    if (/:focus:not\(\s*:focus-visible\s*\)/.test(rule.selector)) continue
    if (FOCUS.test(rule.selector) && hasIndicator(rule)) continue
    const selectors = rule.selector.split(',').map((s) => s.trim())
    if (selectors.every((sel) => replacementBases.has(stripFocus(sel)))) continue
    const finding: FileA11y = {
      rule: 'focus-visible', wcag: '2.4.7', severity: 'warn', line: lineOf(rule.offset), column: 1,
      message: `"${collapse(rule.selector, 80)}" removes the focus outline and this file declares no visible :focus or :focus-visible replacement for it.`,
      suggestion: 'Add a :focus-visible rule with a clear outline or ring for the same selector, or stop removing the outline.',
      snippet: collapse(`${rule.selector} { ${rule.decls.map((d) => `${d.prop}: ${d.value}`).join('; ')} }`, 160),
    }
    out.a11y.push(finding)
  }
  return out
}

function removesOutlineOnly(rule: Rule): boolean {
  return removesOutline(rule) && !rule.decls.some((d) => d.prop === 'box-shadow' || d.prop.startsWith('border') || d.prop.startsWith('background'))
}

export const cssAnalyzer: LanguageAnalyzer = { id: 'css', extensions: STYLE_EXTENSIONS, analyze: analyzeStyles }
