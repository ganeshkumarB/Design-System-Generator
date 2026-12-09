import { describe as suite, expect, it } from 'vitest'
import { CATALOG, CATALOG_CATEGORIES, ESSENTIALS_SIZE, describe, matchesQuery, normaliseSelection, selectionDiff, sortEntries, startingSets } from '../catalog'
import { findComponent } from '../../components/ui-library'
import { NAV_GROUPS, NAV_ITEMS, DISABLED_GROUPS } from '../../components/layout/navigation'
import { ROUTE_IDS } from '../../hooks/useHashRoute'
import { SIDEBAR_ITEMS, itemOf, stepFrom } from '../../components/layout/workflow'

suite('component catalog', () => {
  it('offers a full UI component set, each once, in a known category', () => {
    expect(CATALOG).toHaveLength(75)
    expect(new Set(CATALOG.map((c) => c.id)).size).toBe(75)
    const counts = Object.fromEntries(CATALOG_CATEGORIES.map((c) => [c.id, CATALOG.filter((e) => e.category === c.id).length]))
    expect(counts).toEqual({ actions: 5, navigation: 11, inputs: 19, feedback: 10, 'data-display': 15, layout: 6, media: 4, typography: 5 })
  })

  it('points only at library components that exist, and describes every entry', () => {
    for (const e of CATALOG) {
      if (e.libraryId) expect(findComponent(e.libraryId), e.id).toBeDefined()
      expect(describe(e).length, e.id).toBeGreaterThan(0)
    }
  })

  it('sorts alphabetically, by popularity and with not-yet-built entries first for recently added', () => {
    const nav = CATALOG.filter((e) => e.category === 'actions')
    expect(sortEntries(nav, 'alphabetical').map((e) => e.name).slice(0, 3)).toEqual(['Button', 'Button Group', 'Dropdown'])
    expect(sortEntries(nav, 'popular')[0].id).toBe('button')
    const recent = sortEntries(nav, 'recent')
    expect(recent.findIndex((e) => e.libraryId)).toBe(recent.filter((e) => !e.libraryId).length)
  })

  it('matches search on name, keywords and description', () => {
    expect(CATALOG.filter((e) => matchesQuery(e, 'menu')).map((e) => e.id)).toEqual(['dropdown', 'menu', 'command-menu', 'split-button'])
    expect(CATALOG.filter((e) => matchesQuery(e, 'TOGGLE')).map((e) => e.id)).toContain('switch')
    expect(CATALOG.filter((e) => matchesQuery(e, '  '))).toHaveLength(75)
  })

  it('keeps a stored selection to known ids, in catalog order, once each', () => {
    expect(normaliseSelection(['tooltip', 'button', 'gone', 'button'])).toEqual(['button', 'tooltip'])
    expect(normaliseSelection(undefined)).toEqual([])
  })

  it('offers a suggested set only for product types that have one, then essentials, everything and empty', () => {
    expect(startingSets('saas').map((s) => s.id)).toEqual(['suggested', 'essentials', 'all', 'empty'])
    expect(startingSets('fintech').map((s) => s.id)).toEqual(['essentials', 'all', 'empty'])
    expect(startingSets(undefined).map((s) => s.id)).toEqual(['essentials', 'all', 'empty'])
    const [suggested, essentials, all, empty] = startingSets('saas')
    // Every suggested id is a real entry, kept in catalog order, and the summary counts them
    expect(suggested.ids).toEqual(normaliseSelection(suggested.ids))
    expect(suggested.summary).toContain(String(suggested.ids.length))
    expect(essentials.ids).toEqual(CATALOG.slice(0, ESSENTIALS_SIZE).map((c) => c.id))
    expect(all.ids).toHaveLength(75)
    expect(empty.ids).toEqual([])
  })

  it('reports what was added to and removed from a starting set', () => {
    expect(selectionDiff(['button', 'avatar', 'input'], ['input', 'tree-view', 'button'])).toEqual({ added: ['tree-view'], removed: ['avatar'] })
    expect(selectionDiff([], [])).toEqual({ added: [], removed: [] })
  })
})

suite('studio navigation', () => {
  it('groups pages by mode and keeps every route reachable', () => {
    expect(NAV_GROUPS.map((g) => g.label)).toEqual(['Home', 'Generate', 'Refine', 'Ship'])
    const listed = new Set([...NAV_GROUPS, ...DISABLED_GROUPS].flatMap((g) => g.items.map((i) => i.id)))
    for (const r of ROUTE_IDS) if (r !== 'analysis') expect(listed.has(r), r).toBe(true)
  })

  it('has ten sidebar items on real, searchable routes, each route in one item', () => {
    expect(SIDEBAR_ITEMS).toHaveLength(10)
    const searchable = new Set(NAV_ITEMS.map((i) => i.id))
    const seen = new Set<string>()
    for (const item of SIDEBAR_ITEMS) for (const t of item.tabs) {
      expect(ROUTE_IDS).toContain(t.route)
      expect(searchable.has(t.route), t.route).toBe(true)
      expect(seen.has(t.route), t.route).toBe(false)
      seen.add(t.route)
      expect(itemOf(t.route)).toBe(item)
    }
  })

  it('walks Back and Next through every required page, skipping optional ones', () => {
    const path: string[] = ['overview']
    for (let r = stepFrom('overview', 1); r; r = stepFrom(r.route, 1)) path.push(r.route)
    expect(path).toEqual(['overview', 'colors', 'themes', 'typography', 'spacing', 'tokens', 'components', 'cg-gallery', 'accessibility', 'figma-export', 'handoff', 'guidelines'])
    expect(stepFrom('overview', -1)).toBeUndefined()
    expect(stepFrom('playground', 1)?.route).toBe('accessibility')
    expect(stepFrom('playground', -1)?.route).toBe('cg-gallery')
    expect(stepFrom('intelligence', 1)?.route).toBe('figma-export')
    expect(stepFrom('home', 1)).toBeUndefined()
  })
})
