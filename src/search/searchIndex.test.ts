import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../engine/generator'
import { buildTokenIndex } from '../engine/tokenModel'
import { componentCatalog } from '../engine/componentCatalog'
import { effectiveGuidelines } from '../engine/guidelines'
import { NAV_GROUPS, NAV_ITEMS } from '../components/layout/navigation'
import { SYSTEM_TEMPLATES } from '../templates/systemTemplates'
import type { ComponentDefinition } from '../component-generator/types/component.types'
import type { DesignSystem } from '../types/designSystem'
import { DEFAULT_LIMIT_PER_KIND, FILTERED_LIMIT_PER_KIND, KIND_LABEL, KIND_ORDER, buildSearchIndex, search, type SearchItem, type SearchKind } from './searchIndex'
import { MAX_RECENT, resolvePins, toggledFavorite, withRecent, type Pin } from './pins'
import type { ScanResult, ScannedComponent } from '../codebase/types'

const scanned = (over: Partial<ScannedComponent> & { name: string; file: string }): ScannedComponent => ({
  id: `${over.file}#${over.name}`, line: 4, kind: 'function', exported: true, exportName: over.name, module: 'billing',
  props: [], variants: [], dependencies: [], externalDependencies: [], styleFiles: [], tokenRefs: [], usages: [], usageCount: 0, modules: [], hooks: [], elements: {}, loc: 10, fingerprint: 'x', status: 'analyzed', notes: [], ...over,
})
const scan: ScanResult = {
  $format: 'dsg-scan', version: 1, id: 's', createdAt: '2026-12-03T00:00:00.000Z', source: { kind: 'sample', label: 'acme' },
  stats: { files: 2, parsedFiles: 2, skippedFiles: 0, components: 2, exportedComponents: 2, usages: 3, modules: 1, duplicateGroups: 0, unused: 0, cachedFiles: 0, durationMs: 0 },
  files: [{ path: 'src/billing/InvoiceRow.tsx', hash: 'a', language: 'tsx', bytes: 10, parsed: true }, { path: 'src/billing/PayButton.tsx', hash: 'b', language: 'tsx', bytes: 10, parsed: true }] as ScanResult['files'],
  components: [
    scanned({ name: 'InvoiceRow', file: 'src/billing/InvoiceRow.tsx', usageCount: 3 }),
    scanned({ name: 'PayButton', file: 'src/billing/PayButton.tsx', variants: [{ prop: 'tone', values: ['brand', 'quiet'], source: 'union-type' }], props: [{ name: 'tone' } as ScannedComponent['props'][number]] }),
  ],
  modules: [{ id: 'billing', name: 'Billing', path: 'src/billing', kind: 'feature', files: 2, components: ['src/billing/InvoiceRow.tsx#InvoiceRow', 'src/billing/PayButton.tsx#PayButton'], uses: [] }] as unknown as ScanResult['modules'],
  duplicates: [], unused: [], a11y: [], unsupported: [], warnings: [],
}
const gallery = [{ id: 'btn-glass', name: 'Glass button', category: 'Buttons', description: 'Translucent fill' }, { id: 'card-glass', name: 'Glass card', category: 'Cards', description: 'Translucent surface' }]
const componentTemplates = [{ id: 'tpl-badge', name: 'Badge', category: 'Data display', description: 'Status label' }]

const active = createExampleSystem()
const activeTheme = active.themes.find((t) => t.id === active.activeThemeId) ?? active.themes[0]

const project = (id: string, name: string, meta: DesignSystem['meta']): DesignSystem => ({ ...createExampleSystem(), id, name, meta })
const older = project('ds_older', 'Harbor Banking', { lastOpenedAt: '2026-01-05T10:00:00.000Z' })
const newer = project('ds_newer', 'Meadow Health', { lastOpenedAt: '2026-03-01T10:00:00.000Z' })
const archived = project('ds_archived', 'Quartz Retail', { lastOpenedAt: '2026-04-01T10:00:00.000Z', archivedAt: '2026-04-02T10:00:00.000Z' })

// Only the fields the index reads matter here; the node tree is irrelevant to search
const custom = { id: 'cmp_1', name: 'Pricing Tile', slug: 'pricing-tile', category: 'data-display', description: 'Plan summary with a call to action', tags: ['billing'] } as unknown as ComponentDefinition

const index = buildSearchIndex({ systems: [active, older, newer, archived], active, activeTheme, customComponents: [custom], templates: SYSTEM_TEMPLATES, scan, gallery, componentTemplates })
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

describe('codebase, styles and variants', () => {
  const found = (query: string, options?: Parameters<typeof search>[2]) => search(index, query, options).flatMap((g) => g.items.map((i) => i.id))

  it('indexes scanned components, modules, files and their variants', () => {
    expect(byId('codebase:src/billing/PayButton.tsx#PayButton')?.href).toBe('#/cb-inventory?c=src%2Fbilling%2FPayButton.tsx%23PayButton')
    expect(byId('module:billing')?.href).toBe('#/cb-modules?m=billing')
    expect(byId('file:src/billing/InvoiceRow.tsx')).toBeDefined()
    expect(byId('variant:codebase:src/billing/PayButton.tsx#PayButton:tone:quiet')?.title).toBe('PayButton · quiet')
  })

  it('finds a component by name, file path or module', () => {
    expect(found('paybutton')).toContain('codebase:src/billing/PayButton.tsx#PayButton')
    expect(found('billing/invoicerow')).toEqual(expect.arrayContaining(['codebase:src/billing/InvoiceRow.tsx#InvoiceRow', 'file:src/billing/InvoiceRow.tsx']))
    expect(found('billing', { kinds: ['module'] })).toEqual(['module:billing'])
  })

  it('leaves codebase kinds out when nothing has been scanned', () => {
    const bare = buildSearchIndex({ systems: [active], active, activeTheme, customComponents: [], templates: [] })
    expect(bare.some((i) => i.kind === 'codebase' || i.kind === 'module' || i.kind === 'file' || i.kind === 'style')).toBe(false)
    expect(bare.some((i) => i.kind === 'variant')).toBe(true)
  })

  it('filters by category and by style family', () => {
    expect(found('glass', { kinds: ['style'] })).toEqual(['style:gallery:btn-glass', 'style:gallery:card-glass'])
    expect(found('glass', { kinds: ['style'], style: 'Cards' })).toEqual(['style:gallery:card-glass'])
    expect(found('', { kinds: ['style'] })).toEqual(['style:gallery:btn-glass', 'style:gallery:card-glass', 'style:template:tpl-badge'])
    expect(found('glass', { kinds: ['token'] })).toEqual([])
  })

  it('shows more per kind once a filter narrows the search', () => {
    const many = Array.from({ length: FILTERED_LIMIT_PER_KIND + 5 }, (_, i) => item('file', `src/file${i}.tsx`))
    expect(search(many, 'file')[0].items).toHaveLength(DEFAULT_LIMIT_PER_KIND)
    expect(search(many, 'file', { kinds: ['file'] })[0].items).toHaveLength(FILTERED_LIMIT_PER_KIND)
  })
})

describe('recents and favourites', () => {
  const a = item('page', 'Tokens', { href: '#/tokens' })
  const b = item('codebase', 'PayButton', { href: '#/cb-inventory' })

  it('keeps recents newest first, without repeats, up to the cap', () => {
    let list: Pin[] = withRecent(withRecent(withRecent([], a), b), a)
    expect(list.map((p) => p.id)).toEqual([a.id, b.id])
    for (let i = 0; i < MAX_RECENT + 3; i++) list = withRecent(list, item('page', `P${i}`))
    expect(list).toHaveLength(MAX_RECENT)
  })

  it('toggles a favourite on and off', () => {
    const on = toggledFavorite([], a)
    expect(on.map((p) => p.id)).toEqual([a.id])
    expect(toggledFavorite(on, a)).toEqual([])
  })

  it('hides pins that no longer exist, unless their data is still loading', () => {
    const live = new Map([[a.id, a]])
    expect(resolvePins([a, b], live, () => false)).toEqual([a])
    expect(resolvePins([a, b], live, (p) => p.kind === 'codebase').map((p) => p.id)).toEqual([a.id, b.id])
  })
})
