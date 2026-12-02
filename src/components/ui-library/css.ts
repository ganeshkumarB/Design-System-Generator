import previewCss from '../../styles/preview.css?raw'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { cssVariables } from '../../engine/resolve'
import { DENSITY_SCALE } from '../../engine/tokens'

/**
 * Component CSS is cut from the same stylesheet the previews render with, so the
 * copied rules can never drift from what the studio shows. The `--ds-` prefix the
 * app uses internally is rewritten to the exported `--` names and every variable the
 * rules reference is emitted with its resolved value for the chosen theme.
 */

type Node = { kind: 'rule'; selectors: string[]; body: string } | { kind: 'media'; prelude: string; children: Node[] } | { kind: 'keyframes'; name: string; body: string }

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

function parse(css: string): Node[] {
  const out: Node[] = []
  let i = 0
  while (i < css.length) {
    const open = css.indexOf('{', i)
    if (open < 0) break
    const prelude = css.slice(i, open).trim()
    let depth = 1, j = open + 1
    while (j < css.length && depth > 0) {
      if (css[j] === '{') depth++
      else if (css[j] === '}') depth--
      j++
    }
    const body = css.slice(open + 1, j - 1)
    i = j
    if (!prelude) continue
    if (prelude.startsWith('@media')) out.push({ kind: 'media', prelude, children: parse(body) })
    else if (prelude.startsWith('@keyframes')) out.push({ kind: 'keyframes', name: prelude.replace('@keyframes', '').trim(), body: body.trim() })
    else if (!prelude.startsWith('@')) out.push({ kind: 'rule', selectors: prelude.split(',').map((s) => s.trim()).filter(Boolean), body: body.trim() })
  }
  return out
}

let cache: Node[] | null = null
const nodes = () => (cache ??= parse(stripComments(previewCss)))

/** `ds-btn--primary` → `ds-btn`, `ds-card__header` → `ds-card` */
export const blockOf = (cls: string) => cls.split('--')[0].split('__')[0]

/** Every `ds-*` block a rendered markup string uses */
export function blocksIn(html: string): string[] {
  const set = new Set<string>()
  for (const m of html.matchAll(/class="([^"]*)"/g)) for (const c of m[1].split(/\s+/)) if (c.startsWith('ds-')) set.add(blockOf(c))
  set.delete('ds-preview')
  return [...set]
}

const selectorUses = (selector: string, blocks: string[]) => blocks.some((b) => new RegExp(`\\.${b.replace(/[-]/g, '\\-')}(?![a-z0-9])`).test(selector))

function pick(list: Node[], blocks: string[]): Node[] {
  const out: Node[] = []
  for (const n of list) {
    if (n.kind === 'rule') {
      const selectors = n.selectors.filter((s) => selectorUses(s, blocks) && !s.includes('.ds-preview'))
      if (selectors.length) out.push({ ...n, selectors })
    } else if (n.kind === 'media') {
      const children = pick(n.children, blocks)
      if (children.length) out.push({ ...n, children })
    }
  }
  return out
}

function textOf(list: Node[]): string {
  return list.map((n) => (n.kind === 'rule' ? n.body : n.kind === 'media' ? textOf(n.children) : n.body)).join('\n')
}

function formatRule(n: Extract<Node, { kind: 'rule' }>, indent = ''): string {
  const decls = n.body.split(';').map((d) => d.trim()).filter(Boolean)
  return `${indent}${n.selectors.join(`,\n${indent}`)} {\n${decls.map((d) => `${indent}  ${d};`).join('\n')}\n${indent}}`
}

function formatNodes(list: Node[], indent = ''): string {
  return list.map((n) => {
    if (n.kind === 'rule') return formatRule(n, indent)
    if (n.kind === 'media') return `${indent}${n.prelude} {\n${formatNodes(n.children, indent + '  ')}\n${indent}}`
    return `${indent}@keyframes ${n.name} {\n${n.body.split('}').map((s) => s.trim()).filter(Boolean).map((s) => `${indent}  ${s} }`).join('\n')}\n${indent}}`
  }).join('\n\n')
}

/** Resolved `--` variables plus the density and focus-ring helpers the app injects */
export function exportedVariables(ds: DesignSystem, theme: Theme): Record<string, string> {
  const vars = cssVariables(ds, theme, '--')
  const d = DENSITY_SCALE[ds.input.density]
  vars['--control-h-sm'] = `${d.controlHeight.sm}px`
  vars['--control-h-md'] = `${d.controlHeight.md}px`
  vars['--control-h-lg'] = `${d.controlHeight.lg}px`
  vars['--control-px'] = `${d.paddingX}px`
  vars['--gap'] = `${d.gap}px`
  vars['--ring'] = '0 0 0 2px var(--color-focus-ring-offset), 0 0 0 4px var(--color-focus-ring)'
  return vars
}

export interface ComponentCss {
  css: string
  /** Variables the rules reference that this system does not define (fallback values apply) */
  missing: string[]
}

/** CSS for one rendered component: a `:root` block with the variables it reads, then its rules */
export function componentCss(html: string, ds: DesignSystem, theme: Theme, title: string): ComponentCss {
  const blocks = blocksIn(html)
  const picked = pick(nodes(), blocks)
  const keyframes = nodes().filter((n): n is Extract<Node, { kind: 'keyframes' }> => n.kind === 'keyframes' && new RegExp(`\\b${n.name}\\b`).test(textOf(picked)))
  let rules = formatNodes([...picked, ...keyframes]).replace(/var\(--ds-/g, 'var(--')

  const all = exportedVariables(ds, theme)
  const used = new Set<string>()
  const collect = (text: string) => { for (const m of text.matchAll(/var\((--[a-z0-9-]+)/g)) used.add(m[1]) }
  collect(rules)
  if (used.has('--ring')) collect(all['--ring'])
  const missing: string[] = []
  const lines: string[] = []
  for (const name of [...used].sort()) {
    if (name in all) lines.push(`  ${name}: ${all[name]};`)
    else missing.push(name)
  }
  const head = `/* ${title} · ${ds.name} · ${theme.name} theme · generated by Design System Generator */`
  const root = lines.length ? `:root {\n${lines.join('\n')}\n}\n\n` : ''
  if (!rules) rules = '/* This component is composed only of other components; copy their CSS instead. */'
  return { css: `${head}\n\n${root}${rules}\n`, missing }
}
