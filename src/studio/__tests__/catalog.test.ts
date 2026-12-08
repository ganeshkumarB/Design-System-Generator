import { describe as suite, expect, it } from 'vitest'
import { CATALOG, CATALOG_CATEGORIES, describe, matchesQuery, normaliseSelection, sortEntries } from '../catalog'
import { findComponent } from '../../components/ui-library'
import { NAV_GROUPS, DISABLED_GROUPS } from '../../components/layout/navigation'
import { ROUTE_IDS } from '../../hooks/useHashRoute'
import { WORKFLOW } from '../../components/layout/workflow'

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
})

suite('studio navigation', () => {
  it('shows the nine Studio areas and keeps every route reachable', () => {
    expect(NAV_GROUPS.map((g) => g.label)).toEqual(['Home', 'Studio', 'Foundations', 'Tokens', 'Components', 'Themes', 'Playground', 'Documentation', 'Export'])
    const listed = new Set([...NAV_GROUPS, ...DISABLED_GROUPS].flatMap((g) => g.items.map((i) => i.id)))
    for (const r of ROUTE_IDS) if (r !== 'analysis') expect(listed.has(r), r).toBe(true)
  })

  it('puts every workflow route on a real route', () => {
    for (const s of WORKFLOW) for (const r of s.routes) expect(ROUTE_IDS).toContain(r)
  })
})
