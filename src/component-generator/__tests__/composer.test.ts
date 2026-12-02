import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { addChild, CIRCULAR_LABEL, createComponent, createNode, duplicateNode, findNode, flatten, makeRefNode, moveNode, parentOf, removeNode, reorderChild, resolveRefs, updateNode, validateComponent, hasRefCycle } from '../engine'

const ds = createExampleSystem()

function tree() {
  const a = createNode('text', { name: 'A' })
  const b = createNode('text', { name: 'B' })
  const inner = createNode('stack', { name: 'Inner', children: [createNode('badge', { name: 'C' })] })
  const def = createComponent({ name: 'Tree', category: 'layout', root: createNode('stack', { name: 'Root', children: [a, b, inner] }) })
  return { def, a, b, inner, c: inner.children![0] }
}

describe('composer tree operations', () => {
  it('finds nodes and parents', () => {
    const { def, c, inner } = tree()
    expect(findNode(def.root, c.id)?.name).toBe('C')
    expect(parentOf(def.root, c.id)?.id).toBe(inner.id)
    expect(parentOf(def.root, def.root.id)).toBeNull()
    expect(findNode(def.root, 'nope')).toBeNull()
    expect(flatten(def.root).map((n) => n.name)).toEqual(['Root', 'A', 'B', 'Inner', 'C'])
  })

  it('adds children at an index, only into containers', () => {
    const { def, inner, a } = tree()
    const n = createNode('icon')
    const next = addChild(def, inner.id, n, 0)
    expect(next.root.children![2].children![0].id).toBe(n.id)
    expect(addChild(def, a.id, n)).toBe(def)
    expect(addChild(def, 'missing', n)).toBe(def)
    expect(def.root.children![2].children).toHaveLength(1)
  })

  it('removes any node but the root', () => {
    const { def, b } = tree()
    const next = removeNode(def, b.id)
    expect(flatten(next.root).map((n) => n.name)).toEqual(['Root', 'A', 'Inner', 'C'])
    expect(removeNode(def, def.root.id)).toBe(def)
  })

  it('moves nodes between parents and refuses cycles', () => {
    const { def, a, inner, c } = tree()
    let next = moveNode(def, a.id, inner.id, 1)
    expect(flatten(next.root).map((n) => n.name)).toEqual(['Root', 'B', 'Inner', 'C', 'A'])
    next = moveNode(next, c.id, next.root.id, 0)
    expect(next.root.children![0].id).toBe(c.id)
    expect(moveNode(def, inner.id, c.id, 0)).toBe(def)
    expect(moveNode(def, def.root.id, inner.id, 0)).toBe(def)
    // Reorder within the same parent through moveNode adjusts the index
    const same = moveNode(def, a.id, def.root.id, 3)
    expect(same.root.children!.map((n) => n.name)).toEqual(['B', 'Inner', 'A'])
  })

  it('reorders children', () => {
    const { def } = tree()
    const next = reorderChild(def, def.root.id, 0, 2)
    expect(next.root.children!.map((n) => n.name)).toEqual(['B', 'Inner', 'A'])
    expect(reorderChild(def, def.root.id, 9, 0)).toBe(def)
  })

  it('updates and duplicates with fresh ids', () => {
    const { def, inner, c } = tree()
    const updated = updateNode(def, c.id, { name: 'Renamed', hidden: true })
    expect(findNode(updated.root, c.id)?.name).toBe('Renamed')
    expect(findNode(updated.root, c.id)?.hidden).toBe(true)
    const dup = duplicateNode(def, inner.id)
    expect(dup.root.children).toHaveLength(4)
    const copy = dup.root.children![3]
    expect(copy.id).not.toBe(inner.id)
    expect(copy.name).toBe('Inner copy')
    expect(copy.children![0].id).not.toBe(c.id)
    expect(new Set(flatten(dup.root).map((n) => n.id)).size).toBe(flatten(dup.root).length)
  })

  it('createNode uses token references only', () => {
    for (const kind of ['button', 'icon-button', 'input', 'card', 'badge', 'avatar', 'menu', 'alert', 'toast', 'progress', 'table', 'dialog'] as const) {
      const n = createNode(kind)
      const values = Object.values(n.style?.base ?? {}).filter((v): v is string => typeof v === 'string')
      for (const v of values) expect(v, `${kind}: ${v}`).not.toMatch(/#[0-9a-f]{3,8}|^\d{2,}px$/i)
    }
    expect(createNode('button').content.label).toBe('Button')
    expect(createNode('stack').children).toEqual([])
  })
})

describe('resolveRefs', () => {
  it('expands refs into the referenced root with the requested variant and size folded in', () => {
    const button = createComponent({ name: 'Button', category: 'buttons', kind: 'button', variants: [{ name: 'Primary', style: { background: '{color.interactive.primary}' } }, { name: 'Ghost', style: { background: 'transparent' } }] })
    const ghost = button.variants[1]
    const ref = makeRefNode(button.id, ghost.id, button.sizes[1].id, { name: 'Action' })
    const card = createComponent({ name: 'Card', category: 'cards', root: createNode('card', { children: [ref] }) })
    const library = { [button.id]: button }
    const expanded = resolveRefs(card, library)
    const node = expanded.root.children![0]
    expect(node.kind).toBe('button')
    expect(node.id).toBe(ref.id)
    expect(node.name).toBe('Action')
    expect(node.style?.base?.background).toBe('transparent')
    expect(node.style?.base?.minHeight).toBe('{sizing.control-sm}')
    expect(node.refId).toBe(button.id)
    // Unknown refs are left alone and reported by the validator
    const broken = resolveRefs(card, {})
    expect(broken.root.children![0].kind).toBe('ref')
    const result = validateComponent(card, ds, {})
    expect(result.issues.some((i) => i.id.startsWith('ref-broken'))).toBe(true)
  })

  it('detects cycles and stops at the depth limit', () => {
    const a = createComponent({ name: 'A', category: 'layout', root: createNode('stack') })
    const b = createComponent({ name: 'B', category: 'layout', root: createNode('stack') })
    const aWithB = addChild(a, a.root.id, makeRefNode(b.id))
    const bWithA = addChild(b, b.root.id, makeRefNode(aWithB.id))
    const library = { [aWithB.id]: aWithB, [bWithA.id]: bWithA }
    expect(hasRefCycle(aWithB, library)).toBe(true)
    const expanded = resolveRefs(aWithB, library)
    const labels = flatten(expanded.root).filter((n) => n.content.label === CIRCULAR_LABEL)
    expect(labels.length).toBeGreaterThan(0)
    expect(flatten(expanded.root).every((n) => n.kind !== 'ref')).toBe(true)
    const result = validateComponent(aWithB, ds, library)
    expect(result.issues.some((i) => i.id.startsWith('ref-cycle'))).toBe(true)
    expect(result.issues.find((i) => i.id.startsWith('ref-cycle'))?.fix?.action).toBe('remove-ref')
  })
})
