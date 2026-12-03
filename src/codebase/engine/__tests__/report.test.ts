import { describe, expect, it } from 'vitest'
import { ANALYZABLE_EXTENSIONS, MAX_FILE_BYTES, diffScans, inventoryCsv, inventoryJson, inventoryMarkdown, isExcludedPath, isTestPath, moduleOf, shouldReadPath } from '../index'
import { file, scan } from './helpers'

const before = [
  file('src/components/Button.tsx', `export function Button({ label, size = 'md' }: { label: string; size?: 'sm' | 'md' }) { return <button type="button" data-size={size}>{label}</button> }\n`),
  file('src/components/Old.tsx', `export function Old() { return <div>old, "quoted"</div> }\n`),
  file('src/pages/home/Home.tsx', `import { Button } from '../../components/Button'\nimport { Old } from '../../components/Old'\nexport function Home() { return <main><Button label="a" /><Old /></main> }\n`),
  file('src/main.tsx', `import { Home } from './pages/home/Home'\nrender(<Home />)\n`),
]
const after = [
  file('src/components/Button.tsx', `export function Button({ label, size = 'lg', icon }: { label: string; size?: 'sm' | 'md' | 'lg'; icon?: string }) { return <button type="button" data-size={size}><i>{icon}</i>{label}</button> }\n`),
  file('src/components/Fresh.tsx', `export function Fresh() { return <div>new</div> }\n`),
  file('src/pages/home/Home.tsx', `import { Button } from '../../components/Button'\nimport { Fresh } from '../../components/Fresh'\nexport function Home() { return <main><Button label="a" /><Button label="b" /><Fresh /></main> }\n`),
  file('src/main.tsx', `import { Home } from './pages/home/Home'\nrender(<Home />)\n`),
]

describe('diffScans', () => {
  it('reports added, removed and changed components, usage and file changes', async () => {
    const a = (await scan(before)).result
    const b = (await scan(after)).result
    const diff = diffScans(a, b)
    expect(diff.from).toBe(a.id)
    expect(diff.to).toBe(b.id)
    expect(diff.added.map((c) => c.id)).toEqual(['src/components/Fresh.tsx#Fresh'])
    expect(diff.removed.map((c) => c.id)).toEqual(['src/components/Old.tsx#Old'])
    const button = diff.changed.find((c) => c.id === 'src/components/Button.tsx#Button')!
    expect(button.changes).toEqual([
      'Props added: icon',
      "Prop size type changed from 'sm' | 'md' to 'sm' | 'md' | 'lg'",
      "Prop size default changed from 'md' to 'lg'",
      'Variant size values changed from sm | md to sm | md | lg',
      'JSX structure changed',
    ])
    const home = diff.changed.find((c) => c.id === 'src/pages/home/Home.tsx#Home')!
    expect(home.changes).toEqual(['Now renders: Fresh', 'No longer renders: Old', 'JSX structure changed'])
    expect(diff.usageChanges).toEqual([{ id: 'src/components/Button.tsx#Button', name: 'Button', before: 1, after: 2 }])
    expect(diff).toMatchObject({ filesAdded: 1, filesRemoved: 1, filesChanged: 2 })
  })

  it('is empty for identical scans', async () => {
    const a = (await scan(before)).result
    const diff = diffScans(a, (await scan(before)).result)
    expect(diff).toMatchObject({ added: [], removed: [], changed: [], usageChanges: [], filesAdded: 0, filesRemoved: 0, filesChanged: 0 })
  })
})

describe('inventory exports', () => {
  it('JSON round-trips the inventory', async () => {
    const result = (await scan(before)).result
    const json = JSON.parse(inventoryJson(result))
    expect(json.$format).toBe('dsg-inventory')
    expect(json.scan.id).toBe(result.id)
    expect(json.components).toEqual(result.components)
    expect(json.modules).toEqual(result.modules)
    expect(json.unused).toEqual(result.unused)
  })

  it('CSV has one row per component with RFC 4180 quoting', async () => {
    const result = (await scan([...before, file('src/components/Odd.tsx', `import { withTheme } from 'x'\nimport { Button } from './Button'\nexport const Odd = withTheme(Button)\n`)])).result
    const csv = inventoryCsv(result)
    const lines = csv.split('\r\n')
    expect(lines[lines.length - 1]).toBe('')
    expect(lines).toHaveLength(result.components.length + 2)
    expect(lines[0]).toBe('id,name,file,line,kind,module,exported,exportName,usageCount,usedInModules,props,requiredProps,variants,dependencies,externalDependencies,hooks,styleFiles,tokenRefs,loc,status,notes')
    const button = lines.find((l) => l.startsWith('src/components/Button.tsx#Button,'))!
    expect(button).toBe('src/components/Button.tsx#Button,Button,src/components/Button.tsx,1,function,Components,true,Button,2,Components; Home,label; size,label,size: sm | md,,,,,0,1,analyzed,')
    // A note containing a comma is quoted
    const odd = lines.find((l) => l.startsWith('src/components/Odd.tsx#Odd,'))!
    expect(odd.endsWith(',partial,Wraps Button; its props come from the wrapped component and are not listed')).toBe(true)
    // Parse back: every row has the header's column count
    const parse = (line: string) => { const out: string[] = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ } else if (ch === '"') q = false; else cur += ch } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = '' } else cur += ch } out.push(cur); return out }
    for (const line of lines.slice(0, -1)) expect(parse(line)).toHaveLength(21)
  })

  it('quotes commas, quotes and line breaks, and neutralises formula cells', async () => {
    const result = (await scan(before)).result
    result.components[0].notes = ['has, comma', 'and "quotes"\nnewline']
    result.components[1].notes = ['=HYPERLINK("x")']
    const csv = inventoryCsv(result)
    expect(csv).toContain('"has, comma | and ""quotes""\nnewline"')
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
  })

  it('Markdown has summary, inventory, module map, duplicates and unused sections', async () => {
    const result = (await scan([...before, file('src/components/Lonely.tsx', `export function Lonely() { return <div /> }\n`)])).result
    const md = inventoryMarkdown(result)
    for (const heading of ['# Component inventory: fixture', '## Summary', '## Inventory', '## Module usage map', '## Duplicates', '## Unused components']) expect(md).toContain(heading)
    expect(md).toContain('| Components | 4 |')
    expect(md).toContain('| Button | `src/components/Button.tsx:1` | function | Components | 1 | 2 | size (sm, md) | analyzed |')
    expect(md).toContain('### Home (route)')
    expect(md).toContain('| Button | Components | 1 |')
    expect(md).toContain('No duplicate components were detected.')
    expect(md).toContain('| Lonely | `src/components/Lonely.tsx` | high | Exported but never imported or rendered in the scanned code |')
  })
})

describe('path helpers', () => {
  it('isExcludedPath covers build output, dependencies, generated files and assets', () => {
    for (const p of ['node_modules/react/index.js', 'a/node_modules/b.js', '.git/config', 'dist/x.js', 'build/x.js', 'out/x.js', '.next/x.js', '.nuxt/x.js', '.turbo/x', '.cache/x', 'coverage/lcov.info', 'storybook-static/x.js', 'vendor/x.js', 'src/x.min.js', 'src/x.d.ts', 'src/x.js.map', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'src/api.generated.ts', 'src/__generated__/x.ts', 'logo.png', 'font.woff2', 'node_modules', 'src/dist']) {
      expect(isExcludedPath(p), p).toBe(true)
    }
    for (const p of ['src/App.tsx', 'src/builder/x.ts', 'src/output.ts', 'package.json', 'src/styles/app.css', 'distribution/a.ts']) expect(isExcludedPath(p), p).toBe(false)
    expect(isExcludedPath('src/legacy/a.ts', ['legacy'])).toBe(true)
    expect(isExcludedPath('src/legacy/a.ts', ['src/legacy'])).toBe(true)
    expect(isExcludedPath('src/a.old.ts', ['*.old.ts'])).toBe(true)
    expect(isExcludedPath('src/deep/a.ts', ['src/**/a.ts'])).toBe(true)
    expect(isExcludedPath('src/a.ts', ['legacy', '*.old.ts'])).toBe(false)
  })

  it('exposes what readers need to pre-filter files', () => {
    expect(ANALYZABLE_EXTENSIONS).toEqual(expect.arrayContaining(['.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', '.css', '.scss', '.module.css']))
    expect(MAX_FILE_BYTES).toBe(512 * 1024)
    expect(shouldReadPath('src/App.tsx')).toBe(true)
    expect(shouldReadPath('tsconfig.json')).toBe(true)
    expect(shouldReadPath('apps/web/package.json')).toBe(true)
    expect(shouldReadPath('src/App.vue')).toBe(true)
    expect(shouldReadPath('README.md')).toBe(false)
    expect(shouldReadPath('node_modules/x/index.js')).toBe(false)
    expect(isTestPath('src/a.test.tsx')).toBe(true)
    expect(isTestPath('src/__mocks__/a.ts')).toBe(true)
    expect(isTestPath('src/Button.stories.tsx')).toBe(true)
    expect(isTestPath('src/testing.ts')).toBe(false)
  })

  it('moduleOf follows the documented heuristic', () => {
    const m = (p: string) => { const r = moduleOf(p); return [r.id, r.name, r.kind] }
    expect(m('src/pages/user-management/List.tsx')).toEqual(['src/pages/user-management', 'User Management', 'route'])
    expect(m('src/pages/user-management/components/Row.tsx')).toEqual(['src/pages/user-management', 'User Management', 'route'])
    expect(m('src/pages/Settings.tsx')).toEqual(['src/pages/Settings', 'Settings', 'route'])
    expect(m('src/pages/index.ts')).toEqual(['src/pages', 'Pages', 'route'])
    expect(m('src/features/billingPlans/api.ts')).toEqual(['src/features/billingPlans', 'Billing Plans', 'feature'])
    expect(m('src/components/common/Button.tsx')).toEqual(['src/components', 'Components', 'shared'])
    expect(m('src/design-system/Box.tsx')).toEqual(['src/design-system', 'Design System', 'shared'])
    expect(m('src/analytics/track.ts')).toEqual(['src/analytics', 'Analytics', 'feature'])
    expect(m('src/App.tsx')).toEqual(['src', 'Root', 'root'])
    expect(m('vite.config.ts')).toEqual(['root', 'Project Root', 'root'])
    expect(m('app/(marketing)/pricing/page.tsx')).toEqual(['app/(marketing)/pricing', 'Pricing', 'route'])
    expect(m('app/layout.tsx')).toEqual(['app', 'App', 'route'])
    expect(m('packages/ui/src/components/Button.tsx')).toEqual(['packages/ui/src/components', 'Ui / Components', 'shared'])
    expect(m('apps/admin/src/screens/orders/List.tsx')).toEqual(['apps/admin/src/screens/orders', 'Admin / Orders', 'route'])
  })
})
