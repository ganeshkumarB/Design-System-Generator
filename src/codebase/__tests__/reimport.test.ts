import { describe, expect, it } from 'vitest'
import { scanFiles } from '../engine'
import { buildSystemFromScan } from '../importSystem'
import { applyImport, diffFiles, diffImport, pickIds } from '../reimport'
import { IMPORT_FIXTURE } from './importFixture'
import { findImported, replaceComponent, setSlot, slotValue } from '../../engine/importedComponents'
import type { SourceFile } from '../types'

const source = { kind: 'sample' as const, label: 'acme-billing' }
const scan = (await scanFiles(IMPORT_FIXTURE, { source })).result
const { system: ds } = buildSystemFromScan(scan, { now: '2026-12-04T00:00:00.000Z' })
const button = ds.components!.find((c) => c.name === 'Button')!

/** The fixture a week later: button styles changed, SettingsTabs deleted, a Badge added */
const changed: SourceFile[] = [
  ...IMPORT_FIXTURE.filter((f) => f.path !== 'src/components/SettingsTabs.tsx').map((f) =>
    f.path === 'src/components/button.css' ? { ...f, content: f.content.replace('background-color: var(--color-brand)', 'background-color: #7c3aed').replace('font-size: 14px', 'font-size: 18px') } : f),
  { path: 'src/components/badge.css', content: '.badge { background-color: #dbeafe; color: #1e40af; border-radius: 9999px; padding: 2px 8px; }' },
  { path: 'src/components/Badge.tsx', content: "import './badge.css'\nexport function Badge({ children }: { children: React.ReactNode }) { return <span className=\"badge\">{children}</span> }\n" },
]
const next = (await scanFiles(changed, { source })).result

describe('re-import & compare', () => {
  it('compares files by hash', () => {
    const d = diffFiles([{ name: 'a', hash: '1' }, { name: 'b', hash: '2' }, { name: 'c', hash: '3' }], [{ path: 'a', hash: '1' }, { path: 'b', hash: '9' }, { path: 'd', hash: '4' }])
    expect(d).toEqual({ added: ['d'], removed: ['c'], changed: ['b'], unchanged: 1 })
  })

  it('finds nothing to take when the code has not changed', () => {
    const diff = diffImport(ds, scan)
    expect(diff.changes).toEqual([])
    expect(diff.files).toMatchObject({ added: [], removed: [], changed: [] })
  })

  it('lists new, removed and changed components', () => {
    const diff = diffImport(ds, next)
    expect(diff.files.removed).toContain('src/components/SettingsTabs.tsx')
    expect(diff.files.changed).toContain('src/components/button.css')
    expect(diff.changes.find((c) => c.kind === 'added')?.component.name).toBe('Badge')
    expect(diff.changes.find((c) => c.kind === 'removed')?.component.name).toBe('SettingsTabs')
    const b = diff.changes.find((c) => c.kind === 'changed' && c.component.id === button.id)
    expect(b?.kind === 'changed' && b.slots.map((s) => s.key).sort()).toEqual(['background', 'font-size'])
    // removals start unpicked; new components and untouched value changes start picked
    expect(diff.defaults).not.toContain(`remove:${diff.changes.find((c) => c.kind === 'removed')!.component.id}`)
    expect(diff.defaults).toContain(`slot:${button.id}:background`)
  })

  it('never overwrites a hand-edited slot unless it is picked', () => {
    const edited = setSlot(ds, button.id, 'font-size', '15px')
    const diff = diffImport(edited, next)
    const fs = diff.changes.flatMap((c) => (c.kind === 'changed' ? c.slots : [])).find((s) => s.key === 'font-size' && s.token.includes(button.id))!
    expect(fs).toMatchObject({ edited: true, current: '15px' })
    expect(diff.defaults).not.toContain(fs.id)

    const applied = applyImport(edited, diff, next, diff.defaults)
    expect(slotValue(applied, fs.token)).toBe('15px')
    const bgToken = findImported(applied, button.id)!.slots.find((s) => s.key === 'background')!
    expect(slotValue(applied, bgToken.token)).toBe(bgToken.detected)
    expect(bgToken.detected).not.toBe(button.slots.find((s) => s.key === 'background')!.detected)
    expect(applied.components!.map((c) => c.name)).toContain('Badge')
    expect(applied.components!.map((c) => c.name)).toContain('SettingsTabs')
    expect(applied.origin!.scanId).toBe(next.id)
    // the next compare starts from the new scan
    expect(diffImport(applied, next).files).toMatchObject({ added: [], removed: [], changed: [] })

    const forced = applyImport(edited, diff, next, [...diff.defaults, fs.id])
    expect(slotValue(forced, fs.token)).toBe(fs.now)
  })

  it('removes a component and its tokens only when picked', () => {
    const diff = diffImport(ds, next)
    const rm = diff.changes.find((c) => c.kind === 'removed')!
    const applied = applyImport(ds, diff, next, pickIds(diff))
    expect(applied.components!.some((c) => c.id === rm.component.id)).toBe(false)
    expect(applied.componentTokens.some((t) => t.name.startsWith(`component.${rm.component.id}.`))).toBe(false)
  })

  it('treats a replaced component as edited', () => {
    const replaced = replaceComponent(ds, button.id, { kind: 'library', ref: 'primary-button', name: 'Primary button', from: 'Built-in library', catalogType: 'primary-button', propMap: {}, at: '2026-12-04T00:00:00.000Z' })
    const diff = diffImport(replaced, next)
    const b = diff.changes.find((c) => c.kind === 'changed' && c.component.id === button.id)
    expect(b?.kind === 'changed' && b.slots.every((s) => s.edited)).toBe(true)
  })
})
