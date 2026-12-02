import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { createComponent, createNode, generateCode, generateLibraryIndex, iconComponentName, setNodeStyle, setVariantStyle, templateById, makeRefNode, setInteractions, flatten } from '../engine'

const ds = createExampleSystem()
const HEX = /#[0-9a-f]{3,8}\b/i
const balanced = (src: string) => (src.match(/\{/g) ?? []).length === (src.match(/\}/g) ?? []).length && (src.match(/\(/g) ?? []).length === (src.match(/\)/g) ?? []).length

describe('generateCode: primary button', () => {
  const def = templateById('primary-button')!.build()
  const code = generateCode(def, ds, {})

  it('emits a typed React component with state props and semantics', () => {
    expect(code.react).toContain('export function ActionButton(')
    expect(code.react).toContain('export interface ActionButtonProps')
    expect(code.react).toContain(`export type ActionButtonVariant = "primary" | "secondary" | "tertiary" | "ghost" | "destructive" | "outline"`)
    expect(code.react).toContain(`export type ActionButtonSize = "xs" | "sm" | "md" | "lg" | "xl"`)
    expect(code.react).toContain(`variant = "primary"`)
    expect(code.react).toContain(`size = "md"`)
    expect(code.react).toContain('label = "Save changes"')
    expect(code.react).toContain('aria-busy={loading || undefined}')
    expect(code.react).toContain('disabled={disabled || undefined}')
    expect(code.react).toContain('data-state={dataState}')
    expect(code.react).toContain('<button type="button"')
    expect(code.react).toContain(`import './action-button.css'`)
    expect(code.react).not.toContain('eval')
    expect(code.react).not.toContain('useState')
    expect(balanced(code.react)).toBe(true)
  })

  it('emits token-only CSS with state selectors and no hex', () => {
    expect(code.css).toContain('.cg-action-button {')
    expect(code.css).toContain('.cg-action-button--primary {')
    expect(code.css).toContain('background: var(--color-interactive-primary);')
    expect(code.css).toContain('color: var(--color-text-on-primary);')
    expect(code.css).toContain('.cg-action-button--primary:hover, .cg-action-button--primary[data-state="hover"]')
    expect(code.css).toContain('.cg-action-button--primary:focus-visible, .cg-action-button--primary[data-state="focus"]')
    expect(code.css).toContain('box-shadow: 0 0 0 2px var(--color-focus-ring-offset), 0 0 0 4px var(--color-focus-ring);')
    expect(code.css).toContain('.cg-action-button--primary:disabled, .cg-action-button--primary.is-disabled, .cg-action-button--primary[data-state="disabled"]')
    expect(code.css).toContain('[aria-busy="true"]')
    expect(code.css).toContain('.cg-action-button--md {')
    expect(code.css).toContain('min-height: var(--sizing-control-md);')
    expect(code.css).toContain('tokens.css')
    expect(code.css).toContain('prefers-reduced-motion')
    expect(code.css).not.toMatch(HEX)
    expect(code.css).not.toContain('@media (min-width')
  })

  it('emits semantic HTML and docs plus five files', () => {
    expect(code.html).toContain('<button type="button" class="cg-action-button cg-action-button--primary cg-action-button--md" data-state="default">Save changes</button>')
    expect(code.docs).toContain('# Action button')
    expect(code.docs).toContain('| Primary |')
    expect(code.docs).toContain('`{color.interactive.primary}`')
    expect(code.docs).toContain('## Props')
    expect(code.files.map((f) => f.filename)).toEqual(['ActionButton.tsx', 'action-button.css', 'action-button.html', 'action-button.md', 'action-button.json'])
    expect(JSON.parse(code.files[4].content).component.slug).toBe('action-button')
  })

  it('is deterministic', () => {
    const again = generateCode(def, ds, {})
    expect(again).toEqual(code)
  })

  it('emits @media blocks when responsive layers exist', () => {
    const responsive = setVariantStyle(def, def.variants[0].id, 'md', { padding: '0 {spacing.6}' })
    const css = generateCode(setNodeStyle(responsive, responsive.root.id, 'lg', { width: '100%' }), ds).css
    expect(css).toContain('@media (min-width: 768px) {')
    expect(css).toContain('@media (min-width: 1024px) {')
    expect(css).toContain('padding: 0 var(--spacing-6);')
  })
})

describe('generateCode: profile card composition', () => {
  const def = templateById('profile-card')!.build()
  const code = generateCode(def, ds, {})

  it('renders the nested tree with semantic elements and lucide icons', () => {
    expect(code.react).toContain('export function ProfileCard(')
    expect(code.react).toContain('<article')
    expect(code.react).toContain('<h3')
    expect(code.react).toContain('role="img"')
    expect(code.react).toContain(`import { Mail } from 'lucide-react'`)
    expect(code.react).toContain('<Mail ')
    expect(code.react).toContain('name = "Jordan Diaz"')
    expect(code.react).toContain('{name}')
    expect(code.react).toContain('aria-busy={loading || undefined}')
    expect(balanced(code.react)).toBe(true)
    expect(code.html).toContain('<article class="cg-profile-card')
    expect(code.html).toContain('<h3 class="cg-profile-card__name-')
    expect(code.html).toContain('data-icon="mail"')
    expect(code.css).toContain('gap: var(--spacing-3);')
    expect(code.css).toContain('align-items: center;')
    expect(code.css).not.toMatch(HEX)
  })
})

describe('generateCode: interactions, refs and other kinds', () => {
  it('compiles dropdown, tabs and dialog interactions to local state', () => {
    const dropdown = generateCode(templateById('dropdown-menu')!.build(), ds)
    expect(dropdown.react).toContain('const [open, setOpen] = useState(false)')
    expect(dropdown.react).toContain('aria-expanded={open}')
    expect(dropdown.react).toContain('hidden={!open}')
    expect(dropdown.react).toContain('onClick={() => setOpen((v) => !v)}')
    expect(dropdown.react).toContain('role="menu"')
    expect(dropdown.html).toContain(' hidden')
    expect(balanced(dropdown.react)).toBe(true)

    const tabs = generateCode(templateById('tabs')!.build(), ds)
    expect(tabs.react).toContain('role="tablist"')
    expect(tabs.react).toContain('aria-selected={activeTab === 0}')
    expect(tabs.react).toContain('onKeyDown={onTabKeyDown}')
    expect(tabs.react).toContain(`e.key === 'ArrowRight'`)
    expect(tabs.html).toContain('aria-selected="true"')
    expect(tabs.html).toContain('role="tabpanel"')
    expect(balanced(tabs.react)).toBe(true)

    const dialogNode = createNode('dialog', { content: { title: 'Confirm' } })
    const trigger = createNode('button', { content: { label: 'Open' } })
    let def = createComponent({ name: 'Confirm dialog', category: 'feedback', root: createNode('stack', { children: [trigger, dialogNode] }) })
    def = setInteractions(def, trigger.id, [{ id: 'ix', trigger: 'click', type: 'open-dialog', target: dialogNode.id }])
    const dialog = generateCode(def, ds)
    expect(dialog.react).toContain('useRef<HTMLDialogElement>(null)')
    expect(dialog.react).toContain('dialogRef.current?.showModal()')
    expect(dialog.react).toContain('<dialog')
    expect(dialog.react).toContain('aria-haspopup="dialog"')
    expect(balanced(dialog.react)).toBe(true)

    const pressedBtn = createNode('button', { content: { label: 'Pin' } })
    let pressed = createComponent({ name: 'Pin', category: 'buttons', root: pressedBtn })
    pressed = setInteractions(pressed, pressedBtn.id, [{ id: 'ix', trigger: 'click', type: 'toggle-pressed' }])
    expect(generateCode(pressed, ds).react).toContain('aria-pressed={pressed}')

    const field = createNode('input', { content: { label: 'Name' } })
    let value = createComponent({ name: 'Name field', category: 'inputs', root: field })
    value = setInteractions(value, field.id, [{ id: 'ix', trigger: 'change', type: 'set-value' }])
    const valueCode = generateCode(value, ds).react
    expect(valueCode).toContain('value={value}')
    expect(valueCode).toContain('onChange={(e) => setValue(e.target.value)}')
    expect(valueCode).toContain('<label')
    expect(valueCode).toContain('htmlFor=')
  })

  it('renders table, progress, breadcrumb, pagination, toggle and checkbox semantics', () => {
    const table = generateCode(templateById('data-table')!.build(), ds)
    expect(table.html).toContain('<th scope="col">')
    expect(table.html).toContain('<caption>')
    const progress = generateCode(templateById('progress')!.build(), ds)
    expect(progress.react).toContain('role="progressbar"')
    expect(progress.react).toContain('aria-valuenow={value}')
    expect(progress.html).toContain('style="width: 64%"')
    const crumb = generateCode(templateById('breadcrumb')!.build(), ds)
    expect(crumb.html).toContain('<nav class="cg-breadcrumb cg-breadcrumb--default cg-breadcrumb--md" data-state="default" aria-label="Breadcrumb">')
    expect(crumb.html).toContain('aria-current="page"')
    const pager = generateCode(templateById('pagination')!.build(), ds)
    expect(pager.react).toContain(`aria-current={page === 2 ? 'page' : undefined}`)
    expect(pager.html).toContain('aria-label="Previous page"')
    const toggle = generateCode(templateById('toggle-row')!.build(), ds)
    expect(toggle.react).toContain('role="switch"')
    expect(toggle.react).toContain('aria-checked={checked}')
    const checkbox = generateCode(templateById('checkbox-row')!.build(), ds)
    expect(checkbox.react).toContain('type="checkbox"')
    expect(checkbox.react).toContain('checked={checked}')
    const alert = generateCode(templateById('alert')!.build(), ds)
    expect(alert.react).toContain('role="alert"')
    expect(alert.react).toContain(`import { TriangleAlert } from 'lucide-react'`)
    const img = generateCode(templateById('product-card')!.build(), ds)
    expect(img.react).toContain('<img ')
    expect(img.react).toContain('alt={imageAlt}')
  })

  it('expands refs through the library before generating', () => {
    const button = templateById('primary-button')!.build()
    const card = createComponent({ name: 'Card with button', category: 'cards', root: createNode('card', { children: [makeRefNode(button.id, button.variants[1].id)] }) })
    const code = generateCode(card, ds, { [button.id]: button })
    expect(code.react).toContain('<button type="button"')
    expect(code.css).toContain('background: var(--color-interactive-neutral);')
    expect(generateCode(card, ds, {}).react).toContain('Missing component')
  })

  it('maps icon names to lucide exports', () => {
    expect(iconComponentName('arrow-right')).toBe('ArrowRight')
    expect(iconComponentName('edit')).toBe('SquarePen')
    expect(iconComponentName('more-horizontal')).toBe('Ellipsis')
    expect(iconComponentName('x')).toBe('X')
  })

  it('escapes text content safely', () => {
    const def = createComponent({ name: 'Weird', category: 'custom', root: createNode('text', { content: { label: 'Use {braces} & <tags>' } }) })
    const code = generateCode(def, ds)
    expect(code.react).toContain('Use &#123;braces&#125; &amp; &lt;tags&gt;')
    expect(code.html).toContain('Use {braces} &amp; &lt;tags&gt;')
    expect(balanced(code.react)).toBe(true)
  })

  it('writes a sorted barrel index', () => {
    const a = templateById('primary-button')!.build()
    const b = templateById('basic-card')!.build()
    const index = generateLibraryIndex([a, b])
    expect(index.indexOf("from './ActionButton'")).toBeLessThan(index.indexOf("from './BasicCard'"))
    expect(index).toContain('export { ActionButton }')
    expect(index).toContain('export type { BasicCardProps, BasicCardVariant, BasicCardSize, BasicCardState }')
    expect(generateLibraryIndex([])).toContain('export {}')
    expect(flatten(b.root).length).toBeGreaterThan(1)
  })
})
