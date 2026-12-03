/**
 * A small parser for the stylesheets the component generator writes: plain rules, optionally
 * inside `@media`. It is not a general CSS parser; anything it does not understand is reported
 * so callers can refuse to convert rather than guess.
 */

export interface CssDecl { prop: string; value: string; important: boolean }
export interface CssRule {
  selectors: string[]
  decls: CssDecl[]
  /** `@media` prelude without the keyword, e.g. `(min-width: 768px)` */
  media?: string
  /** Position in the file; later rules win ties */
  order: number
}
export interface ParsedCss { rules: CssRule[]; problems: string[] }

export const stripCssComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** Split on `sep` outside parentheses, brackets and quotes */
export function splitTop(text: string, sep: string): string[] {
  const out: string[] = []
  let depth = 0, quote = '', start = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quote) { if (c === quote && text[i - 1] !== '\\') quote = ''; continue }
    if (c === '"' || c === "'") quote = c
    else if (c === '(' || c === '[') depth++
    else if (c === ')' || c === ']') depth--
    else if (c === sep && depth === 0) { out.push(text.slice(start, i)); start = i + 1 }
  }
  out.push(text.slice(start))
  return out.map((s) => s.trim()).filter(Boolean)
}

function parseDecls(body: string): CssDecl[] {
  return splitTop(body, ';').map((d) => {
    const colon = d.indexOf(':')
    const prop = d.slice(0, colon).trim()
    let value = d.slice(colon + 1).trim()
    const important = /!important$/i.test(value)
    if (important) value = value.replace(/\s*!important$/i, '')
    return { prop, value, important }
  }).filter((d) => d.prop)
}

export function parseCss(css: string): ParsedCss {
  const src = stripCssComments(css)
  const rules: CssRule[] = []
  const problems: string[] = []
  let order = 0
  const block = (text: string, media: string | undefined) => {
    let i = 0
    while (i < text.length) {
      const open = text.indexOf('{', i)
      if (open < 0) { if (text.slice(i).trim()) problems.push(`Unparsed text: ${text.slice(i).trim().slice(0, 40)}`); break }
      const prelude = text.slice(i, open).trim()
      // Matching close brace
      let depth = 1, j = open + 1
      while (j < text.length && depth) { if (text[j] === '{') depth++; else if (text[j] === '}') depth--; j++ }
      if (depth) { problems.push(`Unbalanced braces after “${prelude.slice(0, 40)}”`); break }
      const body = text.slice(open + 1, j - 1)
      if (prelude.startsWith('@media')) {
        if (media) problems.push(`Nested @media inside ${media}`)
        block(body, prelude.replace(/^@media\s*/, '').trim())
      } else if (prelude.startsWith('@')) {
        problems.push(`Unsupported at-rule ${prelude.split(/\s/)[0]}`)
      } else {
        rules.push({ selectors: splitTop(prelude.replace(/\s+/g, ' '), ','), decls: parseDecls(body), media, order: order++ })
      }
      i = j
    }
  }
  block(src, undefined)
  return { rules, problems }
}

/** `[a, b, c]` specificity of one selector; `:where()` counts zero, `:is()`/`:not()` their most specific argument */
export function specificity(selector: string): [number, number, number] {
  let a = 0, b = 0, c = 0
  let s = selector
  // Functional pseudo-classes first
  s = s.replace(/:(where|is|not|has)\(((?:[^()]|\([^()]*\))*)\)/g, (_m, fn: string, arg: string) => {
    if (fn !== 'where') {
      const best = splitTop(arg, ',').map(specificity).sort((x, y) => y[0] - x[0] || y[1] - x[1] || y[2] - x[2])[0] ?? [0, 0, 0]
      a += best[0]; b += best[1]; c += best[2]
    }
    return ' '
  })
  s = s.replace(/\[[^\]]*\]/g, () => { b++; return ' ' })
  s = s.replace(/::[a-zA-Z-]+(\([^)]*\))?/g, () => { c++; return ' ' })
  s = s.replace(/#[a-zA-Z0-9_-]+/g, () => { a++; return ' ' })
  s = s.replace(/\.[a-zA-Z0-9_-]+/g, () => { b++; return ' ' })
  s = s.replace(/:[a-zA-Z-]+(\([^)]*\))?/g, () => { b++; return ' ' })
  for (const t of s.split(/[\s>+~]+/)) if (/^[a-zA-Z][a-zA-Z0-9-]*$/.test(t)) c++
  return [a, b, c]
}

export const sameSpecificity = (x: [number, number, number], y: [number, number, number]) => x[0] === y[0] && x[1] === y[1] && x[2] === y[2]

/** Class names a stylesheet's selectors use */
export function classesInCss(css: string): string[] {
  const out = new Set<string>()
  for (const r of parseCss(css).rules) for (const sel of r.selectors) for (const m of sel.replace(/\[[^\]]*\]/g, '').matchAll(/\.([a-zA-Z_][a-zA-Z0-9_-]*)/g)) out.add(m[1])
  return [...out].sort()
}

/** `var(--x)` names a text uses, with fallbacks unwrapped */
export function cssVarsUsed(text: string): string[] {
  const out = new Set<string>()
  for (const m of text.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)) out.add(m[1])
  return [...out].sort()
}

/** Custom properties a stylesheet defines */
export function cssVarsDefined(text: string): string[] {
  const out = new Set<string>()
  for (const m of stripCssComments(text).matchAll(/(?:^|[;{\s])(--[a-zA-Z0-9_-]+)\s*:/g)) out.add(m[1])
  return [...out].sort()
}
