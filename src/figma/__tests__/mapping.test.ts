import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { COMPONENTS } from '../../components/ui-library/registry'
import type { ComponentDefinition } from '../../component-generator/types/component.types'
import { moveToCollection, planVariables, renameVariable, setStatus } from '../mapping/variableMapper'
import { mapComponents } from '../mapping/componentMapper'

const ds = createExampleSystem()

describe('planVariables', () => {
  const plan = planVariables(ds)
  it('has three collections with the right modes', () => {
    expect(plan.collections.map((c) => c.name)).toEqual(['Primitives', 'Semantic', 'Components'])
    expect(plan.collections[0].modes).toEqual(['Value'])
    expect(plan.collections[1].modes).toEqual(ds.themes.map((t) => t.name))
    for (const c of plan.collections) expect(c.variableIds.length).toBeGreaterThan(0)
    expect(plan.variables.length).toBe(plan.collections.reduce((n, c) => n + c.variableIds.length, 0))
  })
  it('semantic variables alias primitives and carry a value per theme', () => {
    const v = plan.variables.find((x) => x.sourcePath === 'color.text.primary')!
    expect(v.collection).toBe('Semantic')
    expect(v.type).toBe('COLOR')
    expect(v.status).toBe('alias')
    expect(v.aliasOf).toMatch(/^var:color\.neutral\.\d+$/)
    expect(Object.keys(v.modes)).toEqual(['Light', 'Dark'])
    expect(v.modes.Light).not.toBe(v.modes.Dark)
    expect(plan.variables.some((x) => x.id === v.aliasOf)).toBe(true)
    const comp = plan.variables.find((x) => x.sourcePath === 'button.radius')!
    expect(comp).toMatchObject({ collection: 'Components', type: 'FLOAT', aliasOf: 'var:radius.md', status: 'alias', modes: { Value: 8 } })
  })
  it('lists shadows and composites as unsupported and converts em to px', () => {
    expect(plan.unsupported.filter((u) => u.path.startsWith('shadow.'))).toHaveLength(ds.shadows.length)
    expect(plan.variables.some((v) => v.sourcePath.startsWith('shadow.'))).toBe(false)
    const ls = plan.variables.find((v) => v.sourcePath === 'text.h1.letter-spacing')!
    expect(ls.type).toBe('FLOAT')
    expect(ls.status).toBe('needs-review')
    expect(ls.note).toMatch(/16px base/)
    expect(plan.variables.find((v) => v.sourcePath === 'font.body')).toMatchObject({ type: 'STRING', modes: { Value: 'Inter' } })
    expect(plan.counts.COLOR).toBe(ds.colors.length * 11 + Object.keys(ds.themes[0].semantic).length + plan.variables.filter((v) => v.collection === 'Components' && v.type === 'COLOR').length)
    expect(plan.counts.BOOLEAN).toBe(0)
  })
  it('names by convention', () => {
    expect(plan.variables.find((v) => v.sourcePath === 'color.primary.500')!.figmaName).toBe('color/primary/500')
    expect(planVariables(ds, 'dot').variables.find((v) => v.sourcePath === 'color.primary.500')!.figmaName).toBe('color.primary.500')
    expect(planVariables(ds, 'kebab').variables.find((v) => v.sourcePath === 'color.primary.500')!.figmaName).toBe('color-primary-500')
  })
  it('edits are immutable', () => {
    const id = 'var:color.primary.500'
    const renamed = renameVariable(plan, id, 'brand/primary/500')
    expect(renamed.variables.find((v) => v.id === id)!.figmaName).toBe('brand/primary/500')
    expect(plan.variables.find((v) => v.id === id)!.figmaName).toBe('color/primary/500')
    const moved = moveToCollection(plan, id, 'Semantic')
    expect(moved.collections[0].variableIds).not.toContain(id)
    expect(moved.collections[1].variableIds).toContain(id)
    expect(Object.keys(moved.variables.find((v) => v.id === id)!.modes)).toEqual(['Light', 'Dark'])
    const fresh = moveToCollection(plan, id, 'Brand')
    expect(fresh.collections).toHaveLength(4)
    expect(setStatus(plan, id, 'manual', 'checked').variables.find((v) => v.id === id)).toMatchObject({ status: 'manual', note: 'checked' })
  })
})

describe('mapComponents', () => {
  const gen: ComponentDefinition = {
    schemaVersion: 1, id: 'gen1', name: 'Stat card', slug: 'stat-card', category: 'cards', description: '', tags: [], favorite: false, createdAt: '', updatedAt: '',
    root: { id: 'r', kind: 'card', content: {}, style: { base: { background: '{color.surface.default}', padding: '{spacing.4}', radius: '{radius.nope}' } }, children: [{ id: 't', kind: 'text', content: { label: 'x' }, style: { base: { typography: 'h3' } } }] },
    variants: [{ id: 'v', name: 'Default', style: { base: { shadow: '{shadow.sm}' } }, states: { hover: { shadow: '{shadow.md}' } } }], defaultVariantId: 'v',
    sizes: [{ id: 'sm', name: 'Small', style: {} }], defaultSizeId: 'sm', states: ['default', 'hover'], props: [], docs: { description: '', usage: '', accessibility: '', examples: '', edited: false },
  }
  const empty: ComponentDefinition = { ...gen, id: 'gen2', name: 'Empty', slug: 'empty', variants: [], states: [], sizes: [] }
  const rows = mapComponents(COMPONENTS, [gen, empty], ds)

  it('maps studio components with variant properties and tokens', () => {
    const btn = rows.find((r) => r.componentId === 'primary-button')!
    expect(btn.figmaName).toBe('Buttons/Primary button')
    expect(btn.variantProperties.Variant).toEqual(['primary', 'secondary', 'tertiary', 'destructive', 'ghost'])
    expect(btn.variantProperties.Size).toEqual(['sm', 'md', 'lg'])
    expect(btn.variantProperties.State).toEqual(btn.states)
    expect(btn.tokenDependencies).toContain('color.interactive.primary')
    expect(btn.status).toBe('mapped')
    expect(btn.origin).toBe('studio')
    expect(rows.filter((r) => r.origin === 'studio').every((r) => r.status === 'mapped')).toBe(true)
  })
  it('maps generated components and flags missing or inconsistent ones', () => {
    const card = rows.find((r) => r.componentId === 'gen1')!
    expect(card.figmaName).toBe('Cards/Stat card')
    expect(card.variantProperties).toEqual({ Variant: ['Default'], Size: ['Small'], State: ['default', 'hover'] })
    expect(card.tokenDependencies).toEqual(expect.arrayContaining(['color.surface.default', 'spacing.4', 'radius.nope', 'shadow.sm', 'shadow.md', 'text.h3.size']))
    expect(card.status).toBe('inconsistent')
    expect(card.issues.some((i) => i.includes('radius.nope'))).toBe(true)
    expect(card.issues.some((i) => i.includes('md'))).toBe(true)
    const e = rows.find((r) => r.componentId === 'gen2')!
    expect(e.status).toBe('missing')
    expect(e.issues).toEqual(expect.arrayContaining(['No variants defined', 'No states defined']))
  })
  it('flags casing that breaks the set and duplicate names', () => {
    const odd = mapComponents(COMPONENTS, [{ ...gen, id: 'g3', name: 'Stat Card Thing', sizes: [] }, { ...gen, id: 'g4', name: 'Primary button', category: 'buttons', sizes: [] }], ds)
    expect(odd.find((r) => r.componentId === 'g3')!.issues.some((i) => i.includes('casing'))).toBe(true)
    expect(odd.filter((r) => r.issues.some((i) => i.includes('Duplicate'))).map((r) => r.componentId)).toEqual(expect.arrayContaining(['primary-button', 'g4']))
  })
})
