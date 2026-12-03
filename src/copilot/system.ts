/** Answers about the active design system, read straight from its tokens, themes, components and audits */
import { componentCatalog } from '../engine/componentCatalog'
import { auditAccessibility } from '../engine/a11y'
import { buildTokenIndex } from '../engine/tokenModel'
import type { ComponentDefinition } from '../component-generator/types/component.types'
import { tokenRefsIn } from '../component-generator/utils/tokenResolver'
import type { ScanResult } from '../codebase/types'
import type { Governance } from '../governance/analyze'
import type { DesignSystem, Theme } from '../types/designSystem'
import { inventoryHref, type AnswerItem } from './codebase'
import { findPhrase, hasPhrase } from './text'

export interface SystemAnswer {
  question: string
  title: string
  summary: string
  items: AnswerItem[]
  method: string
  caveats: string[]
}

const item = (label: string, detail: string, extra: Partial<AnswerItem> = {}): AnswerItem => ({ label, detail, sources: [], ...extra })

/** A token path written in the question (`color.interactive.primary`, `spacing.4`, `--color-primary-500`) */
export function tokenInQuestion(q: string, ds: DesignSystem, theme: Theme): string | null {
  const index = buildTokenIndex(ds, theme)
  const words = q.match(/--?[a-z][a-z0-9-]*|[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+/gi) ?? []
  for (const w of words.sort((a, b) => b.length - a.length)) {
    const hit = index.find((e) => e.path === w || e.cssVar === w || `color.${w}` === e.path)
    if (hit) return hit.path
  }
  return null
}

export function answerSystemQuestion(q: string, ctx: { ds: DesignSystem; theme: Theme; library: ComponentDefinition[]; scan: ScanResult | null; governance: Governance | null }): SystemAnswer | null {
  const { ds, theme } = ctx
  const index = buildTokenIndex(ds, theme)
  const method = `Read from ${ds.name}, ${theme.name} theme.`

  const token = tokenInQuestion(q, ds, theme)
  if (token) {
    const e = index.find((x) => x.path === token)!
    const semantic = token.startsWith('color.') ? token.slice(6) : token
    const system = componentCatalog().filter((c) => c.tokens.includes(token) || c.tokens.includes(semantic))
    const saved = ctx.library.filter((d) => tokenRefsIn(d).includes(token))
    const use = ctx.governance?.tokens?.system.find((s) => s.path === token)
    const byId = new Map(ctx.scan?.components.map((c) => [c.id, c]) ?? [])
    const items: AnswerItem[] = [
      ...system.map((c) => item(c.name, 'Design system component', { href: `#/components?c=${c.id}` })),
      ...saved.map((d) => item(d.name, 'Saved component (Component Generator)', { href: `#/cg-builder?id=${d.id}` })),
      ...(use?.users ?? []).slice(0, 12).map((id) => { const c = byId.get(id); return c ? { label: c.name, detail: `Product component, references ${e.cssVar}`, sources: [{ file: c.file, line: c.line }], href: inventoryHref(c.id) } : item(id, 'Product component') }),
    ]
    return {
      question: 'token', title: `${token}`,
      summary: `${token} is ${e.value}${e.value !== e.resolved ? ` (resolves to ${e.resolved})` : ''}. ${e.referencedBy.length ? `${e.referencedBy.length} token${e.referencedBy.length === 1 ? '' : 's'} point at it. ` : ''}Used by ${system.length} system component${system.length === 1 ? '' : 's'}, ${saved.length} saved component${saved.length === 1 ? '' : 's'}${ctx.scan ? ` and ${use?.users.length ?? 0} product component${use?.users.length === 1 ? '' : 's'}` : ''}.`,
      items: [...(e.referencedBy.length ? [item('Referenced by', e.referencedBy.slice(0, 10).join(', '))] : []), ...(e.references.length ? [item('Points at', e.references.join(', '))] : []), ...items],
      method: `${method} Component use comes from the studio component registry, saved component definitions${ctx.scan ? ' and the governance token analysis of the scan' : ''}.`,
      caveats: ctx.scan ? [] : ['No codebase scan in context, so product usage is not included.'],
    }
  }

  const role = findPhrase(q, ['primary', 'secondary', 'neutral', 'success', 'warning', 'error', 'info', 'brand', 'accent'])
  if (role && hasPhrase(q, ['colour', 'color', 'colours', 'colors', 'palette', 'scale', 'shades', 'hue'])) {
    const r = { brand: 'primary', accent: 'secondary' }[role.toLowerCase()] ?? role.toLowerCase()
    const f = ds.colors.find((c) => c.role === r)
    if (!f) return { question: 'colour', title: `${r} colour`, summary: `${ds.name} has no ${r} colour family.`, items: [], method, caveats: [] }
    return { question: 'colour', title: `${f.name} colour`, summary: `${f.name} is generated from ${f.base}. Its 500 shade is ${f.scale['500']}.`, items: Object.entries(f.scale).map(([k, v]) => item(`${f.id}.${k}`, v, { swatch: v })), method, caveats: [] }
  }
  if (hasPhrase(q, ['colours', 'colors', 'palette', 'colour families', 'color families'])) {
    return { question: 'colours', title: 'Colour families', summary: `${ds.colors.length} colour families.`, items: ds.colors.map((f) => item(f.name, `${f.role} · base ${f.base}`, { swatch: f.base })), method, caveats: [] }
  }
  if (hasPhrase(q, ['spacing', 'space scale', 'spacing scale', 'gaps', 'padding scale'])) {
    return { question: 'spacing', title: 'Spacing scale', summary: `${ds.spacing.length} steps from ${Math.min(...ds.spacing.map((s) => s.value))}px to ${Math.max(...ds.spacing.map((s) => s.value))}px.`, items: ds.spacing.map((s) => item(`spacing.${s.name}`, `${s.value}px`)), method, caveats: [] }
  }
  if (hasPhrase(q, ['radius', 'radii', 'corners', 'rounding'])) {
    return { question: 'radius', title: 'Corner radius', summary: `${ds.radius.length} radius tokens.`, items: ds.radius.map((r) => item(`radius.${r.id}`, `${r.value}px · ${r.name}`)), method, caveats: [] }
  }
  if (hasPhrase(q, ['shadow', 'shadows', 'elevation'])) {
    return { question: 'shadows', title: 'Shadows', summary: `${ds.shadows.length} elevation steps.`, items: ds.shadows.map((s) => item(`shadow.${s.id}`, s.value)), method, caveats: [] }
  }
  if (hasPhrase(q, ['typography', 'type scale', 'fonts', 'font', 'type styles', 'text styles', 'font sizes'])) {
    const t = ds.typography
    return { question: 'typography', title: 'Typography', summary: `${t.heading.family} for headings, ${t.body.family} for body text, ${t.mono.family} for code. Base ${t.baseSize}px, ratio ${t.scaleRatio}.`, items: t.styles.map((s) => item(s.name, `${s.fontSize}px / ${s.lineHeight} · weight ${s.fontWeight} · ${s.font}`)), method, caveats: [] }
  }
  if (hasPhrase(q, ['themes', 'theme', 'dark mode', 'light mode'])) {
    return { question: 'themes', title: 'Themes', summary: `${ds.themes.length} theme${ds.themes.length === 1 ? '' : 's'}; ${ds.themes.find((t) => t.id === ds.activeThemeId)?.name ?? ''} is active.`, items: ds.themes.map((t) => item(t.name, `${t.mode} · ${Object.keys(t.semantic).length} semantic tokens`, { href: '#/themes' })), method, caveats: [] }
  }
  if (hasPhrase(q, ['contrast', 'accessible', 'accessibility', 'wcag', 'a11y'])) {
    const r = auditAccessibility(ds)
    const fails = r.themes.flatMap((t) => t.checks.filter((c) => c.status !== 'pass').map((c) => ({ t, c })))
    return { question: 'contrast', title: 'Contrast of the system', summary: `${r.counts.pass} checks pass, ${r.counts.warn} warn and ${r.counts.fail} fail against WCAG ${r.target.toUpperCase()}.`, items: fails.slice(0, 15).map(({ t, c }) => item(`${t.themeName}: ${c.label}`, `${c.ratio ?? '—'}:1, needs ${c.required}:1 · ${c.status}`, { href: '#/accessibility' })), method: 'The accessibility audit of the system\'s colour pairs.', caveats: ['Checks the system\'s token pairs, not the product code.'] }
  }
  if (hasPhrase(q, ['how many tokens', 'token count', 'tokens', 'all tokens'])) {
    const byCat = new Map<string, number>()
    for (const e of index) byCat.set(e.category, (byCat.get(e.category) ?? 0) + 1)
    return { question: 'tokens', title: 'Tokens', summary: `${index.length} tokens in the ${theme.name} theme.`, items: [...byCat].map(([k, n]) => item(k, `${n} tokens`, { href: '#/tokens' })), method, caveats: [] }
  }
  if (hasPhrase(q, ['components', 'component list', 'what components'])) {
    const cat = componentCatalog()
    return { question: 'components', title: 'Components', summary: `${cat.length} design system components and ${ctx.library.length} saved component${ctx.library.length === 1 ? '' : 's'}.`, items: [...cat.map((c) => item(c.name, `${c.category} · ${c.variants.length} variants`, { href: `#/components?c=${c.id}` })), ...ctx.library.map((d) => item(d.name, `Saved · ${d.variants.length} variants`, { href: `#/cg-builder?id=${d.id}` }))].slice(0, 40), method, caveats: [] }
  }
  return null
}
