import { Fragment, type ReactNode } from 'react'

/**
 * Small regex tokenizer for the languages the app exports. Produces React spans,
 * never HTML, so nothing is injected. Good enough for syntax colour; not a parser.
 */
type Kind = 'comment' | 'string' | 'number' | 'keyword' | 'property' | 'selector' | 'tag' | 'attr' | 'punct' | 'variable' | 'heading' | 'plain'

const CLASS: Record<Kind, string> = {
  comment: 'text-slate-500 italic',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  keyword: 'text-violet-300',
  property: 'text-sky-300',
  selector: 'text-amber-200',
  tag: 'text-rose-300',
  attr: 'text-sky-300',
  punct: 'text-slate-400',
  variable: 'text-teal-300',
  heading: 'text-violet-300 font-semibold',
  plain: '',
}

interface Rule { kind: Kind; re: RegExp }

const JS_KEYWORDS = /\b(export|import|from|default|const|let|var|function|return|if|else|type|interface|extends|implements|as|new|class|async|await|true|false|null|undefined|typeof|keyof|readonly|switch|case|break|continue|for|of|in|while|do|throw|try|catch|finally|void|never|string|number|boolean|unknown|any)\b/

const RULES: Record<string, Rule[]> = {
  css: [
    { kind: 'comment', re: /\/\*[\s\S]*?\*\// },
    { kind: 'string', re: /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/ },
    { kind: 'variable', re: /--[a-zA-Z0-9-]+/ },
    { kind: 'keyword', re: /@[a-zA-Z-]+/ },
    { kind: 'number', re: /#[0-9a-fA-F]{3,8}\b|-?\b\d*\.?\d+(?:px|rem|em|%|ms|s|deg|vh|vw)?\b/ },
    { kind: 'property', re: /\b[a-z-]+(?=\s*:)/ },
    { kind: 'selector', re: /^[ \t]*[.#:a-zA-Z\[][^{};]*(?=\s*\{)/m },
    { kind: 'punct', re: /[{}();:,]/ },
  ],
  json: [
    { kind: 'property', re: /"(?:[^"\\]|\\.)*"(?=\s*:)/ },
    { kind: 'string', re: /"(?:[^"\\]|\\.)*"/ },
    { kind: 'number', re: /-?\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b/ },
    { kind: 'keyword', re: /\b(true|false|null)\b/ },
    { kind: 'punct', re: /[{}[\]:,]/ },
  ],
  javascript: [
    { kind: 'comment', re: /\/\*[\s\S]*?\*\/|\/\/[^\n]*/ },
    { kind: 'string', re: /`(?:[^`\\]|\\.)*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/ },
    { kind: 'keyword', re: JS_KEYWORDS },
    { kind: 'number', re: /-?\b\d+(?:\.\d+)?\b/ },
    { kind: 'property', re: /\b[a-zA-Z_$][\w$]*(?=\s*:)/ },
    { kind: 'punct', re: /[{}()[\];:,=<>]/ },
  ],
  tsx: [
    { kind: 'comment', re: /\/\*[\s\S]*?\*\/|\/\/[^\n]*/ },
    { kind: 'string', re: /`(?:[^`\\]|\\.)*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/ },
    { kind: 'tag', re: /<\/?[a-zA-Z][\w.-]*|\/?>/ },
    { kind: 'keyword', re: JS_KEYWORDS },
    { kind: 'attr', re: /\b[a-zA-Z-]+(?==)/ },
    { kind: 'number', re: /-?\b\d+(?:\.\d+)?\b/ },
    { kind: 'punct', re: /[{}()[\];:,=]/ },
  ],
  html: [
    { kind: 'comment', re: /<!--[\s\S]*?-->/ },
    { kind: 'tag', re: /<\/?[a-zA-Z][\w-]*|\/?>/ },
    { kind: 'string', re: /"(?:[^"\\]|\\.)*"/ },
    { kind: 'attr', re: /\b[a-zA-Z-]+(?==)/ },
  ],
  markdown: [
    { kind: 'heading', re: /^#{1,6}[^\n]*/m },
    { kind: 'string', re: /`[^`\n]+`/ },
    { kind: 'keyword', re: /\*\*[^*\n]+\*\*/ },
    { kind: 'punct', re: /^\|[^\n]*|^\s*[-*]\s|^\s*\d+\.\s/m },
  ],
}
RULES.ts = RULES.tsx
RULES.typescript = RULES.tsx
RULES.js = RULES.javascript
RULES.md = RULES.markdown

export function highlight(code: string, language?: string): ReactNode {
  const rules = language ? RULES[language] : undefined
  if (!rules) return code
  const out: ReactNode[] = []
  let rest = code
  let key = 0
  while (rest.length) {
    let best: { index: number; text: string; kind: Kind } | null = null
    for (const r of rules) {
      const m = r.re.exec(rest)
      if (m && m[0].length && (best === null || m.index < best.index)) best = { index: m.index, text: m[0], kind: r.kind }
      if (best && best.index === 0) break
    }
    if (!best) { out.push(<Fragment key={key++}>{rest}</Fragment>); break }
    if (best.index > 0) out.push(<Fragment key={key++}>{rest.slice(0, best.index)}</Fragment>)
    out.push(<span key={key++} className={CLASS[best.kind]}>{best.text}</span>)
    rest = rest.slice(best.index + best.text.length)
  }
  return out
}
