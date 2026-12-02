/**
 * Global search index: one flat list of everything a user can jump to, plus a
 * deterministic matcher. Pure data in, pure data out; the palette renders it.
 */
import type { DesignSystem, Theme } from '../types/designSystem'
import type { ComponentDefinition } from '../component-generator/types/component.types'
import type { SystemTemplate } from '../templates/systemTemplates'
import { NAV_GROUPS } from '../components/layout/navigation'
import { buildTokenIndex } from '../engine/tokenModel'
import { componentCatalog } from '../engine/componentCatalog'
import { effectiveGuidelines } from '../engine/guidelines'

export type SearchKind = 'project' | 'page' | 'token' | 'component' | 'template' | 'doc' | 'setting'

export interface SearchItem {
  id: string
  kind: SearchKind
  title: string
  subtitle?: string
  /** Extra matchable text that is never shown */
  keywords?: string
  /** Hash to follow, e.g. `#/tokens?t=color.primary.500` */
  href?: string
  /** Set for projects: selecting one opens the project instead of following an href */
  projectId?: string
  /** Hex colour shown beside colour tokens and projects */
  swatch?: string
  /** Archived projects stay findable by name but are left out of the empty-query defaults */
  archived?: boolean
}

export interface SearchContext {
  systems: DesignSystem[]
  active: DesignSystem
  activeTheme: Theme
  customComponents: ComponentDefinition[]
  templates: SystemTemplate[]
}

export interface SearchGroup {
  kind: SearchKind
  label: string
  items: SearchItem[]
  /** Matches before `limitPerKind` was applied, so the UI can say when a group is cut short */
  total: number
}

export const KIND_ORDER: readonly SearchKind[] = ['project', 'page', 'token', 'component', 'template', 'doc', 'setting']

export const KIND_LABEL: Record<SearchKind, string> = {
  project: 'Projects',
  page: 'Pages',
  token: 'Tokens',
  component: 'Components',
  template: 'Templates',
  doc: 'Documentation',
  setting: 'Settings',
}

/** Applied to typed queries when the caller passes no limit; the empty-query defaults are not cut */
export const DEFAULT_LIMIT_PER_KIND = 8

const SETTINGS: ReadonlyArray<{ id: string; title: string; keywords: string }> = [
  { id: 'general', title: 'General settings', keywords: 'preferences' },
  { id: 'design-system', title: 'Design system settings', keywords: 'preferences project' },
  { id: 'export', title: 'Export settings', keywords: 'preferences code format' },
  { id: 'workspace', title: 'Workspace settings', keywords: 'preferences' },
  { id: 'data', title: 'Data and backup', keywords: 'settings restore import storage' },
]

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

const openedAt = (s: DesignSystem) => (s.meta?.lastOpenedAt ? Date.parse(s.meta.lastOpenedAt) || 0 : 0)

export function buildSearchIndex(ctx: SearchContext): SearchItem[] {
  const out: SearchItem[] = []

  // Most recently opened first, so both the defaults and equally ranked matches lead with current work
  const projects = ctx.systems.map((s, i) => ({ s, i })).sort((a, b) => openedAt(b.s) - openedAt(a.s) || a.i - b.i)
  for (const { s } of projects) {
    const archived = Boolean(s.meta?.archivedAt)
    out.push({ id: `project:${s.id}`, kind: 'project', title: s.name, subtitle: archived ? 'Project · Archived' : 'Project', projectId: s.id, swatch: s.input.primaryColor, archived })
  }

  for (const g of NAV_GROUPS) {
    for (const p of g.items) out.push({ id: `page:${p.id}`, kind: 'page', title: p.label, subtitle: `${g.label} · ${p.description}`, keywords: p.id, href: `#/${p.id}` })
  }

  for (const t of buildTokenIndex(ctx.active, ctx.activeTheme)) {
    out.push({
      id: `token:${t.path}`,
      kind: 'token',
      title: t.path,
      subtitle: `${t.resolved} · ${t.tier} · ${t.category}`,
      keywords: t.cssVar,
      href: `#/tokens?t=${encodeURIComponent(t.path)}`,
      swatch: t.type === 'color' && HEX.test(t.resolved) ? t.resolved : undefined,
    })
  }

  for (const c of componentCatalog()) {
    out.push({ id: `component:${c.id}`, kind: 'component', title: c.name, subtitle: `${c.category} · ${c.description}`, keywords: c.id, href: `#/components?c=${encodeURIComponent(c.id)}` })
  }
  for (const c of ctx.customComponents) {
    out.push({ id: `component:custom:${c.id}`, kind: 'component', title: c.name, subtitle: c.description ? `Custom component · ${c.description}` : 'Custom component', keywords: [c.slug, c.category, ...c.tags].join(' '), href: `#/cg-builder?id=${encodeURIComponent(c.id)}` })
  }

  for (const t of ctx.templates) {
    out.push({ id: `template:${t.id}`, kind: 'template', title: t.name, subtitle: t.summary, keywords: [t.id, ...t.bestFor].join(' '), href: `#/templates?t=${encodeURIComponent(t.id)}` })
  }

  for (const g of effectiveGuidelines(ctx.active)) {
    out.push({ id: `doc:${g.id}`, kind: 'doc', title: g.title, subtitle: 'Documentation', keywords: 'guidelines', href: `#/guidelines?s=${encodeURIComponent(g.id)}` })
  }

  for (const s of SETTINGS) {
    out.push({ id: `setting:${s.id}`, kind: 'setting', title: s.title, subtitle: 'Settings', keywords: s.keywords, href: `#/settings?s=${s.id}` })
  }

  return out
}

/* Ranks, best first. Title beats other fields only as a tie-break inside word-start and substring. */
const EXACT = 0
const PREFIX = 1
const WORD_TITLE = 2
const WORD_OTHER = 3
const SUB_TITLE = 4
const SUB_OTHER = 5
const NONE = 6

interface Haystack { title: string; other: string }

// Lowercasing ~500 items per keystroke is cheap but pointless to repeat; items are immutable once built
const haystacks = new WeakMap<SearchItem, Haystack>()
function haystack(item: SearchItem): Haystack {
  let h = haystacks.get(item)
  if (!h) {
    h = { title: item.title.toLowerCase(), other: `${item.subtitle ?? ''}\n${item.keywords ?? ''}`.toLowerCase() }
    haystacks.set(item, h)
  }
  return h
}

const isWordChar = (c: string) => (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')

/** 0 = starts a word, 1 = inside a word, -1 = absent. `color.primary.500` has three word starts. */
function position(text: string, term: string): -1 | 0 | 1 {
  let at = text.indexOf(term)
  if (at < 0) return -1
  // A term that itself starts with punctuation (`--color`, `#6d28`) cannot start a word; treat its match as one
  if (!isWordChar(term[0])) return 0
  while (at >= 0) {
    if (at === 0 || !isWordChar(text[at - 1])) return 0
    at = text.indexOf(term, at + 1)
  }
  return 1
}

function rank(item: SearchItem, phrase: string, terms: string[]): number {
  const h = haystack(item)
  let worst = EXACT
  for (const term of terms) {
    const inTitle = position(h.title, term)
    const inOther = inTitle === 0 ? -1 : position(h.other, term)
    const r = inTitle === 0 ? WORD_TITLE : inOther === 0 ? WORD_OTHER : inTitle === 1 ? SUB_TITLE : inOther === 1 ? SUB_OTHER : NONE
    if (r === NONE) return NONE
    // Every term must match; the weakest term decides the rank
    if (r > worst) worst = r
  }
  if (h.title === phrase) return EXACT
  if (h.title.startsWith(phrase)) return PREFIX
  return worst
}

function group(items: SearchItem[], limit: number): SearchGroup[] {
  const out: SearchGroup[] = []
  for (const kind of KIND_ORDER) {
    const all = items.filter((i) => i.kind === kind)
    const shown = all.slice(0, limit)
    if (shown.length) out.push({ kind, label: KIND_LABEL[kind], items: shown, total: all.length })
  }
  return out
}

/**
 * Case-insensitive search. Every whitespace-separated term must appear in the title,
 * subtitle or keywords. Order within a kind: exact title, title prefix, word start,
 * substring, then index order. An empty query returns the open projects and the pages.
 */
export function search(items: SearchItem[], query: string, limitPerKind?: number): SearchGroup[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const limit = (fallback: number) => (limitPerKind === undefined ? fallback : Math.max(0, limitPerKind))

  if (terms.length === 0) {
    return group(items.filter((i) => (i.kind === 'project' && !i.archived) || i.kind === 'page'), limit(Infinity))
  }

  const phrase = terms.join(' ')
  const scored: Array<{ item: SearchItem; rank: number; at: number }> = []
  items.forEach((item, at) => {
    const r = rank(item, phrase, terms)
    if (r !== NONE) scored.push({ item, rank: r, at })
  })
  scored.sort((a, b) => a.rank - b.rank || a.at - b.at)
  return group(scored.map((s) => s.item), limit(DEFAULT_LIMIT_PER_KIND))
}
