/**
 * The static preview of generated output: the component's HTML (with the chosen variant, size and
 * forced state), its stylesheet or compiled Tailwind CSS and the token CSS, in one document for a
 * sandboxed iframe. It has no script; it shows exactly what the exported markup and styles render.
 */
import type { ComponentDefinition } from '../component-generator/types/component.types'
import type { DesignSystem } from '../types/designSystem'
import { slugify } from '../utils/id'
import { mapHtmlClasses } from './classNames'

export interface PreviewPick { variantId: string; sizeId: string; state: string }

/** Generated HTML with the root element switched to another variant, size and state */
export function pickMarkup(def: ComponentDefinition, html: string, pick: PreviewPick): string {
  const root = `cg-${def.slug}`
  const slugOf = (list: Array<{ id: string; name: string }>, id: string) => slugify(list.find((x) => x.id === id)?.name ?? '')
  const fromV = `${root}--${slugOf(def.variants, def.defaultVariantId)}`, toV = `${root}--${slugOf(def.variants, pick.variantId) || slugOf(def.variants, def.defaultVariantId)}`
  const fromS = `${root}--${slugOf(def.sizes, def.defaultSizeId)}`, toS = `${root}--${slugOf(def.sizes, pick.sizeId) || slugOf(def.sizes, def.defaultSizeId)}`
  let done = false
  return html.replace(/^<!--.*-->\n/, '').replace(/<([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*?)\sclass="([^"]*)"([^>]*)>/g, (m, tag: string, before: string, cls: string, after: string) => {
    if (done || !cls.split(/\s+/).includes(root)) return m
    done = true
    const classes = cls.split(/\s+/).map((c) => (c === fromV ? toV : c === fromS ? toS : c))
    if (pick.state === 'disabled' && !classes.includes('is-disabled')) classes.push('is-disabled')
    const attrs = `${before} class="${classes.join(' ')}"${after}`
    const withState = /\sdata-state="[^"]*"/.test(attrs) ? attrs.replace(/\sdata-state="[^"]*"/, ` data-state="${pick.state}"`) : `${attrs} data-state="${pick.state}"`
    return `<${tag}${withState}>`
  })
}

/** Tailwind form of picked markup */
export const tailwindMarkup = (html: string, map: Record<string, string>) => mapHtmlClasses(html, (t) => map[t])

export interface PreviewDocInput {
  ds: DesignSystem
  themeId: string
  body: string
  /** Token CSS, then component CSS, in order */
  styles: string[]
}

const escapeStyle = (css: string) => css.replace(/<\/style/gi, '<\\/style')

export function previewDocument({ ds, themeId, body, styles }: PreviewDocInput): string {
  const fonts = [ds.typography.heading, ds.typography.body, ds.typography.mono].map((f) => f.googleQuery).filter((q): q is string => Boolean(q))
  return [
    '<!doctype html>',
    `<html lang="en" data-theme="${themeId.replace(/"/g, '')}">`,
    '<head><meta charset="utf-8">',
    ...[...new Set(fonts)].map((q) => `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${q}&display=swap">`),
    ...styles.map((s) => `<style>${escapeStyle(s)}</style>`),
    '<style>html,body{margin:0}body{padding:24px;background:var(--color-background-canvas,var(--color-surface-default,#fff));color:var(--color-text-primary,#111);font-family:var(--font-body,system-ui,sans-serif)}</style>',
    '</head>',
    `<body>${body}</body>`,
    '</html>',
  ].join('\n')
}
