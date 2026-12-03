/** A small React and TypeScript product with known drift, tokens, duplicates and naming problems, for governance tests */
import type { SourceFile } from '../codebase/types'
import { scanFiles } from '../codebase/engine'
import { DEFAULT_INPUT, generateDesignSystem } from '../engine/generator'
import { rulesFromSystem, type GovernanceRules } from './rules'

export const file = (path: string, content: string): SourceFile => ({ path, content })

export const PRODUCT: SourceFile[] = [
  file('package.json', JSON.stringify({ name: 'shop', dependencies: { react: '^19.0.0', 'lucide-react': '^0.400.0' }, devDependencies: { typescript: '^5.6.0' } })),
  file('src/styles/tokens.css', `:root {
  --brand: #2563eb;
  --radius-md: 8px;
  --space-3: 12px;
  --legacy-red: #e11d48;
  --gap-odd: 10px;
  --unused-token: #ffffff;
}
.dark { --brand: #3b82f6; }
`),
  file('src/main.tsx', `import './styles/tokens.css'
import { Home } from './pages/Home'
export default Home
`),
  file('src/components/Button.css', `.btn { padding: 8px 14px; border-radius: var(--radius-md); background: var(--brand); color: #ffffff; font-weight: 700; }
.btn:hover { background: #ff00ff; }
`),
  file('src/components/Button.tsx', `import './Button.css'
export interface ButtonProps { variant?: 'primary' | 'secondary' | 'danger'; size?: 'sm' | 'md' | 'huge'; onClick?: () => void; children?: React.ReactNode }
export function Button({ variant = 'primary', size = 'md', onClick, children }: ButtonProps) {
  return <button className={'btn btn-' + variant} data-size={size} onClick={onClick}>{children}</button>
}
`),
  file('src/components/ActionButton.tsx', `export function ActionButton({ appearance, size, onClick, children }: { appearance?: 'primary' | 'ghost'; size?: 'small' | 'md'; onClick?: () => void; children?: React.ReactNode }) {
  return <button onClick={onClick} style={{ padding: 12, borderRadius: 8, fontSize: 14 }}>{children}</button>
}
`),
  file('src/components/OldButton.tsx', `/**
 * Legacy button.
 * @deprecated Use Button instead
 */
export function OldButton({ onClick }: { onClick?: () => void }) {
  return <button onClick={onClick}>Old</button>
}
`),
  file('src/components/Card.tsx', `export function Card({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div style={{ padding: 16, borderRadius: 6, boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)', color: '#e11d48' }}>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  )
}
`),
  file('src/components/CardCopy.tsx', `export function CardCopy({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div style={{ padding: 16 }}>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  )
}
`),
  file('src/components/Pill.tsx', `export function Pill({ label }: { label: string }) {
  return <span style={{ background: 'var(--legacy-red)', padding: 'var(--gap-odd)', color: 'var(--missing-ink)' }}>{label}</span>
}
`),
  file('src/pages/Home.tsx', `import { Button } from '../components/Button'
import { ActionButton } from '../components/ActionButton'
import { OldButton } from '../components/OldButton'
import { Card } from '../components/Card'
import { CardCopy } from '../components/CardCopy'
import { Pill } from '../components/Pill'
export function Home() {
  return (
    <main>
      <Button variant="primary" size="sm">Save</Button>
      <Button variant="danger">Delete</Button>
      <ActionButton appearance="ghost">More</ActionButton>
      <OldButton />
      <Card title="A"><Pill label="new" /></Card>
      <CardCopy title="B" />
    </main>
  )
}
`),
]

export const system = () => generateDesignSystem(DEFAULT_INPUT)

/** Rules with short, known lists so expectations do not depend on the generator's output */
export function fixtureRules(ds = system()): GovernanceRules {
  const base = rulesFromSystem(ds, ds.themes[0])
  return {
    ...base,
    colors: { ...base.colors, values: ['#2563eb', '#ffffff', '#111827', '#e5e7eb'] },
    spacing: { ...base.spacing, values: [0, 4, 8, 12, 16, 24, 32] },
    radius: { ...base.radius, values: [0, 4, 8, 9999] },
    typography: { ...base.typography, fontSizes: [12, 14, 16, 20], fontWeights: [400, 500, 600], fontFamilies: ['Inter'] },
    shadows: { ...base.shadows, values: ['none', '0 1px 2px rgba(0,0,0,0.05)'] },
    buttonVariants: { ...base.buttonVariants, variants: ['primary', 'secondary', 'ghost', 'destructive'], sizes: ['sm', 'md', 'lg'] },
  }
}

export async function scanProduct(files: SourceFile[] = PRODUCT, label = 'shop') {
  return (await scanFiles(files, { source: { kind: 'sample', label } })).result
}
