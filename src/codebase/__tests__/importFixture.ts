/** A small product codebase for the import tests: two ready components, one with inline styles and a pair of near-identical tabs */
import type { SourceFile } from '../types'

const f = (path: string, content: string): SourceFile => ({ path, content })

export const IMPORT_FIXTURE: SourceFile[] = [
  f('src/styles/tokens.css', `:root { --color-brand: #2563eb; --radius-md: 6px; }`),
  f('src/components/button.css', `
.btn { background-color: var(--color-brand); color: #ffffff; border-radius: var(--radius-md); padding: 8px 16px; font-size: 14px; }
.btn:hover { background-color: #1d4ed8; }
.btn:focus-visible { outline: 2px solid #93c5fd; }
.btn:disabled { opacity: 0.5; }
`),
  f('src/components/Button.tsx', `
import './button.css'
export interface ButtonProps { variant?: 'primary' | 'secondary'; size?: 'sm' | 'md'; disabled?: boolean; children?: React.ReactNode; onClick?: () => void }
export function Button({ variant = 'primary', disabled, children, onClick }: ButtonProps) {
  return <button className="btn" data-variant={variant} disabled={disabled} onClick={onClick}><span>{children}</span></button>
}
`),
  f('src/components/field.css', `
.field-input { background-color: #ffffff; color: #111827; border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px 12px; }
.field-input:focus { border-color: #2563eb; }
.field-input:disabled { background-color: #f3f4f6; }
`),
  f('src/components/TextField.tsx', `
import './field.css'
export function TextField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return <label className="field"><span className="field-label">{label}</span><input className="field-input" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} /></label>
}
`),
  f('src/components/InvoiceTable.tsx', `
export function InvoiceTable({ rows }: { rows: Array<{ id: string; amount: number }> }) {
  return (
    <table style={{ borderCollapse: 'collapse', backgroundColor: '#fafafa', borderRadius: 8 }}>
      <thead><tr><th>Invoice</th><th>Amount</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id}><td>{r.id}</td><td>{r.amount}</td></tr>)}</tbody>
    </table>
  )
}
`),
  f('src/components/tabs.css', `.tab { color: #4b5563; padding: 8px 12px; } .tab:hover { background-color: #f3f4f6; } .tab:focus-visible { outline: 2px solid #2563eb; }`),
  f('src/components/Tabs.tsx', `
import './tabs.css'
export function Tabs({ items, active, onSelect }: { items: string[]; active: string; onSelect: (i: string) => void }) {
  return <div role="tablist" className="tabs">{items.map((i) => <button role="tab" key={i} aria-selected={i === active} className="tab" onClick={() => onSelect(i)}><span className="tab-label">{i}</span></button>)}</div>
}
`),
  f('src/components/SettingsTabs.tsx', `
import './tabs.css'
export function SettingsTabs({ items, active, onSelect }: { items: string[]; active: string; onSelect: (i: string) => void }) {
  return <div role="tablist" className="tabs">{items.map((i) => <button role="tab" key={i} aria-selected={i === active} className="tab" onClick={() => onSelect(i)}><span className="tab-label">{i}</span></button>)}</div>
}
`),
  f('src/pages/invoices/InvoicesPage.tsx', `
import { Button } from '../../components/Button'
import { InvoiceTable } from '../../components/InvoiceTable'
import { Tabs } from '../../components/Tabs'
import { TextField } from '../../components/TextField'
export default function InvoicesPage() {
  return <main><Tabs items={['Open', 'Paid']} active="Open" onSelect={() => {}} /><TextField label="Search" value="" onChange={() => {}} /><InvoiceTable rows={[]} /><Button>New invoice</Button></main>
}
`),
  f('src/pages/settings/SettingsPage.tsx', `
import { Button } from '../../components/Button'
import { SettingsTabs } from '../../components/SettingsTabs'
export default function SettingsPage() {
  return <main><SettingsTabs items={['Profile', 'Team']} active="Profile" onSelect={() => {}} /><Button variant="secondary">Save</Button></main>
}
`),
]
