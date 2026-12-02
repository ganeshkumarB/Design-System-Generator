import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { createComponent, parseComponentJson, serializeComponent, serializeLibrary, templateById, validateComponent } from '../engine'

const ds = createExampleSystem()

describe('componentSerializer', () => {
  it('round-trips a single component', () => {
    const def = templateById('profile-card')!.build()
    const text = serializeComponent(def)
    const envelope = JSON.parse(text)
    expect(envelope.$format).toBe('dsg-component')
    expect(envelope.$formatVersion).toBe(1)
    const result = parseComponentJson(text, [])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.components).toHaveLength(1)
    expect(result.components[0]).toEqual(def)
    expect(result.warnings).toEqual([])
    expect(serializeComponent(result.components[0])).toBe(text)
  })

  it('round-trips a library and uniquifies slugs against existing ones', () => {
    const a = templateById('primary-button')!.build()
    const b = templateById('badge')!.build()
    const text = serializeLibrary([a, b])
    expect(JSON.parse(text).$format).toBe('dsg-component-library')
    const result = parseComponentJson(text, ['action-button'])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.components.map((c) => c.slug)).toEqual(['action-button-2', 'badge'])
    expect(result.warnings[0]).toContain('action-button-2')
    for (const c of result.components) expect(validateComponent(c, ds).valid).toBe(true)
  })

  it('regenerates colliding ids inside one file', () => {
    const a = templateById('badge')!.build()
    const text = serializeLibrary([a, { ...a, slug: 'badge-two' }])
    const result = parseComponentJson(text, [])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.components[0].id).not.toBe(result.components[1].id)
    expect(result.warnings.some((w) => w.includes('Duplicate component id'))).toBe(true)
  })

  it('accepts bare definitions and arrays, migrating missing fields', () => {
    const def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    const legacy = { name: def.name, root: { ...def.root, style: def.root.style!.base }, variants: def.variants, category: 'weird' } as unknown as Record<string, unknown>
    const result = parseComponentJson(JSON.stringify(legacy), [])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const c = result.components[0]
    expect(c.schemaVersion).toBe(1)
    expect(c.slug).toBe('button')
    expect(c.category).toBe('custom')
    expect(c.sizes.length).toBe(1)
    expect(c.defaultVariantId).toBe(def.variants[0].id)
    expect(c.root.style?.base?.background).toBe('{color.interactive.primary}')
    expect(c.states).toContain('default')
    expect(c.docs.edited).toBe(false)
    expect(result.warnings.length).toBeGreaterThan(0)
    const list = parseComponentJson(JSON.stringify([def, def]), [])
    expect(list.ok && list.components.length).toBe(2)
  })

  it('rejects garbage and unusable shapes', () => {
    expect(parseComponentJson('not json', [])).toEqual({ ok: false, error: 'The file is not valid JSON' })
    expect(parseComponentJson('{"hello":1}', []).ok).toBe(false)
    expect(parseComponentJson('[]', []).ok).toBe(false)
    expect(parseComponentJson('{"$format":"dsg-component","component":{"name":"x","root":{"id":"r"},"variants":[{"id":"v","name":"V"}]}}', []).ok).toBe(false)
    expect(parseComponentJson('{"$format":"dsg-component","component":{"name":"x","root":{"id":"r","kind":"box","content":{}},"variants":[]}}', []).ok).toBe(false)
    const noName = parseComponentJson('{"$format":"dsg-component","component":{"root":{"id":"r","kind":"box","content":{}},"variants":[{"id":"v","name":"V"}]}}', [])
    expect(noName.ok).toBe(false)
    if (!noName.ok) expect(noName.error).toContain('name')
  })
})
