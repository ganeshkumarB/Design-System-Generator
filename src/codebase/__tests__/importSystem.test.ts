import { describe, expect, it } from 'vitest'
import { scanFiles } from '../engine'
import { buildSystemFromScan, reviewQueue } from '../importSystem'
import { cssVariables, flattenTokens, getTheme } from '../../engine/resolve'
import { findComponent } from '../../components/ui-library'
import { CATALOG_IDS } from '../../engine/componentDetect'
import { IMPORT_FIXTURE } from './importFixture'

const scan = (await scanFiles(IMPORT_FIXTURE, { source: { kind: 'sample', label: 'acme-billing' } })).result
const { system: ds, notes } = buildSystemFromScan(scan, { now: '2026-12-04T00:00:00.000Z' })
const byName = (n: string) => ds.components!.find((c) => c.name === n)!

describe('codebase import', () => {
  it('maps only to library components that exist', () => {
    for (const id of CATALOG_IDS) expect(findComponent(id)?.id, id).toBe(id)
  })

  it('imports the exported components and leaves pages out', () => {
    expect(ds.components!.map((c) => c.name).sort()).toEqual(['Button', 'InvoiceTable', 'SettingsTabs', 'Tabs', 'TextField'])
    expect(notes.join(' ')).toMatch(/2 page components were left out/)
  })

  it('marks matched, fully tokenised components ready', () => {
    expect(byName('Button')).toMatchObject({ catalogType: 'primary-button', status: 'ready', reasons: [] })
    expect(byName('TextField')).toMatchObject({ catalogType: 'text-input', status: 'ready', reasons: [] })
    expect(ds.components!.filter((c) => c.status === 'ready').length).toBeGreaterThanOrEqual(2)
    expect(byName('Button').variants).toContainEqual({ prop: 'variant', values: ['primary', 'secondary'] })
    expect(byName('Button').states.map((s) => s.state)).toEqual(['hover', 'focus', 'disabled'])
  })

  it('sends inline styles and missing states to review', () => {
    const t = byName('InvoiceTable')
    expect(t).toMatchObject({ catalogType: 'table', status: 'review' })
    expect(t.reasons.join(' ')).toMatch(/inline styles/)
    expect(t.reasons.join(' ')).toMatch(/No empty state/)
    expect(t.states).toEqual([{ state: 'empty', found: false }])
  })

  it('sends a near-identical pair to review', () => {
    for (const n of ['Tabs', 'SettingsTabs']) {
      expect(byName(n)).toMatchObject({ catalogType: 'tabs', status: 'review' })
      expect(byName(n).reasons.join(' ')).toMatch(/Nearly identical to/)
    }
    expect(reviewQueue(ds).map((c) => c.name)).toEqual(expect.arrayContaining(['InvoiceTable', 'Tabs', 'SettingsTabs']))
  })

  it('maps component values onto system tokens and keeps the code value', () => {
    const slot = (n: string, k: string) => byName(n).slots.find((s) => s.key === k)!
    expect(slot('Button', 'background').detected).toMatch(/^\{color\./)
    expect(slot('Button', 'padding')).toMatchObject({ detected: '{spacing.4}', raw: '8px 16px' })
    expect(slot('Button', 'radius').detected).toMatch(/^\{radius\./)
    expect(slot('Button', 'background').source?.file).toBe('src/components/button.css')
    expect(slot('InvoiceTable', 'radius').raw).toBe('8px')
  })

  it('counts screens from route modules', () => {
    expect(byName('Button').usage.screens.length).toBe(2)
    expect(byName('InvoiceTable').usage.screens.length).toBe(1)
  })

  it('writes component tokens that reach the CSS and JSON exports', () => {
    const theme = getTheme(ds)
    const name = 'component.button.background'
    expect(ds.componentTokens.find((t) => t.name === name)).toBeTruthy()
    expect(cssVariables(ds, theme)['--ds-component-button-background']).toMatch(/^#/)
    const flat = flattenTokens(ds, theme).find((t) => t.path === name)!
    expect(flat.resolved).toMatch(/^#/)
    expect(flat.type).toBe('color')
  })

  it('records provenance and the import origin', () => {
    expect(ds.origin).toMatchObject({ kind: 'codebase', scanId: scan.id, source: 'acme-billing' })
    expect(ds.origin!.files).toHaveLength(scan.files.length)
    expect(ds.origin!.files.every((f) => f.hash)).toBe(true)
    expect(ds.provenance!['component.button.background']?.[0].file).toBe('src/components/button.css')
    expect(Object.keys(ds.provenance!).some((p) => p.startsWith('color.'))).toBe(true)
  })

  it('completes the elevation scale and says which steps were generated', () => {
    expect(ds.shadows.filter((s) => ['xs', 'sm', 'md', 'lg'].includes(s.id)).every((s) => s.generated)).toBe(true)
    expect(notes.join(' ')).toMatch(/4 of 4 elevation steps were not found/)
  })

  it('takes the brand colour from what buttons are painted with', () => {
    expect(ds.input.primaryColor).toBe('#2563eb')
  })
})

describe('brand colour', () => {
  it('prefers the widely used default-theme brand variable over the first name that matches', async () => {
    const files = [
      { path: 'src/styles/seasonal.less', content: '.sr-vars() { --app-sr-accent-color: #896327; }' },
      { path: 'src/styles/dark.css', content: ':root.appdark { --app-primary-theme-color: #297ACC; }' },
      { path: 'src/styles/vars.css', content: ':root { --app-primary-theme-color: #0080ff; --app-primary-text-color: #ff0000; --app-brand-active-bg: #eefbf3; }' },
      { path: 'src/components/Chip.css', content: '.chip { background-color: var(--app-primary-theme-color); border-radius: 4px; } .chip:hover { color: var(--app-primary-theme-color); }' },
      { path: 'src/components/Chip.tsx', content: "import './Chip.css'\nexport function Chip({ label }: { label: string }) { return <span className=\"chip\">{label}</span> }\n" },
      { path: 'src/components/Link.css', content: '.lnk { color: var(--app-primary-theme-color); }' },
      { path: 'src/components/Link.tsx', content: "import './Link.css'\nexport function Link({ href }: { href: string }) { return <a className=\"lnk\" href={href}>x</a> }\n" },
    ]
    const s = (await scanFiles(files, { source: { kind: 'sample', label: 'brand' } })).result
    const { system, notes } = buildSystemFromScan(s, { now: '2026-12-04T00:00:00.000Z' })
    expect(system.input.primaryColor?.toLowerCase()).toBe('#0080ff')
    expect(notes.join(' ')).toMatch(/--app-primary-theme-color/)
  })
})

describe('component values come from the component itself', () => {
  it('ignores global utility classes and percentage radii', async () => {
    const files = [
      { path: 'src/styles/common.css', content: '.icn-bg { background-color: #292e45; } .round { border-radius: 50%; }' },
      { path: 'src/components/input.css', content: '.text-input { border: 1px solid #d0d5dd; border-radius: 30px; padding: 0 12px; }' },
      { path: 'src/components/TextInput.tsx', content: "import './input.css'\nexport function TextInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) { return <div className=\"text-input icn-bg\"><input className=\"round\" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></div> }\n" },
    ]
    const s = (await scanFiles(files, { source: { kind: 'sample', label: 'own' } })).result
    const comp = s.components.find((c) => c.name === 'TextInput')!
    // the scan does see the global values; the import must not use them
    expect(JSON.stringify(comp.style?.decls)).toContain('#292e45')
    const { system } = buildSystemFromScan(s, { now: '2026-12-04T00:00:00.000Z' })
    const t = system.components!.find((c) => c.name === 'TextInput')!
    const raw = Object.fromEntries(t.slots.map((x) => [x.key, x.raw]))
    expect(raw.background).toBeUndefined()
    expect(raw.radius).toBe('30px')
    expect(raw.border).toMatch(/#d0d5dd/)
  })
})
