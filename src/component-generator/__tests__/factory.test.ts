import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { addSize, addVariant, createComponent, duplicateComponent, duplicateVariant, generateDocs, pascalName, removeSize, removeVariant, renameComponent, renameVariant, setA11y, setContent, setInteractions, setNodeState, setNodeStyle, setProps, setSizeStyle, setVariantState, setVariantStyle, touch, uniqueSlug, validateComponent, flatten, createNode } from '../engine'

const ds = createExampleSystem()

describe('createComponent', () => {
  it('builds a complete definition with a default variant and five sizes', () => {
    const def = createComponent({ name: 'Save button', category: 'buttons', kind: 'button' })
    expect(def.schemaVersion).toBe(1)
    expect(def.slug).toBe('save-button')
    expect(def.root.kind).toBe('button')
    expect(def.variants).toHaveLength(1)
    expect(def.variants[0].name).toBe('Default')
    expect(def.defaultVariantId).toBe(def.variants[0].id)
    expect(def.sizes.map((s) => s.name)).toEqual(['xs', 'sm', 'md', 'lg', 'xl'])
    expect(def.sizes.find((s) => s.id === def.defaultSizeId)?.name).toBe('md')
    expect(def.sizes[1].style.minHeight).toBe('{sizing.control-sm}')
    expect(def.sizes[0].style.minHeight).toBe('calc({sizing.control-sm} - 4px)')
    expect(def.states).toEqual(['default', 'hover', 'focus', 'active', 'disabled', 'loading'])
    expect(def.variants[0].states.focus?.shadow).toContain('{color.focus.ring}')
    expect(def.docs.edited).toBe(false)
    expect(def.docs.description).toContain('Save button')
    expect(validateComponent(def, ds).valid).toBe(true)
  })

  it('non-interactive kinds get default and hover states and container sizes', () => {
    const def = createComponent({ name: 'Panel', category: 'cards', kind: 'card' })
    expect(def.states).toEqual(['default', 'hover'])
    expect(def.sizes[2].style.padding).toBe('{spacing.5}')
    expect(validateComponent(def, ds).valid).toBe(true)
  })

  it('uses a unique slug against existing ones', () => {
    expect(uniqueSlug('Button', [])).toBe('button')
    expect(uniqueSlug('Button', ['button'])).toBe('button-2')
    expect(uniqueSlug('Button', ['button', 'button-2'])).toBe('button-3')
    const def = createComponent({ name: 'Button', category: 'buttons', kind: 'button', existingSlugs: ['button'] })
    expect(def.slug).toBe('button-2')
  })

  it('pascalName always starts with a letter', () => {
    expect(pascalName('primary-button')).toBe('PrimaryButton')
    expect(pascalName('3d card')).toBe('C3dCard')
  })
})

describe('variants', () => {
  const base = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })

  it('adds, copies from, renames and removes while keeping the default consistent', () => {
    let def = addVariant(base, 'Secondary')
    expect(def.variants).toHaveLength(2)
    expect(def.variants[1].name).toBe('Secondary')
    expect(def.variants[1].states.focus).toBeDefined()
    def = addVariant(def, 'Secondary')
    expect(def.variants[2].name).toBe('Secondary 2')
    def = setVariantStyle(def, def.variants[1].id, 'base', { background: '{color.interactive.neutral}' })
    def = addVariant(def, 'Copy of secondary', def.variants[1].id)
    expect(def.variants[3].style.base.background).toBe('{color.interactive.neutral}')
    def = renameVariant(def, def.variants[3].id, 'Tertiary')
    expect(def.variants[3].name).toBe('Tertiary')
    expect(renameVariant(def, def.variants[3].id, '   ')).toBe(def)
    def = duplicateVariant(def, def.variants[0].id)
    expect(def.variants[1].name).toBe('Default copy')
    expect(def.variants[1].id).not.toBe(def.variants[0].id)
    // Removing the default moves it to the first remaining variant
    const defaultId = def.defaultVariantId
    def = removeVariant(def, defaultId)
    expect(def.variants.some((v) => v.id === defaultId)).toBe(false)
    expect(def.defaultVariantId).toBe(def.variants[0].id)
    // Never removes the last one
    let single = base
    expect(removeVariant(single, single.variants[0].id)).toBe(single)
    single = touch(single)
    expect(new Date(single.updatedAt).getTime()).toBeGreaterThanOrEqual(new Date(base.updatedAt).getTime())
  })

  it('patches layers and states; empty values delete keys', () => {
    let def = setVariantStyle(base, base.variants[0].id, 'md', { padding: '{spacing.4}' })
    expect(def.variants[0].style.md?.padding).toBe('{spacing.4}')
    def = setVariantStyle(def, def.variants[0].id, 'md', { padding: undefined })
    expect(def.variants[0].style.md).toBeUndefined()
    def = setVariantState(def, def.variants[0].id, 'hover', { background: '{color.interactive.primary-hover}' })
    expect(def.variants[0].states.hover?.background).toBe('{color.interactive.primary-hover}')
    expect(base.variants[0].states.hover).toBeUndefined()
  })
})

describe('sizes and nodes', () => {
  const base = createComponent({ name: 'Field', category: 'inputs', kind: 'input' })

  it('adds, styles and removes sizes', () => {
    let def = addSize(base, '2xl', { minHeight: '{sizing.control-lg}' })
    expect(def.sizes).toHaveLength(6)
    def = setSizeStyle(def, def.sizes[5].id, { padding: '0 {spacing.8}' })
    expect(def.sizes[5].style.padding).toBe('0 {spacing.8}')
    const mdId = def.defaultSizeId
    def = removeSize(def, mdId)
    expect(def.sizes.some((s) => s.id === mdId)).toBe(false)
    expect(def.defaultSizeId).toBe(def.sizes[0].id)
  })

  it('edits node style, state, content, a11y, interactions and props without mutating the input', () => {
    const snapshot = JSON.stringify(base)
    let def = setNodeStyle(base, base.root.id, 'lg', { width: '100%' })
    expect(def.root.style?.lg?.width).toBe('100%')
    def = setNodeState(def, def.root.id, 'hover', { borderColor: '{color.border.strong}' })
    expect(def.root.states?.hover?.borderColor).toBe('{color.border.strong}')
    def = setContent(def, def.root.id, { label: 'Email', placeholder: undefined })
    expect(def.root.content.label).toBe('Email')
    expect(def.root.content.placeholder).toBeUndefined()
    def = setA11y(def, def.root.id, { describedBy: 'hint' })
    expect(def.root.a11y?.describedBy).toBe('hint')
    def = setA11y(def, def.root.id, { describedBy: '' })
    expect(def.root.a11y).toBeUndefined()
    def = setInteractions(def, def.root.id, [{ id: '', trigger: 'change', type: 'set-value' }])
    expect(def.root.interactions?.[0].id).toMatch(/^ix_/)
    def = setProps(def, [{ name: 'label', type: 'string', default: 'Email', bind: `${def.root.id}.content.label` }])
    expect(def.props).toHaveLength(1)
    expect(JSON.stringify(base)).toBe(snapshot)
  })

  it('renames and duplicates whole components with remapped ids', () => {
    const renamed = renameComponent(base, 'Email field', ['email-field'])
    expect(renamed.slug).toBe('email-field-2')
    const withProps = setProps(base, [{ name: 'label', type: 'string', default: 'x', bind: `${base.root.id}.content.label` }])
    const copy = duplicateComponent(withProps, [withProps.slug])
    expect(copy.id).not.toBe(withProps.id)
    expect(copy.name).toBe('Field copy')
    expect(copy.slug).toBe('field-copy')
    expect(copy.root.id).not.toBe(withProps.root.id)
    expect(copy.props[0].bind).toBe(`${copy.root.id}.content.label`)
    expect(copy.variants[0].id).not.toBe(withProps.variants[0].id)
    expect(copy.defaultVariantId).toBe(copy.variants[0].id)
  })
})

describe('generateDocs', () => {
  it('derives real text from the definition', () => {
    const root = createNode('icon-button', { content: { icon: 'trash' } })
    const def = createComponent({ name: 'Delete', category: 'buttons', root })
    const docs = generateDocs(def, ds)
    expect(docs.description).toContain('icon-only button')
    expect(docs.usage).toContain('accessible label')
    expect(docs.accessibility).toContain('needs an accessible label')
    expect(docs.accessibility).toContain('Keyboard focus')
    expect(docs.examples).toContain('<Delete />')
    expect(docs.examples).toContain('{color.focus.ring}')
    expect(docs.edited).toBe(false)
    const labelled = generateDocs(setA11y(def, root.id, { label: 'Delete item' }), ds)
    expect(labelled.accessibility).toContain('"Delete item"')
  })

  it('lists child nodes in composed descriptions', () => {
    const card = createComponent({ name: 'Summary', category: 'cards', root: createNode('card', { children: [createNode('heading'), createNode('text')] }) })
    expect(card.description).toContain('composed of heading and text block')
    expect(flatten(card.root)).toHaveLength(3)
  })
})
