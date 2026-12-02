import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import type { ComponentDefinition, ValidationIssue } from '../types/component.types'
import { addChild, addVariant, applyFix, createComponent, createNode, makeRefNode, removeVariant, setInteractions, setNodeStyle, setProps, setVariantStyle, validateComponent, templateById } from '../engine'

const ds = createExampleSystem()

const issue = (def: ComponentDefinition, prefix: string, library: Record<string, ComponentDefinition> = {}) => validateComponent(def, ds, library).issues.find((i) => i.id.startsWith(prefix))
const expectCleared = (def: ComponentDefinition, found: ValidationIssue, library: Record<string, ComponentDefinition> = {}) => {
  const fixed = applyFix(def, found, ds)
  expect(fixed).not.toBe(def)
  expect(validateComponent(fixed, ds, library).issues.find((i) => i.id === found.id)).toBeUndefined()
  return fixed
}

describe('validateComponent', () => {
  it('passes a factory button', () => {
    const def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    const result = validateComponent(def, ds)
    expect(result).toEqual({ issues: [], errors: 0, warnings: 0, valid: true })
  })

  it('name-missing → set-name', () => {
    const def = { ...createComponent({ name: 'Button', category: 'buttons', kind: 'button' }), name: '   ' }
    const found = issue(def, 'name-missing')!
    expect(found.severity).toBe('error')
    expect(found.fix?.action).toBe('set-name')
    const fixed = expectCleared(def, found)
    expect(fixed.name).toBe('Untitled component')
    expect(fixed.slug).toBe('untitled-component')
  })

  it('slug-collision against the library', () => {
    const a = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    const b = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    const found = issue(b, 'slug-collision', { [a.id]: a })!
    expect(found.message).toContain('button')
    expectCleared(b, found, { [a.id]: a })
  })

  it('variant-duplicate-name → rename-variant', () => {
    let def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    def = addVariant(def, 'Ghost')
    def = { ...def, variants: def.variants.map((v, i) => (i === 1 ? { ...v, name: 'default' } : v)) }
    const found = issue(def, 'variant-duplicate-name')!
    expect(found.fix?.action).toBe('rename-variant')
    const fixed = expectCleared(def, found)
    expect(fixed.variants[1].name).toBe('default 2')
  })

  it('token-unresolved → replace-token with the nearest path', () => {
    let def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    def = setVariantStyle(def, def.variants[0].id, 'base', { background: '{color.interactive.primry}' })
    const found = issue(def, 'token-unresolved')!
    expect(found.fix?.action).toBe('replace-token')
    expect(found.fix?.payload?.to).toBe('color.interactive.primary')
    const fixed = expectCleared(def, found)
    expect(fixed.variants[0].style.base.background).toBe('{color.interactive.primary}')
    // Embedded refs inside a literal are checked and replaced too
    let shadowed = setVariantStyle(def, def.variants[0].id, 'base', { background: 'transparent', shadow: '0 0 0 2px {color.focus.rng}' })
    const inShadow = issue(shadowed, 'token-unresolved')!
    expect(inShadow.path).toContain('.shadow')
    shadowed = expectCleared(shadowed, inShadow)
    expect(shadowed.variants[0].style.base.shadow).toBe('0 0 0 2px {color.focus.ring}')
    // Also in node states and sizes
    const nodeState = { ...def, variants: def.variants.map((v) => ({ ...v, style: { base: {} } })), root: { ...def.root, states: { hover: { background: '{color.interactive.primary-hovr}' } } } }
    const inState = issue(nodeState, 'token-unresolved')!
    expect(inState.path).toContain('states.hover')
    expectCleared(nodeState, inState)
    const inSize = { ...nodeState, root: { ...def.root, states: undefined }, sizes: nodeState.sizes.map((s, i) => (i === 0 ? { ...s, style: { padding: '{spacing.99}' } } : s)) }
    const sizeIssue = issue(inSize, 'token-unresolved')!
    expect(sizeIssue.path).toContain('sizes.')
    expectCleared(inSize, sizeIssue)
  })

  it('style-invalid-value and style-invalid-display', () => {
    let def = createComponent({ name: 'Box', category: 'layout', kind: 'box' })
    def = setNodeStyle(def, def.root.id, 'base', { padding: '-{spacing.2}', width: '12pxx', gap: '{spacing.2', gridColumns: -1 })
    const result = validateComponent(def, ds)
    const ids = result.issues.map((i) => i.id)
    expect(ids.some((i) => i.startsWith('style-invalid-value') && i.endsWith('.padding'))).toBe(true)
    expect(ids.some((i) => i.startsWith('style-invalid-value') && i.endsWith('.width'))).toBe(true)
    expect(ids.some((i) => i.startsWith('style-invalid-value') && i.endsWith('.gap'))).toBe(true)
    expect(ids.some((i) => i.startsWith('style-invalid-value') && i.endsWith('.gridColumns'))).toBe(true)
    const badDisplay = { ...def, root: { ...def.root, style: { base: { display: 'table' as never } } } }
    expect(issue(badDisplay, 'style-invalid-display')).toBeDefined()
    expect(validateComponent(createComponent({ name: 'Ok', category: 'layout', root: createNode('box', { style: { shadow: '0 1px 2px 0 rgb(0 0 0 / 0.1), {shadow.sm}', width: 'calc(100% - {spacing.4})', margin: '-{spacing.2}' } }) }), ds).valid).toBe(true)
  })

  it('a11y-missing-label → add-label for icon buttons, images and fields', () => {
    const iconBtn = createComponent({ name: 'Delete', category: 'buttons', root: createNode('icon-button', { content: { icon: 'trash' } }) })
    const i1 = issue(iconBtn, 'a11y-missing-label')!
    expect(i1.fix?.action).toBe('add-label')
    expect(expectCleared(iconBtn, i1).root.a11y?.label).toBe('Trash')
    const img = createComponent({ name: 'Photo', category: 'data-display', root: createNode('image', { content: { src: 'x.png', alt: '' } }) })
    const i2 = issue(img, 'a11y-missing-label')!
    expect(expectCleared(img, i2).root.content.alt).toBe('Image description')
    const field = createComponent({ name: 'Field', category: 'inputs', root: createNode('input', { content: { label: '', placeholder: 'x' } }) })
    const i3 = issue(field, 'a11y-missing-label')!
    expect(expectCleared(field, i3).root.content.label).toBe('Input')
    const only = createComponent({ name: 'Only', category: 'buttons', root: createNode('button', { content: { label: 'Add', icon: 'plus', iconPlacement: 'only' } }) })
    expect(issue(only, 'a11y-missing-label')).toBeUndefined()
  })

  it('focus-state-missing → add-focus-state and disabled-state-missing → add-disabled-state', () => {
    let def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    def = { ...def, variants: def.variants.map((v) => ({ ...v, states: {} })), root: { ...def.root, states: undefined } }
    const focus = issue(def, 'focus-state-missing')!
    expect(focus.severity).toBe('error')
    expect(focus.fix?.payload?.variantId).toBe(def.variants[0].id)
    const fixedFocus = expectCleared(def, focus)
    expect(fixedFocus.variants[0].states.focus?.shadow).toBe('0 0 0 2px {color.focus.ring-offset}, 0 0 0 4px {color.focus.ring}')
    const disabled = issue(fixedFocus, 'disabled-state-missing')!
    expect(disabled.severity).toBe('warning')
    const fixedAll = expectCleared(fixedFocus, disabled)
    expect(fixedAll.variants[0].states.disabled?.cursor).toBe('not-allowed')
    expect(validateComponent(fixedAll, ds).valid).toBe(true)
    // A component-level focus on the root node satisfies the rule
    const rootFocus = { ...def, root: { ...def.root, states: { focus: { shadow: '{shadow.sm}' } } } }
    expect(issue(rootFocus, 'focus-state-missing')).toBeUndefined()
    // Static kinds are exempt
    expect(issue(createComponent({ name: 'Card', category: 'cards', kind: 'card' }), 'focus-state-missing')).toBeUndefined()
  })

  it('responsive issues → fix-responsive', () => {
    let def = createComponent({ name: 'Grid', category: 'layout', root: createNode('grid') })
    def = setNodeStyle(def, def.root.id, 'md', { padding: '{spacing.4}', direction: 'row' })
    const noBase = issue(def, 'responsive-no-base')!
    const fixed = expectCleared(def, noBase)
    expect(fixed.root.style?.base?.padding).toBe('{spacing.4}')
    const conflict = issue(fixed, 'responsive-conflict')!
    const fixed2 = expectCleared(fixed, conflict)
    expect(fixed2.root.style?.md?.direction).toBeUndefined()
    expect(validateComponent(fixed2, ds).warnings).toBe(0)
  })

  it('ref-broken → remove-ref', () => {
    const card = createComponent({ name: 'Card', category: 'cards', root: createNode('card', { children: [makeRefNode('cmp_missing')] }) })
    const found = issue(card, 'ref-broken')!
    expect(found.fix?.action).toBe('remove-ref')
    const fixed = expectCleared(card, found)
    expect(fixed.root.children).toHaveLength(0)
    const rootRef = { ...card, root: makeRefNode('cmp_missing') }
    const rootIssue = issue(rootRef, 'ref-broken')!
    expect(applyFix(rootRef, rootIssue, ds).root.kind).toBe('box')
  })

  it('interactions and props bindings', () => {
    let def = templateById('dropdown-menu')!.build()
    const trigger = def.root.children![0]
    def = setInteractions(def, trigger.id, [{ id: 'ix1', trigger: 'click', type: 'open-dropdown', target: 'node_missing' }, { id: 'ix2', trigger: 'click', type: 'switch-tab', target: def.root.children![1].id }])
    const result = validateComponent(def, ds)
    expect(result.issues.find((i) => i.id === 'interaction-target-unknown:ix1')?.severity).toBe('error')
    expect(result.issues.find((i) => i.id === 'interaction-type-mismatch:ix2')?.severity).toBe('warning')
    def = setProps(def, [{ name: 'label', type: 'string', default: 'x', bind: 'node_missing.content.label' }])
    expect(issue(def, 'prop-bind-unknown')?.severity).toBe('warning')
  })

  it('structural errors: missing variants and default ids', () => {
    const def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    expect(issue({ ...def, variants: [] }, 'variants-empty')).toBeDefined()
    expect(issue({ ...def, defaultVariantId: 'nope' }, 'default-variant-missing')).toBeDefined()
    expect(issue({ ...def, defaultSizeId: 'nope' }, 'default-size-missing')).toBeDefined()
    expect(removeVariant(def, def.variants[0].id)).toBe(def)
    const dupIds = { ...def, root: addChild(createComponent({ name: 'S', category: 'layout', kind: 'stack' }), 'x', createNode('text')).root }
    expect(validateComponent(dupIds, ds).issues.some((i) => i.id.startsWith('node-id-duplicate'))).toBe(false)
  })

  it('applyFix without a fix is a no-op', () => {
    const def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    expect(applyFix(def, { id: 'x', severity: 'warning', message: 'm', path: 'p' }, ds)).toBe(def)
  })
})
