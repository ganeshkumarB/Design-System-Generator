import { describe, expect, it } from 'vitest'
import { comp, file, ids, scan } from './helpers'

describe('small React app', () => {
  const files = [
    file('src/main.tsx', `import { createRoot } from 'react-dom/client'\nimport App from './App'\ncreateRoot(document.getElementById('root')!).render(<App />)\n`),
    file('src/App.tsx', `
import { useState } from 'react'
import { Header } from './components/Header'
import Counter from './components/Counter'
import './App.css'

export default function App() {
  const [n, setN] = useState(0)
  return (
    <main className="p-4 bg-white">
      <Header title="Hello" />
      <Counter value={n} onChange={setN} />
      <Counter value={n} onChange={setN} step={2} />
    </main>
  )
}
`),
    file('src/App.css', `.app { color: var(--color-text); background: #fafafa; }\n`),
    file('src/components/Header.tsx', `
interface HeaderProps {
  /** Page title */
  title: string
  subtitle?: string
}
export function Header({ title, subtitle = 'none' }: HeaderProps) {
  return <header><h1>{title}</h1>{subtitle && <p style={{ color: 'var(--muted)' }}>{subtitle}</p>}</header>
}
`),
    file('src/components/Counter.tsx', `
import { useCallback } from 'react'
type Props = { value: number; onChange: (n: number) => void; step?: number }
const Counter = ({ value, onChange, step = 1 }: Props) => {
  const inc = useCallback(() => onChange(value + step), [value, step, onChange])
  return <button type="button" onClick={inc}>{value}</button>
}
export default Counter
`),
  ]

  it('finds components, props, hooks, usages and dependencies', async () => {
    const { result } = await scan(files)
    expect(ids(result)).toEqual(['src/App.tsx#App', 'src/components/Counter.tsx#Counter', 'src/components/Header.tsx#Header'])
    const header = comp(result, 'src/components/Header.tsx#Header')
    expect(header).toMatchObject({ kind: 'function', exported: true, exportName: 'Header', line: 7, usageCount: 1, status: 'analyzed' })
    expect(header.props).toEqual([
      { name: 'title', type: 'string', required: true, description: 'Page title' },
      { name: 'subtitle', type: 'string', required: false, defaultValue: "'none'" },
    ])
    expect(header.elements).toEqual({ header: 1, h1: 1, p: 1 })
    expect(header.tokenRefs).toContainEqual({ kind: 'css-var', value: '--muted', count: 1 })
    expect(header.usages[0]).toMatchObject({ file: 'src/App.tsx', line: 11, inComponent: 'src/App.tsx#App', props: ['title'] })

    const counter = comp(result, 'src/components/Counter.tsx#Counter')
    expect(counter).toMatchObject({ kind: 'arrow', exported: true, exportName: 'default', usageCount: 2 })
    expect(counter.hooks).toEqual(['useCallback'])
    expect(counter.props.map((p) => [p.name, p.required, p.defaultValue])).toEqual([['value', true, undefined], ['onChange', true, undefined], ['step', false, '1']])
    expect(counter.usages.map((u) => u.props)).toEqual([['value', 'onChange'], ['value', 'onChange', 'step']])

    const app = comp(result, 'src/App.tsx#App')
    expect(app.dependencies).toEqual(['src/components/Counter.tsx#Counter', 'src/components/Header.tsx#Header'])
    expect(app.hooks).toEqual(['useState'])
    expect(app.styleFiles).toEqual(['src/App.css'])
    expect(app.tokenRefs).toEqual(expect.arrayContaining([
      { kind: 'css-var', value: '--color-text', count: 1 },
      { kind: 'hex-literal', value: '#fafafa', count: 1 },
      { kind: 'tailwind-class', value: 'p-4', count: 1 },
      { kind: 'tailwind-class', value: 'bg-white', count: 1 },
    ]))
    // Rendered from main.tsx outside any component
    expect(app.usageCount).toBe(1)
    expect(app.usages[0].inComponent).toBeUndefined()
    expect(result.unused).toEqual([])
    expect(result.stats).toMatchObject({ files: 5, parsedFiles: 5, components: 3, exportedComponents: 3, usages: 4 })
  })

  it('reports progress through every phase', async () => {
    const phases: string[] = []
    await scan(files, { onProgress: (p) => { if (phases[phases.length - 1] !== p.phase) phases.push(p.phase) } })
    expect(phases).toEqual(['reading', 'parsing', 'linking', 'done'])
  })
})

describe('TypeScript component library with barrels', () => {
  const files = [
    file('package.json', `{ "name": "@acme/ui", "main": "dist/index.js", "dependencies": { "react": "^19.0.0", "@radix-ui/react-dialog": "^1.0.0" } }`),
    file('src/index.ts', `export * from './components'\nexport { default as Spinner } from './components/Spinner'\nexport type { ButtonProps } from './components/Button/Button'\n`),
    file('src/components/index.ts', `export * from './Button'\nexport { Card as Panel } from './Card'\nexport * from './Modal'\n`),
    file('src/components/Button/index.ts', `export { Button } from './Button'\nexport type { ButtonProps } from './Button'\n`),
    file('src/components/Button/types.ts', `export type ButtonTone = 'neutral' | 'brand' | 'danger'\nexport enum ButtonShape { Square = 'square', Pill = 'pill' }\n`),
    file('src/components/Button/Button.tsx', `
import type { ButtonHTMLAttributes } from 'react'
import type { ButtonTone } from './types'
import { ButtonShape } from './types'
import { Spinner } from '../../index'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: ButtonTone
  shape?: ButtonShape
  loading?: boolean
}
export const Button = ({ tone = 'neutral', loading, children, ...rest }: ButtonProps) => (
  <button data-tone={tone} {...rest}>{loading ? <Spinner /> : children}</button>
)
`),
    file('src/components/Card.tsx', `
import { Button } from './Button'
import type { ButtonProps } from '.'
export function Card(props: { title: string; action?: ButtonProps }) {
  return <section><h2>{props.title}</h2><Button {...props.action}>Go</Button></section>
}
`),
    file('src/components/Spinner.tsx', `export default function Spinner() { return <span role="status" aria-label="Loading" /> }\n`),
    file('src/components/Modal.tsx', `
import * as Dialog from '@radix-ui/react-dialog'
import { Panel } from './index'
import type { ModalProps } from './modal-types'
export function Modal({ open, children }: ModalProps) {
  return <Dialog.Root open={open}><Dialog.Content><Panel title="x" />{children}</Dialog.Content></Dialog.Root>
}
`),
    file('src/components/modal-types.ts', `import type { ReactNode } from 'react'\nexport interface ModalProps { open: boolean; children?: ReactNode; size?: 'sm' | 'lg' }\n`),
  ]

  it('follows re-exports through barrels to the defining file', async () => {
    const { result } = await scan(files)
    const button = comp(result, 'src/components/Button/Button.tsx#Button')
    expect(button.usages.map((u) => u.file)).toEqual(['src/components/Card.tsx'])
    // Spinner is imported through the package entry (a circular barrel) and still resolves
    const spinner = comp(result, 'src/components/Spinner.tsx#Spinner')
    expect(spinner.usages.map((u) => [u.file, u.inComponent])).toEqual([['src/components/Button/Button.tsx', 'src/components/Button/Button.tsx#Button']])
    // `Panel` is `Card` renamed in a barrel
    const card = comp(result, 'src/components/Card.tsx#Card')
    expect(card.usages.map((u) => u.file)).toEqual(['src/components/Modal.tsx'])
    expect(card.dependencies).toEqual(['src/components/Button/Button.tsx#Button'])
  })

  it('resolves imported unions, enums and props types, and records package components', async () => {
    const { result } = await scan(files)
    const button = comp(result, 'src/components/Button/Button.tsx#Button')
    expect(button.props.find((p) => p.name === 'tone')).toMatchObject({ values: ['neutral', 'brand', 'danger'], defaultValue: "'neutral'", required: false })
    expect(button.variants).toEqual([
      { prop: 'tone', values: ['neutral', 'brand', 'danger'], source: 'union-type' },
      { prop: 'shape', values: ['square', 'pill'], source: 'enum' },
    ])
    expect(button.notes).toContain('Also accepts native element attributes (ButtonHTMLAttributes)')
    expect(button.status).toBe('analyzed')

    const modal = comp(result, 'src/components/Modal.tsx#Modal')
    expect(modal.props.map((p) => p.name)).toEqual(['open', 'children', 'size'])
    expect(modal.variants).toEqual([{ prop: 'size', values: ['sm', 'lg'], source: 'union-type' }])
    expect(modal.status).toBe('analyzed')
    expect(modal.externalDependencies).toEqual([
      { name: 'Dialog.Root', from: '@radix-ui/react-dialog' },
      { name: 'Dialog.Content', from: '@radix-ui/react-dialog' },
    ])
  })

  it('treats components exported from the package entry as low-confidence unused', async () => {
    const { result } = await scan(files)
    expect(result.unused).toEqual([
      { id: 'src/components/Modal.tsx#Modal', confidence: 'low', reason: 'Exported from the entry barrel src/index.ts; it may be used outside the scanned code' },
    ])
  })
})

describe('product modules', () => {
  const page = (name: string, extra = '') => `import { Button } from '@/components/Button'\n${extra}\nexport default function ${name}() { return <div><Button variant="primary">Save</Button><Button>Cancel</Button></div> }\n`
  const files = [
    file('tsconfig.json', `{\n  // aliases\n  "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"], }, },\n}`),
    file('src/components/Button.tsx', `export function Button({ variant = 'secondary', children }: { variant?: 'primary' | 'secondary'; children?: React.ReactNode }) { return <button className={variant}>{children}</button> }\n`),
    file('src/pages/dashboard/DashboardPage.tsx', page('DashboardPage')),
    file('src/pages/dashboard/widgets/Chart.tsx', `import { Button } from '../../../components/Button'\nexport function Chart() { return <figure><Button>Zoom</Button></figure> }\n`),
    file('src/pages/reports/ReportsPage.tsx', page('ReportsPage')),
    file('src/pages/user-management/UsersPage.tsx', page('UsersPage')),
    file('src/pages/Settings.tsx', page('Settings')),
    file('src/features/billing/InvoiceList.tsx', `export function InvoiceList() { return <ul><li>none</li></ul> }\n`),
    file('src/router.tsx', `
import { lazy } from 'react'
import { createBrowserRouter, Route, Routes } from 'react-router-dom'
import DashboardPage from '@/pages/dashboard/DashboardPage'
import ReportsPage from '@/pages/reports/ReportsPage'
const UsersPage = lazy(() => import('./pages/user-management/UsersPage'))
const Settings = lazy(() => import('@/pages/Settings'))
export const router = createBrowserRouter([
  { path: '/', element: <DashboardPage /> },
  { path: '/reports', children: [{ path: 'weekly', Component: ReportsPage }] },
  { path: '/users', element: <UsersPage /> },
  { path: '/settings', Component: Settings },
])
export function LegacyRoutes() {
  return <Routes><Route path="/legacy"><Route path="reports" element={<ReportsPage />} /></Route></Routes>
}
`),
  ]

  it('maps the shared Button to every module that uses it, exactly', async () => {
    const { result } = await scan(files)
    const button = comp(result, 'src/components/Button.tsx#Button')
    expect(button.module).toBe('src/components')
    expect(button.usageCount).toBe(9)
    expect(button.modules).toEqual(['src/pages/dashboard', 'src/pages/Settings', 'src/pages/reports', 'src/pages/user-management'])
    const perModule = Object.fromEntries(button.modules.map((m) => [m, button.usages.filter((u) => u.module === m).length]))
    expect(perModule).toEqual({ 'src/pages/dashboard': 3, 'src/pages/Settings': 2, 'src/pages/reports': 2, 'src/pages/user-management': 2 })
    expect(button.usages.filter((u) => u.props.includes('variant'))).toHaveLength(4)
  })

  it('derives modules, kinds, names and routes', async () => {
    const { result } = await scan(files)
    expect(result.modules.map((m) => [m.id, m.name, m.kind, m.files])).toEqual([
      ['src/pages/Settings', 'Settings', 'route', 1],
      ['src/pages/dashboard', 'Dashboard', 'route', 2],
      ['src/pages/reports', 'Reports', 'route', 1],
      ['src/pages/user-management', 'User Management', 'route', 1],
      ['src/features/billing', 'Billing', 'feature', 1],
      ['src/components', 'Components', 'shared', 1],
      ['src', 'Root', 'root', 1],
    ])
    const byId = Object.fromEntries(result.modules.map((m) => [m.id, m]))
    expect(byId['src/pages/dashboard'].routes).toEqual(['/'])
    expect(byId['src/pages/reports'].routes).toEqual(['/legacy/reports', '/reports/weekly'])
    expect(byId['src/pages/user-management'].routes).toEqual(['/users'])
    expect(byId['src/pages/Settings'].routes).toEqual(['/settings'])
    expect(byId['src'].routes).toEqual(['/legacy', '/reports'])
    expect(byId['src/pages/dashboard'].uses).toEqual(['src/components/Button.tsx#Button'])
    expect(byId['src/pages/dashboard'].components).toEqual(['src/pages/dashboard/DashboardPage.tsx#DashboardPage', 'src/pages/dashboard/widgets/Chart.tsx#Chart'])
    expect(byId['src'].uses).toEqual([
      'src/pages/Settings.tsx#Settings', 'src/pages/dashboard/DashboardPage.tsx#DashboardPage',
      'src/pages/reports/ReportsPage.tsx#ReportsPage', 'src/pages/user-management/UsersPage.tsx#UsersPage',
    ])
  })

  it('counts lazy routes and route-config components as usages', async () => {
    const { result } = await scan(files)
    // lazy binding rendered as JSX: one usage, at the JSX
    expect(comp(result, 'src/pages/user-management/UsersPage.tsx#UsersPage').usages.map((u) => u.line)).toEqual([11])
    // lazy binding passed as `Component:` in a route object
    expect(comp(result, 'src/pages/Settings.tsx#Settings').usageCount).toBe(1)
    // `Component: ReportsPage` plus `<Route element={<ReportsPage />}>`
    expect(comp(result, 'src/pages/reports/ReportsPage.tsx#ReportsPage').usages.map((u) => [u.line, u.inComponent])).toEqual([[10, undefined], [15, 'src/router.tsx#LegacyRoutes']])
    expect(result.unused.map((u) => [u.id, u.confidence])).toEqual([
      ['src/features/billing/InvoiceList.tsx#InvoiceList', 'high'],
      ['src/pages/dashboard/widgets/Chart.tsx#Chart', 'high'],
      ['src/router.tsx#LegacyRoutes', 'high'],
    ])
  })

  it('counts lazy() calls that are not bound to a name, including named exports', async () => {
    const { result } = await scan([
      file('src/pages/A.tsx', `export default function A() { return <div>a</div> }\n`),
      file('src/pages/B.tsx', `export function B() { return <div>b</div> }\nexport function BHelper() { return <i /> }\n`),
      file('src/App.tsx', `import { lazy } from 'react'\nconst pages = {\n  a: lazy(() => import('./pages/A')),\n  b: lazy(() => import('./pages/B').then((m) => ({ default: m.B }))),\n}\nexport default function App({ id }: { id: 'a' | 'b' }) { const Page = pages[id]; return <Page /> }\n`),
    ])
    expect(comp(result, 'src/pages/A.tsx#A').usages).toEqual([{ file: 'src/App.tsx', line: 3, column: 17, module: 'src', props: [] }])
    expect(comp(result, 'src/pages/B.tsx#B').usageCount).toBe(1)
    expect(result.unused.map((u) => u.id)).toEqual(['src/App.tsx#App', 'src/pages/B.tsx#BHelper'])
  })

  it('resolves tsconfig path aliases (JSONC with comments and trailing commas)', async () => {
    const { result } = await scan(files)
    expect(result.warnings.join('\n')).not.toMatch(/could not be matched|by convention/)
    // Without the tsconfig the same imports resolve by convention, with a warning
    const second = await scan(files.filter((f) => f.path !== 'tsconfig.json'))
    expect(comp(second.result, 'src/components/Button.tsx#Button').usageCount).toBe(9)
    expect(second.result.warnings.join('\n')).toMatch(/by convention/)
  })
})

describe('monorepo and Next.js conventions', () => {
  it('treats a page re-exported by a Next.js route file as rendered by the framework', async () => {
    const { result } = await scan([
      file('package.json', `{ "name": "web", "dependencies": { "next": "15.0.0", "react": "19" } }`),
      file('tsconfig.json', `{ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["./src/*"] } } }`),
      file('src/pages/app/index.tsx', `export { DashboardPage as default } from '@/app/pages/dashboard'\n`),
      file('src/app/pages/dashboard.tsx', `export const DashboardPage = () => <main>Dashboard</main>\n`),
      file('src/app/pages/orphan.tsx', `export const OrphanPage = () => <main>Orphan</main>\n`),
    ])
    const unused = Object.fromEntries(result.unused.map((u) => [u.id, u]))
    expect(unused['src/app/pages/dashboard.tsx#DashboardPage']).toMatchObject({ confidence: 'low' })
    expect(unused['src/app/pages/dashboard.tsx#DashboardPage'].reason).toContain('src/pages/app/index.tsx')
    expect(unused['src/app/pages/orphan.tsx#OrphanPage']).toMatchObject({ confidence: 'high' })
  })

  it('resolves workspace packages, baseUrl and file-system routes', async () => {
    const { result } = await scan([
      file('packages/ui/package.json', `{ "name": "@acme/ui", "main": "./dist/index.js" }`),
      file('packages/ui/src/index.ts', `export { Badge } from './Badge'\nexport { Unused } from './Unused'\n`),
      file('packages/ui/src/Badge.tsx', `export const Badge = ({ label }: { label: string }) => <span>{label}</span>\n`),
      file('packages/ui/src/Unused.tsx', `export const Unused = () => <i>unused</i>\n`),
      file('apps/web/package.json', `{ "name": "web", "dependencies": { "next": "15.0.0", "@acme/ui": "workspace:*", "react": "19" } }`),
      file('apps/web/tsconfig.json', `{ "compilerOptions": { "baseUrl": "." } }`),
      file('apps/web/app/layout.tsx', `export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html> }\n`),
      file('apps/web/app/page.tsx', `import { Badge } from '@acme/ui'\nexport default function Page() { return <Badge label="home" /> }\n`),
      file('apps/web/app/(shop)/orders/[id]/page.tsx', `import { OrderCard } from 'lib/OrderCard'\nexport default function Page() { return <OrderCard /> }\n`),
      file('apps/web/lib/OrderCard.tsx', `import { Badge } from '@acme/ui'\nexport function OrderCard() { return <div><Badge label="order" /></div> }\n`),
    ])
    expect(comp(result, 'packages/ui/src/Badge.tsx#Badge').usages.map((u) => u.file)).toEqual(['apps/web/app/page.tsx', 'apps/web/lib/OrderCard.tsx'])
    expect(comp(result, 'apps/web/lib/OrderCard.tsx#OrderCard').usageCount).toBe(1)
    const modules = Object.fromEntries(result.modules.map((m) => [m.id, m]))
    expect(modules['apps/web/app']).toMatchObject({ name: 'Web / App', kind: 'route', routes: ['/'] })
    expect(modules['apps/web/app/(shop)/orders']).toMatchObject({ name: 'Web / Orders', kind: 'route', routes: ['/orders/[id]'] })
    expect(modules['apps/web/lib']).toMatchObject({ kind: 'shared' })
    expect(modules['packages/ui/src']).toMatchObject({ name: 'Ui', kind: 'root' })
    expect(result.unused.map((u) => [u.id, u.confidence]).sort()).toEqual([
      ['apps/web/app/(shop)/orders/[id]/page.tsx#Page', 'low'],
      ['apps/web/app/layout.tsx#RootLayout', 'low'],
      ['apps/web/app/page.tsx#Page', 'low'],
      ['packages/ui/src/Unused.tsx#Unused', 'low'],
    ])
    // Next page files all export `Page`; that is a convention, not a duplicate
    expect(result.duplicates.filter((d) => d.reason === 'same-name')).toEqual([])
  })
})

describe('duplicates', () => {
  const card = (name: string, extra = '') => `export function ${name}({ title, body, footer${extra ? ', ' + extra : ''} }: { title: string; body: string; footer?: string${extra ? `; ${extra}?: string` : ''} }) {\n  return <article className="card"><header><h3>{title}</h3></header><p>{body}</p><footer>{footer}</footer></article>\n}\n`
  it('flags same name, identical structure and similar components, and skips trivial ones', async () => {
    const { result } = await scan([
      file('src/features/orders/Card.tsx', card('Card')),
      file('src/features/billing/Card.tsx', `export function Card({ label }: { label: string }) { return <div><strong>{label}</strong><em>!</em></div> }\n`),
      file('src/features/users/ProfileTile.tsx', card('ProfileTile')),
      file('src/features/users/InfoPanel.tsx', card('InfoPanel')),
      file('src/features/users/Dot.tsx', `export const Dot = () => <span />\n`),
      file('src/features/users/Pip.tsx', `export const Pip = () => <span />\n`),
      file('src/features/a/ListA.tsx', `export function ListA({ items, title, empty, onPick, dense }: any) { return <section><h2>{title}</h2><ul className={dense}><li onClick={onPick}>{items}</li></ul><p>{empty}</p><footer><small>a</small></footer></section> }\n`),
      file('src/features/b/ListB.tsx', `export function ListB({ items, title, empty, onPick, dense }: any) { return <section><h2>{title}</h2><ul className={dense}><li onClick={onPick}>{items}</li></ul><p>{empty}</p><footer><small>a</small><b>!</b></footer></section> }\n`),
    ])
    const byReason = (r: string) => result.duplicates.filter((d) => d.reason === r)
    expect(byReason('same-name').map((d) => d.components)).toEqual([['src/features/billing/Card.tsx#Card', 'src/features/orders/Card.tsx#Card']])
    expect(byReason('same-name')[0].similarity).toBeLessThan(1)
    expect(byReason('same-structure').map((d) => d.components)).toEqual([[
      'src/features/orders/Card.tsx#Card', 'src/features/users/InfoPanel.tsx#InfoPanel', 'src/features/users/ProfileTile.tsx#ProfileTile',
    ]])
    expect(byReason('same-structure')[0]).toMatchObject({ similarity: 1 })
    expect(byReason('similar').map((d) => d.components)).toEqual([['src/features/a/ListA.tsx#ListA', 'src/features/b/ListB.tsx#ListB']])
    expect(byReason('similar')[0].similarity).toBeGreaterThanOrEqual(0.8)
    expect(byReason('similar')[0].similarity).toBeLessThan(1)
    // Dot and Pip are identical but trivially small
    expect(result.duplicates.flatMap((d) => d.components).some((id) => /Dot|Pip/.test(id))).toBe(false)
    for (const d of result.duplicates) expect(d.explanation.length).toBeGreaterThan(20)
    expect(result.stats.duplicateGroups).toBe(3)
  })
})

describe('unused components', () => {
  it('grades confidence by how the component could still be reached', async () => {
    const { result } = await scan([
      file('src/index.ts', `export { PublicThing } from './lib/PublicThing'\n`),
      file('src/lib/PublicThing.tsx', `export const PublicThing = () => <div>public</div>\n`),
      file('src/lib/Widgets.tsx', `
function PrivateHelper() { return <i>never rendered</i> }
function UsedHelper() { return <b>used</b> }
export function ExportedUnused() { return <div><UsedHelper /></div> }
export function PassedAsValue() { return <div>value</div> }
export function StoryOnly() { return <div>story</div> }
export function Recursive({ depth }: { depth: number }) { return depth ? <Recursive depth={depth - 1} /> : null }
`),
      file('src/lib/registry.ts', `import { PassedAsValue } from './Widgets'\nexport const registry = { a: PassedAsValue }\n`),
      file('src/lib/Widgets.stories.tsx', `import { StoryOnly } from './Widgets'\nexport const Demo = () => <StoryOnly />\nexport default { title: 'x' }\n`),
      file('src/lib/__tests__/Widgets.test.tsx', `import { StoryOnly } from '../Widgets'\nfunction Harness() { return <StoryOnly /> }\nrender(<Harness />)\n`),
      file('src/lib/Loaded.tsx', `export default function Loaded() { return <div>dyn</div> }\n`),
      file('src/lib/loader.ts', `export const load = () => import('./Loaded')\n`),
    ])
    const unused = Object.fromEntries(result.unused.map((u) => [u.id.split('#')[1], u]))
    expect(Object.keys(unused).sort()).toEqual(['ExportedUnused', 'Loaded', 'PassedAsValue', 'PrivateHelper', 'PublicThing', 'Recursive', 'StoryOnly'])
    expect(unused.PrivateHelper).toMatchObject({ confidence: 'high', reason: 'Not exported and never rendered in its own file' })
    expect(unused.ExportedUnused).toMatchObject({ confidence: 'high', reason: 'Exported but never imported or rendered in the scanned code' })
    expect(unused.Recursive.confidence).toBe('high')
    expect(unused.PassedAsValue.confidence).toBe('medium')
    expect(unused.StoryOnly).toMatchObject({ confidence: 'medium' })
    expect(unused.StoryOnly.reason).toMatch(/tests or stories \(2 references\)/)
    expect(unused.Loaded.confidence).toBe('medium')
    expect(unused.PublicThing.confidence).toBe('low')
    // Story and test components are not product components
    expect(result.components.some((c) => /stories|__tests__/.test(c.file))).toBe(false)
    expect(comp(result, 'src/lib/Widgets.tsx#StoryOnly').usageCount).toBe(0)
    expect(comp(result, 'src/lib/Widgets.tsx#Recursive').usageCount).toBe(0)
  })

  it('downgrades confidence when an import that could be the component is unresolvable', async () => {
    const { result } = await scan([
      file('package.json', `{ "name": "app", "dependencies": { "react": "19" } }`),
      file('src/ui/Fancy.tsx', `export function Fancy() { return <div>fancy</div> }\n`),
      file('src/screens/Home.tsx', `import { Fancy } from '@ui/Fancy'\nimport { Gone } from './gone'\nexport default function Home() { return <Fancy><Gone /></Fancy> }\n`),
      file('src/main.tsx', `import Home from './screens/Home'\nrender(<Home />)\n`),
    ])
    expect(result.unused).toEqual([{ id: 'src/ui/Fancy.tsx#Fancy', confidence: 'medium', reason: 'An import of Fancy from "@ui/Fancy" could not be resolved to a file; it may refer to this component' }])
    expect(result.warnings.join('\n')).toMatch(/2 import sources could not be matched/)
  })
})

describe('component forms', () => {
  it('handles nested and compound components', async () => {
    const { result } = await scan([
      file('src/ui/Tabs.tsx', `
import { createContext } from 'react'
const Ctx = createContext(null)
function TabsRoot({ children }: { children: React.ReactNode }) { return <div role="tablist"><Ctx.Provider value={null}>{children}</Ctx.Provider></div> }
function TabsList({ children }: { children: React.ReactNode }) { return <ul>{children}</ul> }
export const Tabs = Object.assign(TabsRoot, { List: TabsList })
Tabs.Trigger = function TabsTrigger({ label }: { label: string }) { return <li><button type="button">{label}</button></li> }
`),
      file('src/ui/Menu.tsx', `
const MenuRoot = ({ children }: any) => <nav>{children}</nav>
const MenuItem = ({ children }: any) => <a href="/x">{children}</a>
export const Menu = { Root: MenuRoot, Item: MenuItem }
`),
      file('src/ui/index.ts', `export * as UI from './Tabs'\nexport * from './Menu'\n`),
      file('src/screens/Page.tsx', `
import { Tabs } from '../ui/Tabs'
import * as M from '../ui/Menu'
import { UI, Menu } from '../ui'
function Row({ Icon, as: Tag = 'div' }: { Icon: React.ComponentType; as?: any }) { return <Tag><Icon /></Tag> }
export function Page() {
  const Tabs2 = Tabs
  return (
    <Tabs>
      <Tabs.List><Tabs.Trigger label="a" /><Tabs.Trigger label="b" /></Tabs.List>
      <UI.Tabs.List />
      <M.Menu.Root><Menu.Item>x</Menu.Item></M.Menu.Root>
      <Row Icon={Tabs2} />
    </Tabs>
  )
}
`),
    ])
    expect(ids(result)).toEqual([
      'src/screens/Page.tsx#Page', 'src/screens/Page.tsx#Row',
      'src/ui/Menu.tsx#MenuItem', 'src/ui/Menu.tsx#MenuRoot',
      'src/ui/Tabs.tsx#Tabs', 'src/ui/Tabs.tsx#Tabs.Trigger', 'src/ui/Tabs.tsx#TabsList',
    ])
    expect(comp(result, 'src/ui/Tabs.tsx#Tabs').usageCount).toBe(1)
    expect(comp(result, 'src/ui/Tabs.tsx#TabsList').usageCount).toBe(2)
    expect(comp(result, 'src/ui/Tabs.tsx#Tabs.Trigger').usageCount).toBe(2)
    expect(comp(result, 'src/ui/Menu.tsx#MenuRoot').usageCount).toBe(1)
    expect(comp(result, 'src/ui/Menu.tsx#MenuItem').usageCount).toBe(1)
    // `Icon` and `Tag` are props, not the imported bindings
    const row = comp(result, 'src/screens/Page.tsx#Row')
    expect(row.dependencies).toEqual([])
    expect(row.usageCount).toBe(1)
    expect(comp(result, 'src/screens/Page.tsx#Page').dependencies).toEqual([
      'src/screens/Page.tsx#Row', 'src/ui/Menu.tsx#MenuItem', 'src/ui/Menu.tsx#MenuRoot', 'src/ui/Tabs.tsx#Tabs', 'src/ui/Tabs.tsx#Tabs.Trigger', 'src/ui/Tabs.tsx#TabsList',
    ])
  })

  it('extracts variants from union types, cva, object maps and enums', async () => {
    const { result } = await scan([
      file('src/ui/Badge.tsx', `
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from './cn'
const badge = cva('inline-flex rounded-md px-2 text-xs font-medium', {
  variants: { tone: { info: 'bg-blue-100 text-blue-800', warn: 'bg-amber-100' }, size: { sm: 'h-5', md: 'h-6' } },
  defaultVariants: { tone: 'info' },
})
export function Badge({ tone, size, className }: VariantProps<typeof badge> & { className?: string }) {
  return <span className={cn(badge({ tone, size }), className)} />
}
`),
      file('src/ui/Avatar.tsx', `
const sizes = { sm: 24, md: 32, lg: 48 }
const ring = { none: '', brand: '#ff0066' } as const
enum Shape { Circle = 'circle', Square = 'square' }
const STATES = ['online', 'away', 'offline'] as const
interface AvatarProps {
  size: keyof typeof sizes
  shape?: Shape
  state?: (typeof STATES)[number]
  align?: 'start' | 'end'
  level: 1 | 2 | 3
  ring?: string
  label: string
}
export function Avatar(props: AvatarProps) {
  const { size, ring: r = 'none', label } = props
  return <img alt={label} width={sizes[size]} style={{ outlineColor: ring[r], color: theme.colors.primary }} />
}
`),
      file('src/ui/Pill.jsx', `
import PropTypes from 'prop-types'
const tones = { ok: 'green', bad: 'red' }
export function Pill({ tone, text }) { return <span className={tones[tone]}>{text}</span> }
Pill.propTypes = { tone: PropTypes.oneOf(['ok', 'bad']).isRequired, text: PropTypes.string }
Pill.defaultProps = { text: 'n/a' }
`),
    ])
    const badge = comp(result, 'src/ui/Badge.tsx#Badge')
    expect(badge.variants).toEqual([
      { prop: 'tone', values: ['info', 'warn'], source: 'union-type' },
      { prop: 'size', values: ['sm', 'md'], source: 'union-type' },
    ])
    expect(badge.props.map((p) => p.name)).toEqual(['tone', 'size', 'className'])
    expect(badge.tokenRefs.filter((t) => t.kind === 'tailwind-class').map((t) => t.value)).toEqual(
      ['bg-amber-100', 'bg-blue-100', 'font-medium', 'px-2', 'rounded-md', 'text-blue-800', 'text-xs'],
    )
    const avatar = comp(result, 'src/ui/Avatar.tsx#Avatar')
    expect(avatar.variants).toEqual([
      { prop: 'size', values: ['sm', 'md', 'lg'], source: 'union-type' },
      { prop: 'shape', values: ['circle', 'square'], source: 'enum' },
      { prop: 'state', values: ['online', 'away', 'offline'], source: 'union-type' },
      { prop: 'align', values: ['start', 'end'], source: 'union-type' },
      { prop: 'level', values: ['1', '2', '3'], source: 'union-type' },
    ])
    expect(avatar.props.find((p) => p.name === 'ring')).toMatchObject({ defaultValue: "'none'", required: false })
    expect(avatar.tokenRefs).toEqual(expect.arrayContaining([
      { kind: 'theme-path', value: 'theme.colors.primary', count: 1 },
      { kind: 'hex-literal', value: '#ff0066', count: 1 },
    ]))
    const pill = comp(result, 'src/ui/Pill.jsx#Pill')
    expect(pill.props).toEqual([
      { name: 'tone', required: true, type: "PropTypes.oneOf(['ok', 'bad'])", values: ['ok', 'bad'] },
      { name: 'text', required: false, type: 'PropTypes.string', defaultValue: "'n/a'" },
    ])
    expect(pill.variants).toEqual([{ prop: 'tone', values: ['ok', 'bad'], source: 'union-type' }])
  })

  it('reports an object map as the variant source when the prop is not typed', async () => {
    const { result } = await scan([
      file('src/Tag.jsx', `const sizes = { sm: 'h-4', md: 'h-6', lg: 'h-8' }\nexport function Tag({ size = 'md', children }) { return <span className={sizes[size]}>{children}</span> }\n`),
      file('src/Tag2.tsx', `import { tagStyles } from './styles'\nimport { cva } from 'x'\nconst v = cva('a', { variants: { kind: { solid: 's', ghost: 'g' } } })\nexport function Tag2(props: { kind?: string }) { return <span className={v({ kind: props.kind })} /> }\n`),
    ])
    expect(comp(result, 'src/Tag.jsx#Tag').variants).toEqual([{ prop: 'size', values: ['sm', 'md', 'lg'], source: 'object-map' }])
    expect(comp(result, 'src/Tag2.tsx#Tag2').variants).toEqual([{ prop: 'kind', values: ['solid', 'ghost'], source: 'cva' }])
  })

  it('handles default vs named exports, renamed imports and later exports', async () => {
    const { result } = await scan([
      file('src/a.tsx', `
function Alpha() { return <div>a</div> }
const Beta = () => <div>b</div>
const Gamma = () => <div>c</div>
export { Beta as B2, Gamma }
export default Alpha
`),
      file('src/b.tsx', `export default () => <p>anonymous</p>\n`),
      file('src/c.jsx', `function Legacy() { return <div /> }\nmodule.exports = Legacy\n`),
      file('src/use.tsx', `
import Whatever, { B2 as Renamed, Gamma } from './a'
import Anon from './b'
const Legacy = require('./c')
export function Use() { return <><Whatever /><Renamed /><Renamed /><Gamma /><Anon /><Legacy /></> }
`),
    ])
    expect(comp(result, 'src/a.tsx#Alpha')).toMatchObject({ exported: true, exportName: 'default', usageCount: 1 })
    expect(comp(result, 'src/a.tsx#Beta')).toMatchObject({ exported: true, exportName: 'B2', usageCount: 2 })
    expect(comp(result, 'src/a.tsx#Gamma')).toMatchObject({ exported: true, exportName: 'Gamma', usageCount: 1 })
    expect(comp(result, 'src/b.tsx#B')).toMatchObject({ kind: 'arrow', exportName: 'default', usageCount: 1 })
    expect(comp(result, 'src/c.jsx#Legacy')).toMatchObject({ exportName: 'default', usageCount: 1 })
  })

  it('recognises class components, forwardRef, memo, HOCs and styled components', async () => {
    const { result } = await scan([
      file('src/forms.tsx', `
import React, { Component, forwardRef, memo, PureComponent } from 'react'
import styled from 'styled-components'
import { withRouter } from 'react-router'
import { Base } from './base'

interface InputProps { label: string; size?: 'sm' | 'lg' }
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, size }, ref) {
  return <label>{label}<input ref={ref} data-size={size} /></label>
})
export const Row = React.memo(({ id }: { id: string }) => <tr><td>{id}</td></tr>)
function PlainList(props: { items: string[] }) { return <ul>{props.items.map((i) => <li key={i}>{i}</li>)}</ul> }
export const List = memo(PlainList)
export class Panel extends Component<{ title: string; open?: boolean }, { n: number }> {
  static defaultProps = { open: false }
  render() { return <section><h2>{this.props.title}</h2><Row id="1" /></section> }
}
export class Legacy extends React.PureComponent {
  render() { return <div>{this.props.text}</div> }
}
class NotAComponent extends Map {}
class Inner extends PureComponent { render() { return <b /> } }
export default withRouter(Inner)
export const Routed = withRouter(Base)
export const Title = styled.h1\`color: var(--title); border-color: #333;\`
export const FancyInput = styled(Input)\`padding: 4px;\`
const Wrapper = styled('div')({ display: 'flex' })
export const Shell = () => <Wrapper><Title>t</Title><FancyInput label="x" /><List items={[]} /></Wrapper>
`),
      file('src/base.tsx', `export function Base() { return <div /> }\n`),
    ])
    const c = (name: string) => comp(result, `src/forms.tsx#${name}`)
    expect(c('Input')).toMatchObject({ kind: 'forwardRef', usageCount: 1 })
    expect(c('Input').props.map((p) => p.name)).toEqual(['label', 'size'])
    expect(c('Input').variants).toEqual([{ prop: 'size', values: ['sm', 'lg'], source: 'union-type' }])
    expect(c('Row')).toMatchObject({ kind: 'memo', usageCount: 1 })
    expect(c('List')).toMatchObject({ kind: 'memo', exported: true, exportName: 'List', usageCount: 1 })
    expect(c('List').props.map((p) => p.name)).toEqual(['items'])
    expect(ids(result)).not.toContain('src/forms.tsx#PlainList')
    expect(c('Panel')).toMatchObject({ kind: 'class' })
    expect(c('Panel').props).toEqual([{ name: 'title', type: 'string', required: true }, { name: 'open', type: 'boolean', required: false, defaultValue: 'false' }])
    expect(c('Legacy')).toMatchObject({ kind: 'class' })
    expect(c('Legacy').props.map((p) => p.name)).toEqual(['text'])
    expect(c('Inner')).toMatchObject({ kind: 'hoc', exported: true, exportName: 'default' })
    expect(c('Routed')).toMatchObject({ kind: 'hoc', status: 'partial', dependencies: ['src/base.tsx#Base'] })
    expect(comp(result, 'src/base.tsx#Base').usageCount).toBe(1)
    expect(c('Title')).toMatchObject({ kind: 'styled', elements: { h1: 1 }, usageCount: 1 })
    expect(c('Title').tokenRefs).toEqual([{ kind: 'css-var', value: '--title', count: 1 }, { kind: 'hex-literal', value: '#333', count: 1 }])
    expect(c('FancyInput')).toMatchObject({ kind: 'styled', dependencies: ['src/forms.tsx#Input'] })
    expect(c('Wrapper')).toMatchObject({ kind: 'styled', exported: false, usageCount: 1 })
    expect(ids(result)).not.toContain('src/forms.tsx#NotAComponent')
  })
})

describe('robustness', () => {
  it('records a syntax error without aborting the scan', async () => {
    const { result } = await scan([
      file('src/Good.tsx', `export const Good = () => <div>ok</div>\n`),
      file('src/Broken.tsx', `export const Broken = () => <div>{{{ </span>\nconst = ;\n`),
      file('src/Use.tsx', `import { Good } from './Good'\nexport const Use = () => <Good />\n`),
    ])
    const broken = result.files.find((f) => f.path === 'src/Broken.tsx')!
    expect(broken.parsed).toBe(false)
    expect(broken.error).toBeTruthy()
    expect(ids(result)).toEqual(['src/Good.tsx#Good', 'src/Use.tsx#Use'])
    expect(comp(result, 'src/Good.tsx#Good').usageCount).toBe(1)
    expect(result.stats).toMatchObject({ files: 3, parsedFiles: 2 })
    expect(result.warnings.join('\n')).toMatch(/1 file could not be parsed/)
  })

  it('never executes the analysed code', async () => {
    const g = globalThis as Record<string, unknown>
    delete g.__dsgExecuted
    await scan([file('src/Evil.tsx', `globalThis.__dsgExecuted = true\nthrow new Error('ran')\nexport const Evil = () => { globalThis.__dsgExecuted = true; return <div /> }\n`)])
    expect(g.__dsgExecuted).toBeUndefined()
  })

  it('lists unsupported languages and oversized files with a reason', async () => {
    const { result } = await scan([
      file('src/App.vue', `<template><div /></template>`),
      file('src/Widget.svelte', `<div />`),
      file('src/Page.astro', `---\n---\n<div />`),
      file('src/app/hero.component.ts', `import { Component } from '@angular/core'\n@Component({ selector: 'app-hero', template: '<div></div>' })\nexport class HeroComponent {}\n`),
      file('src/big.ts', `export const big = '${'x'.repeat(600 * 1024)}'\n`),
      file('src/notes.md', `# notes`),
      file('src/Ok.tsx', `export const Ok = () => <div />\n`),
    ])
    expect(result.unsupported.map((u) => [u.path, u.reason])).toEqual([
      ['src/App.vue', 'Vue single-file components are not analysed yet'],
      ['src/Widget.svelte', 'Svelte components are not analysed yet'],
      ['src/Page.astro', 'Astro components are not analysed yet'],
      ['src/big.ts', 'File is 600 KB, above the 512 KB limit, and was skipped'],
      ['src/app/hero.component.ts', 'Angular components are not analysed yet'],
    ])
    expect(ids(result)).toEqual(['src/Ok.tsx#Ok'])
    expect(result.stats.skippedFiles).toBe(6)
  })

  it('applies default and extra excludes', async () => {
    const ok = `export const X = () => <div />\n`
    const { result } = await scan([
      file('src/Keep.tsx', ok),
      file('node_modules/pkg/index.js', ok), file('dist/bundle.js', ok), file('src/__generated__/types.ts', ok), file('src/api.generated.ts', ok),
      file('src/vendor/lib.js', ok), file('src/app.min.js', ok), file('src/types.d.ts', ok), file('.next/server/page.js', ok),
      file('src/legacy/Old.tsx', ok), file('src/deep/skip-me/A.tsx', ok), file('src/x/Thing.old.tsx', ok),
    ], { exclude: ['src/legacy', 'skip-me', '**/*.old.tsx'] })
    expect(result.files.map((f) => f.path)).toEqual(['src/Keep.tsx'])
    expect(result.stats.skippedFiles).toBe(11)
  })
})

describe('incremental scans', () => {
  const base = [
    file('src/Button.tsx', `export function Button({ label }: { label: string }) { return <button type="button">{label}</button> }\n`),
    file('src/Form.tsx', `import { Button } from './Button'\nexport function Form() { return <form><Button label="Save" /></form> }\n`),
    file('src/Page.tsx', `import { Form } from './Form'\nexport function Page() { return <main><Form /></main> }\n`),
  ]
  const strip = (r: Awaited<ReturnType<typeof scan>>['result']) => ({ ...r, id: '', createdAt: '', stats: { ...r.stats, durationMs: 0, cachedFiles: 0 }, files: r.files.map((f) => ({ ...f, cached: undefined })) })

  it('reuses unchanged files, re-parses changed ones, and matches a cold scan', async () => {
    const first = await scan(base)
    expect(first.result.stats.cachedFiles).toBe(0)
    // The cache must survive JSON serialisation (it is stored in IndexedDB and in the agent's cache file)
    const cache = JSON.parse(JSON.stringify(first.cache))

    const unchanged = await scan(base, { cache })
    expect(unchanged.result.stats.cachedFiles).toBe(3)
    expect(unchanged.result.files.every((f) => f.cached)).toBe(true)
    expect(strip(unchanged.result)).toEqual(strip(first.result))

    const edited = base.map((f) => (f.path === 'src/Form.tsx' ? file(f.path, `import { Button } from './Button'\nexport function Form() { return <form><Button label="Save" /><Button label="Reset" /></form> }\n`) : f))
    const warm = await scan(edited, { cache })
    expect(warm.result.stats.cachedFiles).toBe(2)
    expect(warm.result.files.map((f) => [f.path, f.cached === true])).toEqual([['src/Button.tsx', true], ['src/Form.tsx', false], ['src/Page.tsx', true]])
    expect(comp(warm.result, 'src/Button.tsx#Button').usageCount).toBe(2)
    const cold = await scan(edited)
    expect(strip(warm.result)).toEqual(strip(cold.result))
    // Removed files drop out of the next cache
    const removed = await scan(edited.slice(0, 2), { cache: warm.cache })
    expect(Object.keys(removed.cache).sort()).toEqual(['src/Button.tsx', 'src/Form.tsx'])
  })

  it('ignores cache entries from another analysis version or with a different hash', async () => {
    const first = await scan(base)
    const stale = JSON.parse(JSON.stringify(first.cache))
    stale['src/Button.tsx'].analysis.v = -1
    stale['src/Form.tsx'].hash = 'different'
    const again = await scan(base, { cache: stale })
    expect(again.result.stats.cachedFiles).toBe(1)
    expect(strip(again.result)).toEqual(strip(first.result))
  })
})
