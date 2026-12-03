import { describe, expect, it } from 'vitest'
import { classifyComponent, classifyScan, withOverrides, type Classification } from './classify'
import { scanFiles } from './engine'
import type { ScannedComponent, SourceFile } from './types'
import { styleTraits, visualStyle } from './visualStyle'

const file = (path: string, content: string): SourceFile => ({ path, content })
const run = async (files: SourceFile[]) => (await scanFiles(files, { source: { kind: 'sample', label: 'fixture' } })).result
const byName = (list: ScannedComponent[], name: string) => list.find((c) => c.name === name)!

function stub(over: Partial<ScannedComponent>): ScannedComponent {
  return {
    id: `src/${over.name}.tsx#${over.name}`, name: 'X', file: `src/${over.name}.tsx`, line: 1, kind: 'function', exported: true, module: 'root',
    props: [], variants: [], dependencies: [], externalDependencies: [], styleFiles: [], tokenRefs: [], usages: [], usageCount: 0, modules: [],
    hooks: [], elements: {}, loc: 10, fingerprint: '', status: 'analyzed', notes: [], ...over,
  }
}

describe('category classification', () => {
  it('classifies a button from its name, markup and props, with high confidence', () => {
    const k = classifyComponent(stub({ name: 'Button', elements: { button: 1 }, props: [{ name: 'onClick', required: false }, { name: 'variant', required: false }] }))
    expect(k.category).toBe('action')
    expect(k.kind).toBe('Button')
    expect(k.confidence.label).toBe('high')
    expect(k.evidence.map((e) => e.signal)).toEqual(expect.arrayContaining(['name', 'markup', 'props']))
  })

  it('reads the last word of the name: DropdownMenu is an overlay, IconButton an icon button', () => {
    expect(classifyComponent(stub({ name: 'DropdownMenu' })).category).toBe('overlay')
    const ib = classifyComponent(stub({ name: 'IconButton', elements: { button: 1 } }))
    expect([ib.category, ib.kind]).toEqual(['action', 'Icon button'])
  })

  it('classifies from semantics and props when the name says nothing', () => {
    const k = classifyComponent(stub({ name: 'Thing', semantics: ['aria-modal', 'role=dialog', 'portal'], props: [{ name: 'open', required: false }, { name: 'onClose', required: false }] }))
    expect(k.category).toBe('overlay')
    expect(k.kind).toBe('Dialog')
  })

  it('does not force a weak or split component into a category', () => {
    const weak = classifyComponent(stub({ name: 'Foo', elements: { div: 1 }, props: [{ name: 'children', required: false }] }))
    expect(weak.category).toBeNull()
    expect(weak.uncertain).toMatch(/too weak/)
    expect(weak.alternatives[0]?.category).toBe('layout')
    const none = classifyComponent(stub({ name: 'Foo' }))
    expect(none.category).toBeNull()
    expect(none.uncertain).toMatch(/Nothing/)
  })

  it('treats only-SVG components and icon-package wrappers as icons', () => {
    expect(classifyComponent(stub({ name: 'Chevron', elements: { svg: 1, path: 1 } })).category).toBe('icon')
    expect(classifyComponent(stub({ name: 'Close', externalDependencies: [{ name: 'X', from: 'lucide-react' }] })).category).toBe('icon')
  })

  it('does not mistake a button wrapping an icon for an icon', () => {
    const k = classifyComponent(stub({ name: 'CloseButton', elements: { button: 1 }, externalDependencies: [{ name: 'X', from: 'lucide-react' }], props: [{ name: 'onClick', required: true }] }))
    expect([k.category, k.kind]).toEqual(['action', 'Icon button'])
    expect(k.alternatives.some((a) => a.category === 'icon')).toBe(false)
  })

  it('recognises pages as custom compositions', () => {
    const k = classifyComponent(stub({ name: 'OrdersPage', file: 'src/pages/orders/OrdersPage.tsx', loc: 300 }), 'route')
    expect(k.category).toBe('custom')
    expect(k.kind).toBe('Page')
  })

  it('lets a wrapper take after what it renders, and keeps corrections apart from evidence', async () => {
    const result = await run([
      file('src/ui/Button.tsx', `export function Button({ onClick, variant }: { onClick?: () => void; variant?: 'primary' | 'ghost' }) { return <button onClick={onClick} /> }`),
      file('src/features/Save.tsx', `import { Button } from '../ui/Button'\nexport function Save() { return <Button variant="primary" /> }`),
    ])
    const map = classifyScan(result)
    const save = map.get('src/features/Save.tsx#Save')!
    expect(save.evidence.some((e) => e.signal === 'children')).toBe(true)
    const corrected = withOverrides(map, { 'src/features/Save.tsx#Save': 'action', 'src/ui/Button.tsx#Button': 'none' })
    expect(corrected.get('src/features/Save.tsx#Save')).toMatchObject({ category: 'action', manual: true })
    expect(corrected.get('src/ui/Button.tsx#Button')).toMatchObject({ category: null, manual: true })
    expect(corrected.get('src/ui/Button.tsx#Button')!.evidence.length).toBeGreaterThan(0)
  })
})

describe('visual style identification', () => {
  const files = [
    file('package.json', JSON.stringify({ name: 'app', dependencies: { react: '^19.0.0', tailwindcss: '^4.0.0', 'lucide-react': '^1.0.0' } })),
    file('src/Pill.tsx', `export function PillButton({ children }: { children: React.ReactNode }) {
  return <button className="rounded-full bg-blue-600 px-4 hover:bg-blue-700 focus-visible:ring-2">{children}</button>
}`),
    file('src/Ghost.tsx', `export function GhostButton({ children }: { children: React.ReactNode }) {
  return <button className="rounded-md bg-transparent px-3 hover:bg-slate-100">{children}</button>
}`),
    file('src/Outline.tsx', `export function OutlineButton({ children }: { children: React.ReactNode }) {
  return <button className="rounded-sm border border-slate-300 px-3">{children}</button>
}`),
    file('src/IconBtn.tsx', `import { X } from 'lucide-react'
export function CloseButton({ onClick }: { onClick: () => void }) {
  return <button aria-label="Close" onClick={onClick} className="rounded-full p-2 hover:bg-slate-100"><X /></button>
}`),
    file('src/GlowBtn.tsx', `export function GlowButton() {
  return <button style={{ boxShadow: '0 0 16px rgba(124, 58, 237, 0.6)', background: 'linear-gradient(90deg, #7c3aed, #db2777)', borderRadius: 12 }}>Go</button>
}`),
    file('src/Card.tsx', `export function ProductCard({ onClick }: { onClick?: () => void }) {
  return <div onClick={onClick} className="rounded-xl border border-slate-200 shadow-lg hover:shadow-xl" />
}`),
    file('src/Glass.tsx', `export function GlassCard() {
  return <div className="rounded-2xl bg-white/10 backdrop-blur-md" />
}`),
    file('src/Tabs.tsx', `export function Tabs({ items }: { items: string[] }) {
  return <div role="tablist" className="flex">{items.map((i) => <button key={i} role="tab" className="border-b-2 border-transparent aria-selected:border-blue-600">{i}</button>)}</div>
}`),
    file('src/Select.tsx', `export function Select({ options, multiple, searchable }: { options: string[]; multiple?: boolean; searchable?: boolean }) {
  return <div className="relative rounded-md border"><ul role="listbox">{options.map((o) => <li key={o} role="option">{o}</li>)}</ul></div>
}`),
  ]

  const labelsOf = async (name: string) => {
    const result = await run(files)
    const map = classifyScan(result)
    const c = byName(result.components, name)
    return visualStyle(c, map.get(c.id) as Classification).labels.map((l) => l.id)
  }

  it('labels button shapes and fills from the classes, not the names', async () => {
    expect(await labelsOf('PillButton')).toEqual(expect.arrayContaining(['pill', 'filled']))
    expect(await labelsOf('GhostButton')).toEqual(expect.arrayContaining(['rounded', 'ghost']))
    expect(await labelsOf('OutlineButton')).toEqual(expect.arrayContaining(['rectangle', 'outlined']))
    expect(await labelsOf('OutlineButton')).not.toContain('filled')
    expect(await labelsOf('CloseButton')).toEqual(expect.arrayContaining(['pill', 'icon-only']))
    expect(await labelsOf('GlowButton')).toEqual(expect.arrayContaining(['gradient', 'glow', 'rounded']))
  })

  it('labels cards, tabs and dropdowns', async () => {
    expect(await labelsOf('ProductCard')).toEqual(expect.arrayContaining(['bordered', 'elevated', 'interactive']))
    expect(await labelsOf('GlassCard')).toEqual(expect.arrayContaining(['glass']))
    expect(await labelsOf('Tabs')).toEqual(expect.arrayContaining(['horizontal', 'underline']))
    expect(await labelsOf('Select')).toEqual(expect.arrayContaining(['searchable', 'multi-select', 'outlined', 'custom']))
  })

  it('says what is missing instead of guessing when there is no style information', () => {
    const c = stub({ name: 'Mystery', style: { decls: {}, sources: [], unmatched: ['el-button', 'el-button--primary'] }, externalDependencies: [{ name: 'ElButton', from: 'element-ui' }] })
    const v = visualStyle(c, undefined)
    expect(v.labels).toEqual([])
    expect(v.confidence).toBe('low')
    expect(v.gaps.join(' ')).toMatch(/not defined in any scanned stylesheet/)
    expect(v.gaps.join(' ')).toMatch(/element-ui/)
  })

  it('reads radius, fill and shadow traits', () => {
    const t = styleTraits({ style: { decls: { base: { 'border-radius': ['0.5rem'], 'background-color': ['rgba(255,255,255,.1)'], 'box-shadow': ['0 10px 30px rgba(0,0,0,.2)'] } }, sources: [] } })
    expect(t.radius).toMatchObject({ px: 8, shape: 'rounded' })
    expect(t.fill).toBe('translucent')
    expect(t.shadow).toBe('elevated')
  })
})
