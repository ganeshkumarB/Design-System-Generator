import { describe, expect, it } from 'vitest'
import { scanFiles } from '../../codebase/engine'
import { buildSystemFromScan } from '../../codebase/importSystem'
import { IMPORT_FIXTURE } from '../../codebase/__tests__/importFixture'
import { cssVariables, flattenTokens, getTheme, toVarName } from '../resolve'
import { editedSlots, findImported, markReady, replaceComponent, resetToDetected, revertReplacement, setSlot, slotValue } from '../importedComponents'
import type { ComponentReplacement } from '../../types/designSystem'

const scan = (await scanFiles(IMPORT_FIXTURE, { source: { kind: 'sample', label: 'acme-billing' } })).result
const { system: ds } = buildSystemFromScan(scan, { now: '2026-12-04T00:00:00.000Z' })
const table = ds.components!.find((c) => c.name === 'InvoiceTable')!
const button = ds.components!.find((c) => c.name === 'Button')!
const bg = (c: typeof table) => c.slots.find((s) => s.key === 'background') ?? c.slots[0]

const REPLACEMENT: ComponentReplacement = { kind: 'system', ref: 'other:data-table', name: 'DataTable', from: 'Other system', catalogType: 'table', propMap: { rows: 'data' }, at: '2026-12-04T00:00:00.000Z' }

describe('imported component edits', () => {
  it('a slot edit reaches the CSS and JSON exports', () => {
    const slot = bg(button)
    const next = setSlot(ds, button.id, slot.key, '#ff0000')
    expect(cssVariables(next, getTheme(next))[`--ds-${toVarName(slot.token)}`]).toBe('#ff0000')
    expect(flattenTokens(next, getTheme(next)).find((t) => t.path === slot.token)?.resolved).toBe('#ff0000')
    expect(editedSlots(next, findImported(next, button.id)!)).toEqual([slot.key])
    const reset = resetToDetected(next, button.id, slot.key)
    expect(slotValue(reset, slot.token)).toBe(slot.detected)
    expect(editedSlots(reset, findImported(reset, button.id)!)).toEqual([])
  })

  it('replace overwrites the slot tokens and records the original', () => {
    expect(table.slots.length).toBeGreaterThan(0)
    const slot = bg(table)
    const next = replaceComponent(ds, table.id, REPLACEMENT, { [slot.key]: '#123456' })
    const c = findImported(next, table.id)!
    expect(c.status).toBe('replaced')
    expect(c.replacement).toEqual(REPLACEMENT)
    expect(c.replacedFrom).toMatchObject({ name: 'InvoiceTable', status: 'review' })
    expect(slotValue(next, slot.token)).toBe('#123456')
    // the original component is untouched in the source system
    expect(findImported(ds, table.id)!.status).toBe('review')
  })

  it('undo brings back the component, its status and its token values', () => {
    const slot = bg(table)
    const edited = setSlot(ds, table.id, slot.key, '#abcdef')
    const replaced = replaceComponent(edited, table.id, REPLACEMENT, { [slot.key]: '#123456' })
    const undone = revertReplacement(replaced, table.id)
    expect(findImported(undone, table.id)).toEqual(findImported(edited, table.id))
    expect(slotValue(undone, slot.token)).toBe('#abcdef')
    expect(undone.componentTokens).toEqual(edited.componentTokens)
  })

  it('replacing twice still undoes to the original import', () => {
    const slot = bg(table)
    const once = replaceComponent(ds, table.id, REPLACEMENT, { [slot.key]: '#111111' })
    const twice = replaceComponent(once, table.id, { ...REPLACEMENT, name: 'Grid' }, { [slot.key]: '#222222' })
    expect(findImported(twice, table.id)!.replacement!.name).toBe('Grid')
    const undone = revertReplacement(twice, table.id)
    expect(findImported(undone, table.id)).toEqual(table)
    expect(undone.componentTokens).toEqual(ds.componentTokens)
  })

  it('undo on a component that was never replaced changes nothing', () => {
    expect(revertReplacement(ds, button.id)).toBe(ds)
    expect(findImported(markReady(ds, table.id), table.id)!.status).toBe('ready')
  })
})

describe('component tokens in the W3C JSON export', () => {
  it('a slot edit reaches the W3C tree, resolved, with its source token kept', async () => {
    const { tokensJson } = await import('../exporters')
    const slot = button.slots.find((s) => s.key === 'radius')!
    const next = setSlot(ds, button.id, 'radius', '{radius.lg}')
    const tree = tokensJson(next) as { component: Record<string, Record<string, { $value: string; $extensions?: Record<string, string> }>> }
    const node = tree.component[button.id][slot.key]
    expect(node.$value).toBe(`${next.radius.find((r) => r.id === 'lg')!.value}px`)
    expect(node.$extensions?.['com.dsg.token']).toBe('radius.lg')
  })
})
