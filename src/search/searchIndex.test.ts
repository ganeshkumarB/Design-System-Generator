import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../engine/generator'
import { buildTokenIndex } from '../engine/tokenModel'
import { componentCatalog } from '../engine/componentCatalog'
import { effectiveGuidelines } from '../engine/guidelines'
import { NAV_GROUPS, NAV_ITEMS } from '../components/layout/navigation'
import { SYSTEM_TEMPLATES } from '../templates/systemTemplates'
import type { ComponentDefinition } from '../component-generator/types/component.types'
import type { DesignSystem } from '../types/designSystem'
import { DEFAULT_LIMIT_PER_KIND, KIND_LABEL, KIND_ORDER, buildSearchIndex, search, type SearchItem, type SearchKind } from './searchIndex'

const active = createExampleSystem()
const activeTheme = active.themes.find((t) => t.id === active.activeThemeId) ?? active.themes[0]

const project = (id: string, name: string, meta: DesignSystem['meta']): DesignSystem => ({ ...createExampleSystem(), id, name, meta })
const older = project('ds_older', 'Harbor Banking', { lastOpenedAt: '2026-01-05T10:00:00.000Z' })
const newer = project('ds_newer', 'Meadow Health', { lastOpenedAt: '2026-03-01T10:00:00.000Z' })
const archived = project('ds_archived', 'Quartz Retail', { lastOpenedAt: '2026-04-01T10:00:00.000Z', archivedAt: '2026-04-02T10:00:00.000Z' })

// Only the fields the index reads matter here; the node tree is irrelevant to search
const custom = { id: 'cmp_1', name: 'Pricing Tile', slug: 'pricing-tile', category: 'data-display', description: 'Plan summary with a call to action', tags: ['billing'] } as unknown as ComponentDefinition

const index = buildSearchIndex({ systems: [active, older, newer, archived], active, activeTheme, customComponents: [custom], templates: SYSTEM_TEMPLATES })
const byId = (id: string) => index.find((i) => i.id === id)
const item = (kind: SearchKind, title: string, extra: Partial<SearchItem> = {}): SearchItem => ({ id: `${kind}:${title}`, kind, title, ...extra })
const titles = (items: SearchItem[], query: string, limit?: number) => search(items, query, limit).flatMap((g) => g.items.map((i) => i.title))

describe('buildSearchIndex', () => {
  it('contains every kind and unique ids', () => {
    expect(new Set(index.map((i) => i.kind))).toEqual(new Set(KIND_ORDER))
    expect(new Set(index.map((i) => i.id)).size).toBe(index.length)
  })

  it('indexes every source in full', () => {
    const count = (kind: SearchKind) => index.filter((i) => i.kind === kind).length
    expect(count('project')).toBe(4)
    expect(count('page')).toBe(NAV_ITEMS.length)
    expect(count('token')).toBe(buildTokenIndex(active, activeTheme).length)
    expect(count('component')).toBe(componentCatalog().length + 1)
    expect(count('template')).toBe(SYSTEM_TEMPLATES.length)
    expect(count('doc')).toBe(effectiveGuidelines(active).length)
    expect(count('setting')).toBe(5)
  })

  it('describes projects with name, state and primary colour', () => {
    expect(byId('project:ds_newer')).toMatchObject({ title: 'Meadow Health', subtitle: 'Project', projectId: 'ds_newer', swatch: newer.input.primaryColor })
    expect(byId('project:ds_archived')).toMatchObject({ subtitle: 'Project · Archived', archived: true })
    expect(byId('project:ds_newer')?.href).toBeUndefined()
  })

  it('links pages by route id with the group in the subtitle', () => {
    // Derived from the navigation, which is the source of truth and changes as pages are added
    for (const g of NAV_GROUPS) {
      for (const p of g.items) expect(byId(`page:${p.id}`)).toMatchObject({ title: p.label, href: `#/${p.id}`, subtitle: `${g.label} · ${p.description}` })
    }
  })

  it('deep-links tokens by encoded path and carries value, tier, css variable and swatch', () => {
    const shade = byId('token:color.primary.500')
    expect(shade).toMatchObject({ title: 'color.primary.500', href: '#/tokens?t=color.primary.500', keywords: '--color-primary-500' })
    expect(shade?.swatch).toMatch(/^#[0-9a-f]{6}$/i)
    expect(shade?.subtitle).toBe(`${shade?.swatch} · primitive · Colors`)
    for (const t of index.filter((i) => i.kind === 'token')) expect(t.href).toBe(`#/tokens?t=${encodeURIComponent(t.title)}`)
    expect(byId('token:spacing.4')?.swatch).toBeUndefined()
    expect(byId('token:font.body')?.swatch).toBeUndefined()
  })

  it('links built-in components with the ?c= hash and custom ones to the builder', () => {
    const first = componentCatalog()[0]
    expect(byId(`component:${first.id}`)).toMatchObject({ title: first.name, href: `#/components?c=${first.id}` })
    expect(byId('component:custom:cmp_1')).toMatchObject({ title: 'Pricing Tile', href: '#/cg-builder?id=cmp_1' })
  })

  it('links templates, documentation and settings', () => {
    const tpl = SYSTEM_TEMPLATES[0]
    expect(byId(`template:${tpl.id}`)).toMatchObject({ title: tpl.name, subtitle: tpl.summary, href: `#/templates?t=${tpl.id}` })
    const docs = index.filter((i) => i.kind === 'doc')
    expect(docs.map((d) => d.title)).toEqual(effectiveGuidelines(active).map((g) => g.title))
    for (const d of docs) { expect(d.subtitle).toBe('Documentation'); expect(d.href).toMatch(/^#\/guidelines\?s=/) }
    expect(index.filter((i) => i.kind === 'setting').map((s) => [s.title, s.href])).toEqual([
      ['General settings', '#/settings?s=general'],
      ['Design system settings', '#/settings?s=design-system'],
      ['Export settings', '#/settings?s=export'],
      ['Workspace settings', '#/settings?s=workspace'],
      ['Data and backup', '#/settings?s=data'],
    ])
  })
})

describe('search', () => {
  it('requires every term to match, across title, subtitle and keywords', () => {
    const tokens = search(index, 'primary 500').find((g) => g.kind === 'token')
    expect(tokens?.items[0].title).toBe('color.primary.500')
    for (const t of tokens?.items ?? []) expect(`${t.title} ${t.subtitle} ${t.keywords}`.toLowerCase()).toMatch(/primary/)
    expect(titles(index, 'primary zzzz')).toEqual([])
    // One term in the title, one only in the subtitle, one only in the keywords
    const items = [item('page', 'Token Explorer', { subtitle: 'Developer · Every token', keywords: 'tokens' }), item('page', 'Developer Handoff', { subtitle: 'Specs' })]
    expect(titles(items, 'explorer developer')).toEqual(['Token Explorer'])
    expect(titles(items, 'explorer developer tokens')).toEqual(['Token Explorer'])
    expect(titles(items, 'developer')).toEqual(['Developer Handoff', 'Token Explorer'])
    // CSS variable names live in keywords
    expect(titles(index, '--color-primary-500')).toEqual(['color.primary.500'])
  })

  it('is case-insensitive and ignores surrounding whitespace', () => {
    expect(titles(index, '  TOKEN   explorer ')).toEqual(titles(index, 'token explorer'))
    expect(titles(index, 'COLOR.PRIMARY.500')).toEqual(['color.primary.500'])
  })

  it('ranks exact title, then title prefix, then word start, then substring', () => {
    const items = [
      item('page', 'Subtoken list'),
      item('page', 'Design token audit'),
      item('page', 'Tokens'),
      item('page', 'Token'),
      item('page', 'Reports', { subtitle: 'Covers token usage' }),
      item('page', 'Archive', { keywords: 'subtokens' }),
    ]
    expect(titles(items, 'token')).toEqual(['Token', 'Tokens', 'Design token audit', 'Reports', 'Subtoken list', 'Archive'])
  })

  it('keeps index order between equally ranked matches', () => {
    const items = [item('page', 'Beta colors'), item('page', 'Alpha colors'), item('page', 'Gamma colors')]
    expect(titles(items, 'colors')).toEqual(['Beta colors', 'Alpha colors', 'Gamma colors'])
  })

  it('returns groups in the fixed kind order and omits empty ones', () => {
    const groups = search(index, 'color')
    const kinds = groups.map((g) => g.kind)
    expect(kinds).toEqual(KIND_ORDER.filter((k) => kinds.includes(k)))
    expect(kinds).toContain('page')
    expect(kinds).toContain('token')
    for (const g of groups) expect(g.items.length).toBeGreaterThan(0)
    for (const g of groups) expect(g.label).toBe(KIND_LABEL[g.kind])
    // An exact title match leads its group
    expect(search(index, 'general settings').find((g) => g.kind === 'setting')?.items[0].title).toBe('General settings')
  })

  it('defaults to open projects, most recently opened first, and every page', () => {
    const groups = search(index, '   ')
    expect(groups.map((g) => g.kind)).toEqual(['project', 'page'])
    // The example system has never been opened, so it sorts after the dated ones
    expect(groups[0].items.map((i) => i.title)).toEqual(['Meadow Health', 'Harbor Banking', 'Northstar Analytics'])
    expect(groups[1].items.map((i) => i.title)).toEqual(NAV_ITEMS.map((n) => n.label))
    expect(groups[1].total).toBe(NAV_ITEMS.length)
  })

  it('finds archived projects by name', () => {
    expect(titles(index, '')).not.toContain('Quartz Retail')
    const groups = search(index, 'quartz')
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ kind: 'project', total: 1 })
    expect(groups[0].items[0]).toMatchObject({ projectId: 'ds_archived', subtitle: 'Project · Archived' })
  })

  it('limits each kind and reports the uncut total', () => {
    const tokenCount = index.filter((i) => i.kind === 'token' && i.title.includes('color')).length
    const limited = search(index, 'color', 3)
    for (const g of limited) expect(g.items.length).toBeLessThanOrEqual(3)
    const tokens = limited.find((g) => g.kind === 'token')
    expect(tokens?.items).toHaveLength(3)
    expect(tokens?.total).toBeGreaterThanOrEqual(tokenCount)
    // The limit keeps the best-ranked matches
    expect(tokens?.items.map((i) => i.title)).toEqual(search(index, 'color', 50).find((g) => g.kind === 'token')?.items.slice(0, 3).map((i) => i.title))
    expect(search(index, 'color').find((g) => g.kind === 'token')?.items).toHaveLength(DEFAULT_LIMIT_PER_KIND)
    expect(search(index, '', 2).map((g) => g.items.length)).toEqual([2, 2])
    expect(search(index, 'color', 0)).toEqual([])
  })
})
