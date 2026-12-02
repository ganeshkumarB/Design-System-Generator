import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { COMPOSITION_TEMPLATES, TEMPLATES, templateById, flatten, generateCode, validateComponent, missingTokenRefs } from '../engine'

const ds = createExampleSystem()

describe('templates', () => {
  it('exposes the required ids', () => {
    for (const id of ['primary-button', 'icon-button', 'button-group', 'text-field', 'search-field', 'select-field', 'checkbox-row', 'toggle-row', 'textarea-field', 'basic-card', 'profile-card', 'product-card', 'statistic-card', 'pricing-card', 'tabs', 'breadcrumb', 'pagination', 'dropdown-menu', 'sidebar-nav', 'badge', 'avatar-status', 'alert', 'toast', 'progress', 'empty-state', 'stack', 'grid-3up', 'section-header']) {
      expect(templateById(id), id).toBeDefined()
    }
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length)
    expect(COMPOSITION_TEMPLATES.map((t) => t.id)).toEqual(expect.arrayContaining(['profile-card', 'product-card', 'statistic-card']))
    expect(templateById('nope')).toBeUndefined()
  })

  for (const t of TEMPLATES) {
    it(`"${t.id}" builds a valid component`, () => {
      const def = t.build()
      expect(def.templateId).toBe(t.id)
      expect(def.category).toBe(t.category)
      expect(def.variants.length).toBeGreaterThan(0)
      expect(def.variants.some((v) => v.id === def.defaultVariantId)).toBe(true)
      expect(def.sizes.some((s) => s.id === def.defaultSizeId)).toBe(true)
      expect(Boolean(def.composition)).toBe(Boolean(t.composition))
      const ids = flatten(def.root).map((n) => n.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(missingTokenRefs(def, ds)).toEqual([])
      const result = validateComponent(def, ds, { [def.id]: def })
      expect(result.issues.filter((i) => i.severity === 'error').map((i) => `${i.id}: ${i.message}`)).toEqual([])
      expect(result.valid).toBe(true)
      expect(def.docs.description.length).toBeGreaterThan(20)
      expect(def.docs.usage).toContain('- ')
    })

    it(`"${t.id}" generates token-only CSS and balanced React`, () => {
      const def = t.build()
      const code = generateCode(def, ds, {})
      expect(code.css).not.toMatch(/#[0-9a-f]{3,8}\b/i)
      expect(code.css).toContain(`.cg-${def.slug}`)
      expect(code.react).toContain('export function ')
      expect(code.react).not.toContain('eval(')
      expect(code.react).not.toContain('{undefined}')
      const opens = (code.react.match(/\{/g) ?? []).length
      const closes = (code.react.match(/\}/g) ?? []).length
      expect(opens).toBe(closes)
      expect(code.html).toContain(`class="cg-${def.slug}`)
      expect(code.files.map((f) => f.language)).toEqual(['tsx', 'css', 'html', 'markdown', 'json'])
    })
  }

  it('builds fresh ids on every call', () => {
    const a = templateById('primary-button')!.build()
    const b = templateById('primary-button')!.build()
    expect(a.id).not.toBe(b.id)
    expect(a.root.id).not.toBe(b.root.id)
    expect(a.variants[0].id).not.toBe(b.variants[0].id)
  })

  it('the primary button has the six required variants and five sizes', () => {
    const def = templateById('primary-button')!.build()
    expect(def.variants.map((v) => v.name)).toEqual(['Primary', 'Secondary', 'Tertiary', 'Ghost', 'Destructive', 'Outline'])
    expect(def.sizes.map((s) => s.name)).toEqual(['xs', 'sm', 'md', 'lg', 'xl'])
    expect(def.variants[0].style.base.background).toBe('{color.interactive.primary}')
    expect(def.variants[0].style.base.color).toBe('{color.text.on-primary}')
    expect(def.variants[4].style.base.background).toBe('{color.feedback.error}')
    expect(def.states).toEqual(['default', 'hover', 'focus', 'active', 'disabled', 'loading'])
  })

  it('the dropdown menu wires an open-dropdown interaction to a hidden panel', () => {
    const def = templateById('dropdown-menu')!.build()
    const nodes = flatten(def.root)
    const trigger = nodes.find((n) => n.interactions?.length)!
    const panel = nodes.find((n) => n.id === trigger.interactions![0].target)!
    expect(trigger.interactions![0].type).toBe('open-dropdown')
    expect(panel.hidden).toBe(true)
    expect(panel.kind).toBe('menu')
  })

  it('the grid uses responsive layers', () => {
    const def = templateById('grid-3up')!.build()
    expect(def.root.style?.base?.gridColumns).toBe(1)
    expect(def.root.style?.md?.gridColumns).toBe(2)
    expect(def.root.style?.lg?.gridColumns).toBe(3)
  })
})
