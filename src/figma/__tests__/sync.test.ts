import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { setTokenValue } from '../../engine/tokenEdits'
import { defaultExportOptions } from '../export/figmaTokenExporter'
import { exportTokensStudio } from '../export/tokensStudioExporter'
import { parseTokens } from '../import/figmaTokenImporter'
import { diffSnapshots, diffThreeWay, flattenSnapshot, snapshotFromSystem, snapshotFromTokens } from '../sync/diffEngine'
import { defaultResolutions, resolve } from '../sync/conflictResolver'
import { applySync, shadeReferenceFor } from '../sync/syncEngine'
import type { TokenSnapshot } from '../types/figma.types'

const ds = createExampleSystem()

const snap = (tokens: Record<string, string>, themes?: Record<string, Record<string, string>>, name = 'remote'): TokenSnapshot => ({
  id: name, name, source: 'manual', createdAt: '2026-01-01T00:00:00.000Z', systemId: ds.id,
  tokens: Object.fromEntries(Object.entries(tokens).map(([k, v]) => [k, { value: v, type: v.startsWith('#') ? 'color' : 'dimension' }])), themes,
})

describe('snapshots', () => {
  it('snapshots the system with resolved base values and per-theme semantic maps', () => {
    const s = snapshotFromSystem(ds, 'Local')
    expect(s.tokens['color.primary.500'].value).toBe(ds.colors[0].scale['500'])
    expect(s.tokens['spacing.4']).toEqual({ value: '16px', type: 'dimension' })
    expect(s.themes!.light['color.text.primary']).toMatch(/^#/)
    expect(s.themes!.dark['color.text.primary']).not.toBe(s.themes!.light['color.text.primary'])
    const flat = flattenSnapshot(s)
    expect(flat.has('color.text.primary')).toBe(false)
    expect(flat.has('color.text.primary@dark')).toBe(true)
  })
  it('a Tokens Studio export of the same system diffs as unchanged', () => {
    const parsed = parseTokens(exportTokensStudio(ds, { ...defaultExportOptions(ds), categories: ['Colors', 'Spacing', 'Radius', 'Sizing', 'Borders', 'Opacity', 'Z-index', 'Shadows', 'Components'] }).content)
    const remote = snapshotFromTokens(parsed.tokens, 'TS', 'tokens-studio', ds.id)
    expect(remote.themes!.light['color.text.primary']).toBeDefined()
    const diff = diffSnapshots(snapshotFromSystem(ds, 'Local'), remote)
    const changed = diff.entries.filter((e) => e.kind === 'modified' || e.kind === 'conflict')
    expect(changed).toEqual([])
    expect(diff.counts.unchanged).toBeGreaterThan(100)
  })
})

describe('diffSnapshots', () => {
  it('detects added, modified, deleted and renamed', () => {
    const local = snap({ 'spacing.1': '4px', 'spacing.2': '8px', 'spacing.3': '12px', 'radius.md': '8px' })
    const remote = snap({ 'spacing.1': '4px', 'spacing.2': '10px', 'spacing.xs': '12px', 'radius.md': '8px', 'radius.xl': '16px' })
    const diff = diffSnapshots(local, remote)
    const byPath = Object.fromEntries(diff.entries.map((e) => [e.path, e]))
    expect(byPath['spacing.1'].kind).toBe('unchanged')
    expect(byPath['spacing.2']).toMatchObject({ kind: 'modified', local: '8px', remote: '10px' })
    expect(byPath['spacing.xs']).toMatchObject({ kind: 'renamed', renamedFrom: 'spacing.3' })
    expect(byPath['radius.xl']).toMatchObject({ kind: 'added', local: null, remote: '16px' })
    expect(diff.counts).toEqual({ added: 1, modified: 1, deleted: 0, renamed: 1, conflict: 0, unchanged: 2 })
    const del = diffSnapshots(snap({ 'a.b': '1px', 'a.c': '2px' }), snap({ 'a.b': '1px' }))
    expect(del.counts.deleted).toBe(1)
  })
  it('compares theme maps per theme', () => {
    const local = snap({ 'color.text.primary': '#000000' }, { light: { 'color.text.primary': '#000000' }, dark: { 'color.text.primary': '#ffffff' } })
    const remote = snap({ 'color.text.primary': '#000000' }, { light: { 'color.text.primary': '#000000' }, dark: { 'color.text.primary': '#eeeeee' } })
    const diff = diffSnapshots(local, remote)
    expect(diff.entries.find((e) => e.path === 'color.text.primary@dark')!.kind).toBe('modified')
    expect(diff.entries.find((e) => e.path === 'color.text.primary@light')!.kind).toBe('unchanged')
  })
})

describe('diffThreeWay', () => {
  it('marks both-changed as conflict and local-only as unchanged', () => {
    const base = snap({ 'a.x': '1px', 'a.y': '1px', 'a.z': '1px', 'a.w': '1px' })
    const local = snap({ 'a.x': '2px', 'a.y': '1px', 'a.z': '3px', 'a.w': '5px' })
    const remote = snap({ 'a.x': '4px', 'a.y': '9px', 'a.z': '1px', 'a.w': '5px', 'a.n': '7px' })
    const diff = diffThreeWay(base, local, remote)
    const k = Object.fromEntries(diff.entries.map((e) => [e.path, e.kind]))
    expect(k).toEqual({ 'a.x': 'conflict', 'a.y': 'modified', 'a.z': 'unchanged', 'a.w': 'unchanged', 'a.n': 'added' })
    expect(diff.counts.conflict).toBe(1)
  })
})

describe('conflictResolver', () => {
  it('defaults by kind and reduces to writes', () => {
    const diff = diffSnapshots(snap({ 'a.x': '1px', 'a.y': '1px', 'a.z': '1px' }), snap({ 'a.x': '2px', 'a.z': '1px', 'a.n': '3px' }))
    const res = defaultResolutions(diff)
    expect(res['a.x'].choice).toBe('accept-local')
    expect(res['a.y'].choice).toBe('ignore')
    expect(res['a.n'].choice).toBe('accept-remote')
    expect(res['a.z']).toBeUndefined()
    const out = resolve(diff, res)
    expect(out.toApply).toEqual([{ path: 'a.n', value: '3px' }])
    expect(out.ignored).toEqual(['a.y'])
    const manual = resolve(diff, { ...res, 'a.x': { choice: 'manual' }, 'a.y': { choice: 'manual', manualValue: '6px' } })
    expect(manual.manual).toEqual(['a.x'])
    expect(manual.toApply).toEqual(expect.arrayContaining([{ path: 'a.y', value: '6px' }, { path: 'a.n', value: '3px' }]))
  })
})

describe('applySync', () => {
  it('changes only accepted paths and records changes', () => {
    const local = snapshotFromSystem(ds, 'Local')
    const remote: TokenSnapshot = { ...local, id: 'r', name: 'Remote', tokens: { ...local.tokens, 'spacing.4': { value: '20px', type: 'dimension' }, 'radius.md': { value: '10px', type: 'dimension' }, 'color.primary.500': { value: '#abcdef', type: 'color' } }, themes: { ...local.themes!, dark: { ...local.themes!.dark, 'color.text.primary': ds.colors[0].scale['100'] } } }
    const diff = diffSnapshots(local, remote)
    expect(diff.counts.modified).toBe(4)
    const { ds: next, changes, applied, skipped } = applySync(ds, diff, { 'spacing.4': { choice: 'accept-remote' }, 'radius.md': { choice: 'accept-local' }, 'color.text.primary@dark': { choice: 'accept-remote' } })
    expect(applied).toBe(2)
    expect(skipped).toBe(0)
    expect(next.spacing.find((s) => s.name === '4')!.value).toBe(20)
    expect(next.radius.find((r) => r.id === 'md')!.value).toBe(8)
    expect(next.colors[0].scale['500']).toBe(ds.colors[0].scale['500'])
    expect(next.themes.find((t) => t.id === 'dark')!.semantic['text.primary']).toBe('primary.100')
    expect(changes.map((c) => [c.path, c.source])).toEqual([['spacing.4', 'sync'], ['color.text.primary@dark', 'sync']])
    expect(shadeReferenceFor(ds, '#000001')).toBeNull()
  })
  it('skips paths that do not exist', () => {
    const diff = diffSnapshots(snap({}), snap({ 'nope.x': '1px' }))
    const out = applySync(ds, diff, defaultResolutions(diff))
    expect(out.applied).toBe(0)
    expect(out.skipped).toBe(1)
    expect(out.ds).toBe(ds)
  })
  it('restores a snapshot taken before an edit', () => {
    const before = snapshotFromSystem(ds, 'Before')
    const edited = setTokenValue(ds, { kind: 'spacing', id: ds.spacing[0].id }, '99px', 'light')
    const diff = diffSnapshots(snapshotFromSystem(edited, 'Now'), before)
    const res = Object.fromEntries(diff.entries.filter((e) => e.kind !== 'unchanged').map((e) => [e.path, { choice: 'accept-remote' as const }]))
    const { ds: restored, applied } = applySync(edited, diff, res)
    expect(applied).toBe(1)
    expect(restored.spacing[0].value).toBe(ds.spacing[0].value)
  })
})
