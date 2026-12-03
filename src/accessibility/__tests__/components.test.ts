import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { addChild, createComponent, createNode, setA11y, setContent, setInteractions, setNodeState, setVariantState, setVariantStyle } from '../../component-generator/engine'
import type { ComponentDefinition } from '../../component-generator/types/component.types'
import { builtInLibraryFindings, componentFindings, customComponentFindings, type WorkspaceFinding } from '..'

const ds = createExampleSystem()
const card = () => createComponent({ name: 'Panel', category: 'cards', kind: 'card' })
const withChild = (def: ComponentDefinition, kind: Parameters<typeof createNode>[0], overrides: Parameters<typeof createNode>[1] = {}) => {
  const node = createNode(kind, overrides)
  return { def: addChild(def, def.root.id, node), node }
}
const of = (list: WorkspaceFinding[], rule: string) => list.filter((f) => f.rule === rule)
const run = (def: ComponentDefinition) => componentFindings(def, ds)

describe('componentFindings', () => {
  it('links every finding to the builder and keeps ids unique', () => {
    const def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    const all = run(def)
    expect(all.length).toBeGreaterThan(0)
    expect(all.every((f) => f.source === 'generated-component' && f.affected.href === `#/cg-builder?id=${def.id}`)).toBe(true)
    expect(new Set(all.map((f) => f.id)).size).toBe(all.length)
    expect(all.filter((f) => f.outcome === 'failure')).toEqual([])
  })

  it('accessible names: icon button without a label fails, with one passes', () => {
    const { def, node } = withChild(card(), 'icon-button')
    const bad = of(run(def), 'cmp-control-name')
    expect(bad).toHaveLength(1)
    expect(bad[0]).toMatchObject({ outcome: 'failure', category: 'accessible-names' })
    expect(bad[0].wcag.id).toBe('4.1.2')
    const good = of(run(setA11y(def, node.id, { label: 'Add row' })), 'cmp-control-name')
    expect(good[0].outcome).toBe('pass')
    expect(good[0].suggestion).toBeUndefined()
  })

  it('accessible names: a button with empty text and no label fails', () => {
    const { def, node } = withChild(card(), 'button')
    expect(of(run(def), 'cmp-control-name')[0].outcome).toBe('pass')
    expect(of(run(setContent(def, node.id, { label: '' })), 'cmp-control-name')[0].outcome).toBe('failure')
  })

  it('form labels: missing fails, accessible-label-only warns, visible label passes', () => {
    const { def, node } = withChild(card(), 'input')
    expect(of(run(def), 'cmp-form-label')[0]).toMatchObject({ outcome: 'pass', category: 'form-labels' })
    const unlabeled = setContent(def, node.id, { label: '' })
    const fail = of(run(unlabeled), 'cmp-form-label')[0]
    expect(fail.outcome).toBe('failure')
    expect(fail.explanation).toMatch(/placeholder is not a label/)
    expect(fail.wcag.id).toBe('3.3.2')
    expect(fail.alsoWcag?.map((c) => c.id)).toContain('1.3.1')
    expect(of(run(setA11y(unlabeled, node.id, { label: 'Email' })), 'cmp-form-label')[0].outcome).toBe('warning')
  })

  it('image alternative text: missing fails, placeholder warns, real text passes', () => {
    const { def, node } = withChild(card(), 'image')
    expect(of(run(def), 'cmp-image-alt')[0].outcome).toBe('warning')
    expect(of(run(setContent(def, node.id, { alt: '' })), 'cmp-image-alt')[0]).toMatchObject({ outcome: 'failure', category: 'image-alt' })
    const ok = of(run(setContent(def, node.id, { alt: 'Revenue by quarter, rising from Q1 to Q4' })), 'cmp-image-alt')[0]
    expect(ok.outcome).toBe('pass')
    expect(ok.wcag.id).toBe('1.1.1')
  })

  it('dialog semantics: a dialog needs a title or an accessible label', () => {
    const { def, node } = withChild(card(), 'dialog')
    const untitled = setContent(def, node.id, { title: '' })
    expect(of(run(untitled), 'cmp-dialog-name')[0]).toMatchObject({ outcome: 'failure', category: 'dialog-semantics' })
    expect(of(run(setContent(def, node.id, { title: 'Delete project' })), 'cmp-dialog-name')[0].outcome).toBe('pass')
    expect(of(run(setA11y(untitled, node.id, { label: 'Delete project' })), 'cmp-dialog-name')[0].outcome).toBe('pass')
  })

  it('heading hierarchy: skipping a level warns, stepping down passes, one heading is not checked', () => {
    const one = withChild(card(), 'heading', { content: { title: 'Title', level: 2 } })
    expect(of(run(one.def), 'cmp-heading-order')).toHaveLength(0)
    const ordered = withChild(one.def, 'heading', { content: { title: 'Section', level: 3 } })
    expect(of(run(ordered.def), 'cmp-heading-order')[0]).toMatchObject({ outcome: 'pass', category: 'heading-hierarchy' })
    const skipped = withChild(one.def, 'heading', { content: { title: 'Deep', level: 4 } })
    const f = of(run(skipped.def), 'cmp-heading-order')[0]
    expect(f.outcome).toBe('warning')
    expect(f.explanation).toMatch(/level 4 after level 2/)
  })

  it('keyboard: an action on a non-interactive node fails, on a button passes', () => {
    const box = withChild(card(), 'box')
    const clickable = setInteractions(box.def, box.node.id, [{ id: 'ix1', trigger: 'click', type: 'expand-collapse' }])
    const bad = of(run(clickable), 'cmp-click-target')
    expect(bad).toHaveLength(1)
    expect(bad[0]).toMatchObject({ outcome: 'failure', category: 'keyboard' })
    expect(bad[0].wcag.id).toBe('2.1.1')
    const btn = withChild(card(), 'button')
    expect(of(run(setInteractions(btn.def, btn.node.id, [{ id: 'ix1', trigger: 'click', type: 'toggle-pressed' }])), 'cmp-click-target')[0].outcome).toBe('pass')
    expect(of(run(setInteractions(box.def, box.node.id, [{ id: 'ix1', trigger: 'click', type: 'none' }])), 'cmp-click-target')).toHaveLength(0)
  })

  it('interactive semantics: an interactive role on a plain node warns; placeholder links warn', () => {
    const box = withChild(card(), 'box')
    expect(of(run(setA11y(box.def, box.node.id, { role: 'button' })), 'cmp-role-semantics')[0]).toMatchObject({ outcome: 'warning', category: 'interactive-semantics' })
    expect(of(run(setA11y(box.def, box.node.id, { role: 'region' })), 'cmp-role-semantics')).toHaveLength(0)
    const link = withChild(card(), 'link')
    expect(of(run(link.def), 'cmp-link-href')[0].outcome).toBe('warning')
    expect(of(run(setContent(link.def, link.node.id, { href: '/billing' })), 'cmp-link-href')[0].outcome).toBe('pass')
  })

  it('focus visibility: a variant with hover and no focus warns', () => {
    const def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    expect(of(run(def), 'cmp-focus-state').every((f) => f.outcome === 'pass')).toBe(true)
    const stripped: ComponentDefinition = { ...def, root: { ...def.root, states: { ...def.root.states, focus: undefined } }, variants: def.variants.map((v) => ({ ...v, states: { hover: { background: '{color.interactive.primary-hover}' } } })) }
    const f = of(run(stripped), 'cmp-focus-state')
    expect(f).toHaveLength(def.variants.length)
    expect(f[0]).toMatchObject({ outcome: 'warning', category: 'focus-visibility' })
    expect(f[0].title).toMatch(/hover state but no focus state/)
    expect(f[0].wcag.id).toBe('2.4.7')
  })

  it('focus visibility: a focus state that switches the outline off fails unless a ring or border replaces it', () => {
    const def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    const v = def.variants[0]
    const clean = (d: ComponentDefinition): ComponentDefinition => ({ ...d, variants: d.variants.map((x) => (x.id === v.id ? { ...x, states: { ...x.states, focus: { outline: 'none' } } } : x)) })
    const removed = of(run(clean(def)), 'cmp-focus-indicator').find((f) => f.id.endsWith(`variant:${v.id}`))!
    expect(removed.outcome).toBe('failure')
    const replaced = of(run(setVariantState(clean(def), v.id, 'focus', { borderColor: '{color.focus.ring}' })), 'cmp-focus-indicator').find((f) => f.id.endsWith(`variant:${v.id}`))!
    expect(replaced.outcome).toBe('pass')
    expect(of(run(def), 'cmp-focus-indicator').every((f) => f.outcome === 'pass')).toBe(true)
  })

  it('focus visibility: nested controls are checked on their own states', () => {
    const { def, node } = withChild(card(), 'button')
    expect(of(run(def), 'cmp-focus-state').find((f) => f.id.endsWith(node.id))!.outcome).toBe('pass')
    const noFocus: ComponentDefinition = { ...def, root: { ...def.root, children: def.root.children!.map((c) => (c.id === node.id ? { ...c, states: { hover: c.states?.hover } } : c)) } }
    expect(of(run(noFocus), 'cmp-focus-state').find((f) => f.id.endsWith(node.id))!.outcome).toBe('warning')
    expect(of(run(setNodeState(def, node.id, 'focus', { shadow: 'none', outline: 'none' })), 'cmp-focus-indicator').find((f) => f.id.endsWith(`node:${node.id}`))!.outcome).toBe('failure')
    expect(of(run(setNodeState(def, node.id, 'focus', { outline: '2px solid {color.focus.ring}' })), 'cmp-focus-indicator').find((f) => f.id.endsWith(`node:${node.id}`))!.outcome).toBe('pass')
  })

  it('error messaging: an error alert needs text, and error text should be tied to a field', () => {
    const alert = withChild(card(), 'alert', { content: { tone: 'error', title: 'Email is not valid', description: 'Use the format name@example.com' } })
    expect(of(run(alert.def), 'cmp-error-text')[0]).toMatchObject({ outcome: 'pass', category: 'error-messaging' })
    expect(of(run(alert.def), 'cmp-error-association')).toHaveLength(0)
    const silent = setContent(alert.def, alert.node.id, { title: '', description: '', label: '' })
    expect(of(run(silent), 'cmp-error-text')[0].outcome).toBe('failure')
    const form = withChild(alert.def, 'input')
    expect(of(run(form.def), 'cmp-error-association')[0].outcome).toBe('warning')
    expect(of(run(setA11y(form.def, form.node.id, { describedBy: 'email-error' })), 'cmp-error-association')[0].outcome).toBe('pass')
    const info = withChild(card(), 'alert', { content: { tone: 'info', title: '' } })
    expect(of(run(info.def), 'cmp-error-text')).toHaveLength(0)
  })

  it('colour contrast: resolves tokens per theme and fails a faint pair', () => {
    const def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    const ok = of(run(def), 'cmp-text-contrast')
    expect(ok.length).toBeGreaterThan(0)
    expect(ok.every((f) => f.contrast && f.contrast.ratio !== null && f.affected.themeId)).toBe(true)
    const v = def.variants[0]
    const faint = setVariantStyle(def, v.id, 'base', { background: '#ffffff', color: '#eeeeee' })
    const bad = of(run(faint), 'cmp-text-contrast').filter((f) => f.id.includes(`:${v.id}:default:`))
    expect(bad.length).toBe(ds.themes.length)
    expect(bad.every((f) => f.outcome === 'failure' && f.category === 'color-contrast' && f.wcag.id === '1.4.3')).toBe(true)
    expect(bad[0].contrast!.ratio).toBeLessThan(1.5)
    const strong = setVariantStyle(def, v.id, 'base', { background: '#ffffff', color: '#111111' })
    expect(of(run(strong), 'cmp-text-contrast').filter((f) => f.id.includes(`:${v.id}:default:`)).every((f) => f.outcome === 'pass')).toBe(true)
  })

  it('colour contrast: checks states that change colour and skips pairs it cannot measure', () => {
    const def = createComponent({ name: 'Button', category: 'buttons', kind: 'button' })
    const v = def.variants[0]
    const base = setVariantStyle(def, v.id, 'base', { background: '#ffffff', color: '#111111' })
    const hover = setVariantState(base, v.id, 'hover', { background: '#222222' })
    const f = of(run(hover), 'cmp-text-contrast').filter((x) => x.id.includes(`:${v.id}:hover:`))
    expect(f.length).toBeGreaterThan(0)
    expect(f.every((x) => x.outcome === 'failure')).toBe(true)
    const alpha = setVariantStyle(def, v.id, 'base', { background: 'rgba(0, 0, 0, 0.2)', color: '#111111' })
    expect(of(run(alpha), 'cmp-text-contrast').filter((x) => x.id.includes(`:${v.id}:default:`))).toHaveLength(0)
    const gradient = setVariantStyle(def, v.id, 'base', { background: '#ffffff', color: '#eeeeee', backgroundGradient: { type: 'linear', stops: [{ color: '#000000' }, { color: '#ffffff' }] } })
    expect(of(run(gradient), 'cmp-text-contrast').filter((x) => x.id.includes(`:${v.id}:default:`))).toHaveLength(0)
    const faded = setVariantStyle(def, v.id, 'base', { background: '#ffffff', color: '#111111', opacity: '0.4' })
    expect(of(run(faded), 'cmp-text-contrast').filter((x) => x.id.includes(`:${v.id}:`))).toHaveLength(0)
  })

  it('customComponentFindings covers every saved component and nothing when the library is empty', () => {
    expect(customComponentFindings([], ds)).toEqual([])
    const a = createComponent({ name: 'A', category: 'buttons', kind: 'button' })
    const b = createComponent({ name: 'B', category: 'inputs', kind: 'input' })
    const all = customComponentFindings([a, b], ds)
    expect(new Set(all.map((f) => f.affected.componentId))).toEqual(new Set([a.id, b.id]))
  })
})

describe('builtInLibraryFindings', () => {
  it('reads focus state and focus ring token from registry metadata', () => {
    const entry = { id: 'x', name: 'X', category: 'Buttons', description: '', variants: [], sizes: [], states: ['Default', 'Focus'], tokens: ['focus.ring'] }
    const good = builtInLibraryFindings([entry])
    expect(good.map((f) => f.outcome)).toEqual(['pass', 'pass'])
    expect(good[0].affected).toMatchObject({ href: '#/components?c=x', builtIn: true })
    const bad = builtInLibraryFindings([{ ...entry, states: ['Default'], tokens: [] }])
    expect(bad.map((f) => f.outcome)).toEqual(['warning', 'warning'])
    expect(bad.every((f) => f.category === 'focus-visibility' && f.wcag.id === '2.4.7')).toBe(true)
  })
  it('skips non-interactive categories and runs on the real catalog', () => {
    expect(builtInLibraryFindings([{ id: 'y', name: 'Y', category: 'Feedback', description: '', variants: [], sizes: [], states: [], tokens: [] }])).toEqual([])
    const real = builtInLibraryFindings()
    expect(real.length % 2).toBe(0)
    expect(new Set(real.map((f) => f.id)).size).toBe(real.length)
  })
})
