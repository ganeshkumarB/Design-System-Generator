import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { addCustomToken, setTokenValue } from '../../engine/tokenEdits'
import { ChangeLog, MAX_RECORDS, MAX_SNAPSHOTS, changeReportJson, changeReportMarkdown, changeStats, diffSystems, memoryChangeLog, summarizeChanges } from '../history/changeTracker'
import { snapshotFromSystem } from '../sync/diffEngine'
import type { ChangeRecord } from '../types/figma.types'

const ds = createExampleSystem()

describe('diffSystems', () => {
  it('records a shade change with previous and next, and semantic changes per theme', () => {
    const next = setTokenValue(ds, { kind: 'shade', familyId: 'primary', shade: '500' }, '#123456', 'light')
    const recs = diffSystems(ds, next, 'local-edit', 'Edited in the app')
    expect(recs).toHaveLength(1)
    expect(recs[0]).toMatchObject({ path: 'color.primary.500', previous: ds.colors[0].scale['500'], next: '#123456', source: 'local-edit', action: 'Edited in the app', systemId: ds.id })
    expect(recs[0].id).toMatch(/^chg_/)
    const dark = setTokenValue(ds, { kind: 'semantic', name: 'text.primary' }, 'primary.50', 'dark')
    const semantic = diffSystems(ds, dark, 'quick-fix', 'Contrast fix')
    expect(semantic.map((r) => r.path)).toEqual(['color.text.primary@dark'])
    const added = diffSystems(ds, addCustomToken(ds, { name: 'brand.hero', value: '#ff00aa', type: 'color', category: 'Colors' }), 'import', 'Imported')
    expect(added[0]).toMatchObject({ path: 'brand.hero', previous: null, next: '#ff00aa' })
    expect(diffSystems(ds, ds, 'local-edit', 'noop')).toEqual([])
  })
})

describe('reports', () => {
  const recs: ChangeRecord[] = [
    { id: 'c1', at: '2026-03-01T10:00:00.000Z', systemId: ds.id, path: 'color.primary.500', previous: '#111111', next: '#222222', source: 'local-edit', action: 'Edited' },
    { id: 'c2', at: '2026-03-02T10:00:00.000Z', systemId: ds.id, path: 'brand.hero', previous: null, next: '#ff00aa', source: 'import', action: 'Imported tokens.json' },
  ]
  it('summarises and renders markdown and json', () => {
    expect(summarizeChanges(recs)).toBe('2 changes · 1 modified, 1 added · 2 sources · 2 groups')
    expect(summarizeChanges([])).toBe('No changes recorded')
    expect(changeStats(recs)).toMatchObject({ total: 2, modified: 1, added: 1, removed: 0, bySource: { 'local-edit': 1, import: 1 }, first: recs[0].at, last: recs[1].at })
    const md = changeReportMarkdown(recs, 'Northstar')
    expect(md).toContain('# Northstar · token changes')
    expect(md).toContain('## 2026-03-02')
    expect(md).toContain('| `color.primary.500` | `#111111` | `#222222` | local-edit | Edited |')
    expect(md.indexOf('## 2026-03-02')).toBeLessThan(md.indexOf('## 2026-03-01'))
    const json = JSON.parse(changeReportJson(recs))
    expect(json.$format).toBe('dsg-change-report')
    expect(json.records).toHaveLength(2)
    expect(json.summary.total).toBe(2)
  })
})

describe('ChangeLog', () => {
  const rec = (i: number, systemId = 'sys'): ChangeRecord => ({ id: `c${i}`, at: new Date(i * 1000).toISOString(), systemId, path: `spacing.${i}`, previous: '1px', next: '2px', source: 'local-edit', action: 'x' })
  it('falls back to memory in node and caps records per system', () => {
    expect(typeof localStorage).toBe('undefined')
    const log = new ChangeLog()
    log.append([rec(1), rec(2), rec(3, 'other')])
    expect(log.load('sys').map((r) => r.id)).toEqual(['c1', 'c2'])
    expect(log.load('other')).toHaveLength(1)
    log.append(Array.from({ length: MAX_RECORDS + 10 }, (_, i) => rec(i + 10)))
    expect(log.load('sys')).toHaveLength(MAX_RECORDS)
    expect(log.load('sys')[MAX_RECORDS - 1].id).toBe(`c${MAX_RECORDS + 19}`)
    log.clear('sys')
    expect(log.load('sys')).toEqual([])
    expect(log.load('other')).toHaveLength(1)
  })
  it('stores, replaces, caps and deletes snapshots', () => {
    const log = memoryChangeLog()
    const s1 = snapshotFromSystem(ds, 'One')
    log.saveSnapshot(s1)
    log.saveSnapshot({ ...s1, name: 'One renamed' })
    expect(log.snapshots(ds.id)).toHaveLength(1)
    expect(log.getSnapshot(s1.id)!.name).toBe('One renamed')
    for (let i = 0; i < MAX_SNAPSHOTS + 3; i++) log.saveSnapshot({ ...s1, id: `s${i}`, name: `S${i}` })
    expect(log.snapshots(ds.id)).toHaveLength(MAX_SNAPSHOTS)
    expect(log.getSnapshot(s1.id)).toBeUndefined()
    log.deleteSnapshot('s5')
    expect(log.snapshots(ds.id)).toHaveLength(MAX_SNAPSHOTS - 1)
    expect(log.getSnapshot('s5')).toBeUndefined()
  })
  it('uses the store it is given and survives a broken store', () => {
    const m = new Map<string, string>()
    const log = new ChangeLog({ get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v) } })
    log.append([rec(1)])
    expect(m.has('dsg.figma.changes.v1')).toBe(true)
    const broken = new ChangeLog({ get: () => { throw new Error('nope') }, set: () => { throw new Error('nope') } })
    broken.append([rec(1)])
    expect(broken.load('sys')).toHaveLength(1)
  })
})
