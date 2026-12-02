import { createElement } from 'react'
import type { DesignSystem } from '../../types/designSystem'
import type { ComponentDef, PlayProps } from './types'

/** HTML void elements; SVG children are rendered by React with explicit closing tags */
const VOID = new Set(['input', 'br', 'hr', 'img'])

/** Pretty-print a static HTML string with one tag per line and two-space indentation */
export function formatMarkup(html: string): string {
  const tokens = html.replace(/>\s+</g, '><').match(/<[^>]+>|[^<]+/g) ?? []
  const out: string[] = []
  let depth = 0
  for (const t of tokens) {
    if (t.startsWith('</')) {
      depth = Math.max(0, depth - 1)
      out.push('  '.repeat(depth) + t)
      continue
    }
    out.push('  '.repeat(depth) + t.trim())
    if (t.startsWith('<') && !t.startsWith('<!')) {
      const name = t.slice(1).split(/[\s>/]/)[0].toLowerCase()
      if (!t.endsWith('/>') && !VOID.has(name)) depth++
    }
  }
  return out.join('\n')
}

/**
 * Static HTML for the current playground configuration, built from the same preview component.
 * `react-dom/server` is loaded on demand so it never ships in the page bundle until the Code card opens.
 */
export async function renderStatic(def: ComponentDef, props: PlayProps, ds: DesignSystem): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const raw = renderToStaticMarkup(createElement(def.Preview, { props, set: () => {}, ds }))
  // React's useId yields "«r1»" / "_r_1_" / ":r1:" style ids; swap them for readable ones in the reference snippet
  return raw.replace(/(_r_[a-z0-9]+_|:r[a-z0-9]+:|«r[a-z0-9]+»)/g, (m) => `id-${m.replace(/[^a-z0-9]/gi, '')}`)
}

export async function toMarkup(def: ComponentDef, props: PlayProps, ds: DesignSystem): Promise<string> {
  return formatMarkup(await renderStatic(def, props, ds))
}
