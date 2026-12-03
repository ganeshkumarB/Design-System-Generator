import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { getTheme } from '../../engine/resolve'
import { addVariant, createComponent, createNode, effectiveStyle, flatten, generateCode, gradientToCss, layerStyle, normalizeComponent, parseComponentJson, resolveStyle, serializeComponent, setVariantState, setVariantStyle, styleToCssDeclarations, templateById, tokenRefsIn, validateComponent, applyFix, boxSide } from '../engine'
import { GALLERY, GALLERY_CATEGORIES, galleryItemById, galleryPreview, searchGallery } from '../gallery'
import { buildStateCss } from '../render/stateStyles'
import type { ComponentDefinition, GradientValue } from '../types/component.types'

const ds = createExampleSystem()
const theme = getTheme(ds)
const HEX = /#[0-9a-f]{3,8}\b/i
const count = (src: string, ch: string) => src.split(ch).length - 1
const balanced = (src: string) => count(src, '{') === count(src, '}') && count(src, '(') === count(src, ')') && count(src, '[') === count(src, ']')
/** Opening and closing JSX tags match (self-closing tags and generics excluded) */
function jsxBalanced(react: string): boolean {
  const body = react.slice(react.indexOf('  return ('))
  const stack: string[] = []
  for (const m of body.matchAll(/<(\/?)([A-Za-z][A-Za-z0-9]*)((?:"[^"]*"|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}|[^<>"{}])*?)(\/?)>/g)) {
    const [, close, tag, , selfClose] = m
    if (selfClose) continue
    if (close) { if (stack.pop() !== tag) return false } else stack.push(tag)
  }
  return stack.length === 0
}
const built = GALLERY.map((item) => ({ item, def: item.build() }))

describe('test helpers', () => {
  it('jsxBalanced catches a missing closing tag', () => {
    expect(jsxBalanced('  return (\n<div><span>a</span></div>\n)')).toBe(true)
    expect(jsxBalanced('  return (\n<div><span>a</div>\n)')).toBe(false)
    expect(jsxBalanced('  return (\n<div onClick={() => { go({ a: 1 }) }}><Icon aria-hidden="true" /></div>\n)')).toBe(true)
  })
})

describe('gallery catalogue', () => {
  it('has unique ids and covers every required style', () => {
    const ids = GALLERY.map((g) => g.id)
    expect(new Set(ids).size).toBe(ids.length)
    const names = (cat: string) => GALLERY.filter((g) => g.category === cat).map((g) => g.name)
    expect(names('buttons')).toEqual(expect.arrayContaining(['Rounded (pill)', 'Rectangle', 'Rounded rectangle', 'Gradient', 'Glow', 'Glass', 'Outline', 'Ghost', 'Icon buttons', 'Split button', 'Soft tonal', 'Raised', 'Text link button']))
    expect(names('navigation')).toEqual(expect.arrayContaining(['Top navigation', 'Sidebar navigation', 'Floating navigation', 'Pill navigation', 'Underline tabs', 'Segmented tabs', 'Vertical navigation']))
    expect(names('cards')).toEqual(expect.arrayContaining(['Minimal', 'Bordered', 'Elevated', 'Glass', 'Gradient', 'Interactive', 'Statistic cards', 'Profile cards']))
    expect(names('inputs')).toEqual(expect.arrayContaining(['Outlined', 'Filled', 'Underline', 'Floating labels', 'Rounded', 'Search inputs']))
    const groups = new Set(GALLERY.filter((g) => g.category === 'other').map((g) => g.group))
    for (const g of ['Badges', 'Dropdowns', 'Tables', 'Modals', 'Alerts', 'Avatars', 'Tooltips', 'Pagination']) expect(groups.has(g)).toBe(true)
    for (const c of GALLERY_CATEGORIES) expect(GALLERY.some((g) => g.category === c.id)).toBe(true)
  })

  it('reuses existing templates instead of redefining them', () => {
    const reused = GALLERY.filter((g) => g.templateId)
    expect(reused.length).toBeGreaterThanOrEqual(10)
    for (const g of reused) {
      expect(templateById(g.templateId!)).toBeDefined()
      const def = g.build()
      expect(def.templateId).toBe(g.templateId)
      expect(def.galleryId).toBe(g.id)
      expect(def.name).toBe(g.name)
    }
  })

  it('stamps the gallery id, builds fresh ids each time and caches previews', () => {
    const item = galleryItemById('btn-gradient')!
    const a = item.build()
    const b = item.build()
    expect(a.galleryId).toBe('btn-gradient')
    expect(a.id).not.toBe(b.id)
    expect(galleryPreview(item)).toBe(galleryPreview(item))
  })

  it('searches name, description, category and group', () => {
    expect(searchGallery('glass', 'all').map((g) => g.id)).toEqual(expect.arrayContaining(['btn-glass', 'card-glass']))
    expect(searchGallery('glass', 'buttons').map((g) => g.id)).toEqual(['btn-glass'])
    expect(searchGallery('tooltips', 'all').every((g) => g.group === 'Tooltips')).toBe(true)
    expect(searchGallery('navigation', 'all').length).toBeGreaterThanOrEqual(7)
    expect(searchGallery('zzz-no-match', 'all')).toEqual([])
    expect(searchGallery('', 'cards').length).toBe(GALLERY.filter((g) => g.category === 'cards').length)
  })
})

describe.each(built)('gallery item $item.id', ({ item, def }) => {
  const result = validateComponent(def, ds, {})
  const code = generateCode(def, ds, {})

  it('validates without errors and resolves every token', () => {
    expect(result.issues.filter((i) => i.severity === 'error').map((i) => `${i.id}: ${i.message}`)).toEqual([])
    expect(result.issues.filter((i) => i.id.startsWith('focus-')).map((i) => i.id)).toEqual([])
    for (const v of def.variants) for (const n of flatten(def.root)) {
      const resolved = resolveStyle(ds, theme, effectiveStyle(def, n, { variantId: v.id, sizeId: def.defaultSizeId, state: 'default', viewportWidth: 600 }, ds))
      for (const value of Object.values(resolved)) expect(value).not.toMatch(/\{[a-z0-9.-]+\}/i)
    }
  })

  it('generates balanced, typed React', () => {
    expect(balanced(code.react)).toBe(true)
    expect(jsxBalanced(code.react)).toBe(true)
    expect(code.react).toMatch(/export interface \w+Props \{/)
    expect(code.react).toMatch(/export type \w+Variant = "/)
    expect(code.react).toMatch(/export type \w+Size = "/)
    expect(code.react).toMatch(/export function \w+\(\{ variant = "[a-z0-9-]+", size = "[a-z0-9-]+", state, disabled = false, loading = false, className/)
    expect(code.react).toMatch(/\}: \w+Props\) \{/)
    expect(code.react).not.toContain('eval(')
    expect(code.react).not.toContain('dangerouslySetInnerHTML')
  })

  it('generates token-only CSS with a rule for every state it defines', () => {
    expect(balanced(code.css)).toBe(true)
    expect(code.css).not.toMatch(HEX)
    expect(code.css).not.toMatch(/\{[a-z]+\.[a-z0-9.-]+\}/i)
    expect(code.css).not.toContain('undefined')
    const states = new Set<string>()
    for (const v of def.variants) for (const [s, style] of Object.entries(v.states)) if (Object.keys(style ?? {}).length) states.add(s)
    for (const n of flatten(def.root)) for (const [s, style] of Object.entries(n.states ?? {})) if (Object.keys(style ?? {}).length) states.add(s)
    if (states.has('hover')) expect(code.css).toContain(':hover')
    if (states.has('focus')) expect(code.css).toContain(':focus-visible')
    if (states.has('active')) expect(code.css).toContain(':active')
    if (states.has('disabled')) expect(code.css).toContain(':disabled')
    // Declarations outside the reduced-motion block never animate
    const [outside] = code.css.split('@media (prefers-reduced-motion: no-preference)')
    expect(outside).not.toMatch(/^\s*transition:/m)
  })

  it('survives a JSON round trip', () => {
    const parsed = parseComponentJson(serializeComponent(def))
    expect(parsed.ok).toBe(true)
    if (parsed.ok) { expect(parsed.components[0].galleryId).toBe(item.id); expect(parsed.components[0].variants).toEqual(def.variants) }
  })

  it('renders state rules for the live preview without unresolved tokens', () => {
    const css = buildStateCss(def, ds, theme, { variantId: def.defaultVariantId, sizeId: def.defaultSizeId, state: 'default', viewportWidth: 600 }, 'scope')
    expect(css).not.toMatch(/\{[a-z]+\.[a-z0-9.-]+\}/i)
    expect(balanced(css)).toBe(true)
  })
})

describe('gradients', () => {
  const g: GradientValue = { type: 'linear', angle: 135, stops: [{ color: '{color.interactive.primary}' }, { color: '{color.interactive.secondary}', position: 80 }] }

  it('serialises stops with a mapper and falls back to 135deg', () => {
    expect(gradientToCss(g, (v) => v.toUpperCase())).toBe('linear-gradient(135deg, {COLOR.INTERACTIVE.PRIMARY}, {COLOR.INTERACTIVE.SECONDARY} 80%)')
    expect(gradientToCss({ type: 'linear', stops: g.stops }, (v) => v)).toMatch(/^linear-gradient\(135deg, /)
    expect(gradientToCss({ type: 'radial', stops: g.stops }, (v) => v)).toMatch(/^radial-gradient\(circle at center, /)
    expect(gradientToCss({ type: 'linear', stops: [g.stops[0]] }, (v) => v)).toBe('')
  })

  it('emits var() gradients in generated CSS and resolved colours in the preview', () => {
    expect(styleToCssDeclarations({ backgroundGradient: g }, { vars: true })['background-image']).toBe('linear-gradient(135deg, var(--color-interactive-primary), var(--color-interactive-secondary) 80%)')
    expect(resolveStyle(ds, theme, { backgroundGradient: g })['background-image']).toMatch(/^linear-gradient\(135deg, #[0-9a-f]{6}, #[0-9a-f]{6} 80%\)$/i)
    const code = generateCode(galleryItemById('btn-gradient')!.build(), ds, {})
    expect(code.css).toContain('background-image: linear-gradient(135deg, var(--color-interactive-primary), var(--color-interactive-primary-active));')
    expect(code.css).toContain('radial-gradient(circle at center, var(--color-interactive-primary-hover), var(--color-interactive-primary-active))')
  })

  it('counts gradient stops as token dependencies', () => {
    const def = createComponent({ name: 'G', category: 'buttons', kind: 'button', variants: [{ name: 'A', style: { backgroundGradient: { type: 'linear', stops: [{ color: '{color.primary.500}' }, { color: '{color.secondary.500}' }] } } }] })
    expect(tokenRefsIn(def)).toEqual(expect.arrayContaining(['color.primary.500', 'color.secondary.500']))
    expect(generateCode(def, ds, {}).docs).toContain('`{color.secondary.500}`')
  })

  it('a later background without a gradient clears the gradient, as the CSS shorthand does', () => {
    expect(layerStyle({ backgroundGradient: g }, { background: '{color.disabled.bg}' }).backgroundGradient).toBeUndefined()
    expect(layerStyle({ backgroundGradient: g }, { color: 'red' }).backgroundGradient).toEqual(g)
    expect(layerStyle({ backgroundGradient: g }, { background: 'x', backgroundGradient: g }).backgroundGradient).toEqual(g)
    const def = galleryItemById('btn-gradient')!.build()
    const ctx = { variantId: def.defaultVariantId, sizeId: def.defaultSizeId, viewportWidth: 600 }
    expect(effectiveStyle(def, def.root, { ...ctx, state: 'default' }, ds).backgroundGradient).toBeDefined()
    expect(effectiveStyle(def, def.root, { ...ctx, state: 'loading' }, ds).backgroundGradient).toBeDefined()
    expect(effectiveStyle(def, def.root, { ...ctx, state: 'disabled' }, ds).backgroundGradient).toBeUndefined()
  })

  it('validates stop count, stop tokens and positions', () => {
    const make = (gradient: unknown): ComponentDefinition => { const d = createComponent({ name: 'G', category: 'buttons', kind: 'button' }); return setVariantStyle(d, d.defaultVariantId, 'base', { backgroundGradient: gradient as GradientValue }) }
    const ids = (d: ComponentDefinition) => validateComponent(d, ds, {}).issues.map((i) => i.id.split(':')[0])
    expect(ids(make(g))).not.toContain('style-invalid-gradient')
    expect(ids(make({ type: 'linear', stops: [{ color: '{color.interactive.primary}' }] }))).toContain('style-invalid-gradient')
    expect(ids(make({ type: 'conic', stops: g.stops }))).toContain('style-invalid-gradient')
    expect(ids(make({ type: 'linear', stops: [{ color: '{color.nope}' }, { color: '{color.interactive.primary}' }] }))).toContain('token-unresolved')
    expect(ids(make({ type: 'linear', stops: [{ color: '{color.interactive.primary}', position: 140 }, { color: '{color.interactive.primary}' }] }))).toContain('style-invalid-gradient')
  })
})

describe('new style fields', () => {
  it('emits glass, glow, transform and outline declarations with var() only', () => {
    const decls = styleToCssDeclarations({ backdropFilter: 'blur(12px) saturate(140%)', background: 'color-mix(in srgb, {color.surface.default} 55%, transparent)', shadow: '0 8px 24px -4px color-mix(in srgb, {color.interactive.primary} 40%, transparent)', transform: 'translateY(-1px)', outline: '2px solid {color.focus.ring}', outlineOffset: '2px', textDecoration: 'underline' }, { vars: true })
    expect(decls['backdrop-filter']).toBe('blur(12px) saturate(140%)')
    expect(decls['-webkit-backdrop-filter']).toBe('blur(12px) saturate(140%)')
    expect(decls.background).toBe('color-mix(in srgb, var(--color-surface-default) 55%, transparent)')
    expect(decls['box-shadow']).toBe('0 8px 24px -4px color-mix(in srgb, var(--color-interactive-primary) 40%, transparent)')
    expect(decls.transform).toBe('translateY(-1px)')
    expect(decls.outline).toBe('2px solid var(--color-focus-ring)')
    expect(decls['outline-offset']).toBe('2px')
    expect(decls['text-decoration']).toBe('underline')
  })

  it('writes glass and glow into the generated stylesheet', () => {
    const glass = generateCode(galleryItemById('btn-glass')!.build(), ds, {}).css
    expect(glass).toContain('backdrop-filter: blur(12px) saturate(140%);')
    expect(glass).toContain('background: color-mix(in srgb, var(--color-surface-default) 55%, transparent);')
    const glow = generateCode(galleryItemById('btn-glow')!.build(), ds, {}).css
    expect(glow).toContain('color-mix(in srgb, var(--color-interactive-primary) 55%, transparent)')
    expect(glow).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*\.cg-glow--primary \{\n\s+transition: box-shadow 200ms ease, background-color 150ms ease;/)
  })

  it('keeps the icon size off the box of buttons and on the icon', () => {
    const def = createComponent({ name: 'Sized', category: 'buttons', root: createNode('button', { content: { label: 'Go', icon: 'plus', iconPlacement: 'left' }, style: { iconSize: '{sizing.icon-lg}' } }) })
    const css = generateCode(def, ds, {}).css
    const base = css.slice(css.indexOf('.cg-sized {'), css.indexOf('}', css.indexOf('.cg-sized {')))
    expect(base).toContain('--cg-icon-size: var(--sizing-icon-lg);')
    expect(base).not.toMatch(/\n\s+width:/)
    expect(css).toContain('width: var(--cg-icon-size, var(--sizing-icon-sm))')
  })

  it('reads one side of a box shorthand', () => {
    expect(boxSide('{spacing.4} {spacing.3} {spacing.1}', 'left')).toBe('{spacing.3}')
    expect(boxSide('0 calc({a} + 2px)', 'left')).toBe('calc({a} + 2px)')
    expect(boxSide('1px 2px 3px 4px', 'left')).toBe('4px')
    expect(boxSide('8px', 'top')).toBe('8px')
    expect(boxSide(undefined, 'left')).toBeUndefined()
  })
})

describe('declarative extensions', () => {
  it('floating label: real label after the control, empty placeholder, motion behind a media query', () => {
    const code = generateCode(galleryItemById('input-floating')!.build(), ds, {})
    expect(code.react).toMatch(/<label className="cg-floating-labels-wrap" htmlFor=\{`\$\{uid\}-floating-labels-0`\} data-label="floating">/)
    expect(code.react).toContain('placeholder=" "')
    expect(code.react.indexOf('<input')).toBeLessThan(code.react.indexOf('cg-floating-labels-label'))
    expect(code.css).toContain('.cg-floating-labels:focus + .cg-floating-labels-label, .cg-floating-labels:not(:placeholder-shown) + .cg-floating-labels-label {')
    expect(code.css).toContain('left: var(--spacing-3);')
    expect(code.css).toMatch(/prefers-reduced-motion: no-preference[\s\S]*cg-floating-labels-label \{\n\s+transition:/)
  })

  it('segmented and pill tabs keep tab semantics and change only the tab look', () => {
    const code = generateCode(galleryItemById('nav-segmented')!.build(), ds, {})
    expect(code.react).toContain('role="tablist"')
    expect(code.react).toContain('onKeyDown={onTabKeyDown}')
    expect(code.css).toContain('[role="tab"][aria-selected="true"] {\n  background: var(--color-surface-default);')
    expect(code.css).not.toContain('border-bottom-color: var(--color-interactive-primary)')
    const pill = createComponent({ name: 'Pills', category: 'navigation', root: createNode('tabs', { content: { tabStyle: 'pill' } }) })
    expect(generateCode(pill, ds, {}).css).toContain('[role="tab"][aria-selected="true"] {\n  background: var(--color-interactive-primary);')
    expect(generateCode(templateById('tabs')!.build(), ds, {}).css).toContain('border-bottom-color: var(--color-interactive-primary)')
  })

  it('tooltip: described-by link, role, Escape to dismiss, forced states', () => {
    const def = galleryItemById('tooltip-icon')!.build()
    const code = generateCode(def, ds, {})
    expect(code.react).toContain('const [tipOpen, setTipOpen] = useState(false)')
    expect(code.react).toContain('role="tooltip"')
    expect(code.react).toContain('aria-describedby={`${uid}-icon-tooltip-0-tip`}')
    expect(code.react).toContain(`if (e.key === 'Escape') setTipOpen(false)`)
    expect(code.react).toContain(`hidden={!(tipOpen || state === 'hover' || state === 'focus')}`)
    expect(code.react).toContain('aria-label="Add to favourites"')
    expect(code.react).toContain('tooltip = "Add to favourites"')
    expect(code.css).toContain('.cg-icon-tooltip-tip[data-placement="bottom"]')
    expect(code.html).toContain('role="tooltip"')
  })

  it('search field renders its leading icon in generated code', () => {
    const code = generateCode(galleryItemById('input-search')!.build(), ds, {})
    expect(code.react).toContain('<Search className="cg-search-inputs-icon"')
    expect(code.react).toContain('<span className="cg-search-inputs-field">')
    expect(code.css).toContain('.cg-search-inputs-field > .cg-search-inputs {\n  padding-left: calc(var(--spacing-3) * 2 + var(--sizing-icon-sm));')
  })

  it('closed dialogs stay hidden even though the dialog is a flex container', () => {
    const code = generateCode(galleryItemById('modal-confirm')!.build(), ds, {})
    expect(code.css).toMatch(/\.cg-confirmation-modal__dialog-\d+:not\(\[open\]\) \{\n\s+display: none;/)
    expect(code.react).toContain('dialogRef.current?.showModal()')
    expect(code.react).toContain('aria-haspopup="dialog"')
  })
})

describe('focus visibility', () => {
  const base = () => createComponent({ name: 'Focus', category: 'buttons', kind: 'button' })
  const focusIssues = (d: ComponentDefinition) => validateComponent(d, ds, {}).issues.filter((i) => i.id.startsWith('focus-indicator-removed'))

  it('warns when a focus state removes the outline with nothing in its place, and fixes it', () => {
    const d0 = base()
    const removed = setVariantState(d0, d0.defaultVariantId, 'focus', { outline: 'none', shadow: 'none' })
    const issues = focusIssues(removed)
    expect(issues).toHaveLength(1)
    expect(issues[0].severity).toBe('warning')
    const fixed = applyFix(removed, issues[0], ds)
    expect(focusIssues(fixed)).toHaveLength(0)
    expect(fixed.variants[0].states.focus?.shadow).toContain('{color.focus.ring}')
  })

  it('accepts a ring, a border change or a custom outline as the replacement', () => {
    const d0 = base()
    expect(focusIssues(setVariantState(d0, d0.defaultVariantId, 'focus', { outline: 'none', borderColor: '{color.interactive.primary}', shadow: undefined }))).toHaveLength(0)
    expect(focusIssues(setVariantState(d0, d0.defaultVariantId, 'focus', { outline: '2px solid {color.focus.ring}', shadow: undefined }))).toHaveLength(0)
    expect(focusIssues(d0)).toHaveLength(0)
  })

  it('only suppresses the browser outline when a real ring replaces it', () => {
    const d0 = base()
    const none = generateCode(setVariantState(d0, d0.defaultVariantId, 'focus', { shadow: 'none' }), ds, {}).css
    const focusRule = (css: string) => css.slice(css.indexOf('.cg-focus--default:focus-visible'), css.indexOf('}', css.indexOf('.cg-focus--default:focus-visible')))
    expect(focusRule(none)).not.toContain('outline: none')
    expect(focusRule(generateCode(d0, ds, {}).css)).toContain('outline: none')
  })
})

describe('live state rules', () => {
  it('scopes !important rules per renderer and mirrors hover, focus and active', () => {
    const def = galleryItemById('btn-raised')!.build()
    const css = buildStateCss(def, ds, theme, { variantId: def.defaultVariantId, sizeId: def.defaultSizeId, state: 'default', viewportWidth: 600 }, 'r1')
    const sel = `[data-cg="r1"] [data-node="${def.root.id}"]`
    expect(css).toContain(`${sel}:hover:not(:disabled) {`)
    expect(css).toContain('transform: translateY(-1px) !important;')
    expect(css).toContain(`${sel}:focus-visible {`)
    expect(css).toContain('outline: none !important;')
    expect(css).toContain(`${sel}:active:not(:disabled) {`)
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{ \[data-cg="r1"\][^}]*transition: transform 120ms ease, box-shadow 120ms ease;/)
  })

  it('targets the control of a field and skips pseudo rules while a state is forced', () => {
    const def = galleryItemById('input-outlined')!.build()
    const ctx = { variantId: def.defaultVariantId, sizeId: def.defaultSizeId, viewportWidth: 600 }
    expect(buildStateCss(def, ds, theme, { ...ctx, state: 'default' }, 'r2')).toContain(`[data-node="${def.root.id}"] .cg-control:focus-visible {`)
    expect(buildStateCss(def, ds, theme, { ...ctx, state: 'hover' }, 'r2')).toBe('')
  })

  it('drops values that could break out of the rule and refuses unsafe scopes', () => {
    const d0 = createComponent({ name: 'X', category: 'buttons', kind: 'button' })
    const evil = setVariantState(d0, d0.defaultVariantId, 'hover', { background: 'red; } body { display: none' })
    const css = buildStateCss(evil, ds, theme, { variantId: evil.defaultVariantId, sizeId: evil.defaultSizeId, state: 'default', viewportWidth: 600 }, 'r3')
    expect(css).not.toContain('body')
    expect(buildStateCss(d0, ds, theme, { variantId: d0.defaultVariantId, sizeId: d0.defaultSizeId, state: 'default', viewportWidth: 600 }, 'a"] *')).toBe('')
  })
})

describe('saving a customised style as a variant', () => {
  it('copies the customised look and its states under a new unique name', () => {
    const def = galleryItemById('btn-pill')!.build()
    const edited = setVariantState(setVariantStyle(def, def.defaultVariantId, 'base', { radius: '{radius.lg}' }), def.defaultVariantId, 'hover', { transform: 'translateY(-1px)' })
    const next = addVariant(edited, 'Campaign', def.defaultVariantId)
    const added = next.variants[next.variants.length - 1]
    expect(added.name).toBe('Campaign')
    expect(added.style.base.radius).toBe('{radius.lg}')
    expect(added.states.hover?.transform).toBe('translateY(-1px)')
    expect(addVariant(next, 'Campaign', def.defaultVariantId).variants.at(-1)?.name).toBe('Campaign 2')
    expect(validateComponent(next, ds, {}).errors).toBe(0)
    expect(generateCode(next, ds, {}).react).toContain('"campaign"')
  })

  it('older saved definitions without the new fields still load', () => {
    const legacy = JSON.parse(serializeComponent(templateById('primary-button')!.build())).component
    delete legacy.galleryId
    const warnings: string[] = []
    const loaded = normalizeComponent(legacy, warnings)
    expect(typeof loaded).toBe('object')
    if (typeof loaded === 'object') { expect(loaded.galleryId).toBeUndefined(); expect(validateComponent(loaded, ds, {}).errors).toBe(0) }
  })
})
