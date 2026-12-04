/**
 * Stylesheet front end: token references (`var(--x)`, raw hex colours), class rules and variable
 * definitions for style resolution, and the focus-outline check.
 * A small brace-matching scanner is enough here; no CSS is ever applied or evaluated.
 */
import type { SourceFile } from '../types'
import { emptyAnalysis, type FileA11y, type FileAnalysis, type LanguageAnalyzer } from './analysis'
import { STYLE_EXTENSIONS } from './excludes'
import { bagToRefs, collectCssVars, collectHex, type TokenBag } from './react/tokens'
import { collapse } from './util'
import { parseRules, stripComments, stylesheetFacts, type Rule } from './style'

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
  const facts = stylesheetFacts(file.content)
  if (Object.keys(facts.rules).length) out.classRules = facts.rules
  if (facts.bare.length) out.classRulesBare = facts.bare
  if (Object.keys(facts.vars).length) out.customProps = facts.vars
  if (facts.defs.length) out.tokenDefs = facts.defs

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
