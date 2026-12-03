import { describe, expect, it } from 'vitest'
import type { SourceFile } from '../../types'
import { comp, scan } from './helpers'

/** ~1,500 files: 40 shared components, 60 modules with 25 files each, and barrels */
function generateProject(): SourceFile[] {
  const files: SourceFile[] = [{ path: 'tsconfig.json', content: '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }' }]
  const shared: string[] = []
  for (let i = 0; i < 40; i++) {
    const name = `Shared${i}`
    shared.push(name)
    files.push({
      path: `src/components/${name}.tsx`,
      content: `import { useState } from 'react'\nexport interface ${name}Props { label: string; tone?: 'a' | 'b' | 'c'; size?: 'sm' | 'md'; onPick?: () => void }\nexport function ${name}({ label, tone = 'a', size, onPick }: ${name}Props) {\n  const [open, setOpen] = useState(false)\n  return (\n    <div className="p-${i % 8} rounded-md bg-slate-${(i % 9 + 1) * 100}" data-tone={tone} data-size={size}>\n      <button type="button" onClick={() => { setOpen(!open); onPick?.() }}>{label}</button>\n      {open && <span style={{ color: 'var(--color-${i})' }}>{label}</span>}\n      ${Array.from({ length: i % 5 }, (_, k) => `<i data-k="${k}" />`).join('')}\n    </div>\n  )\n}\n`,
    })
  }
  files.push({ path: 'src/components/index.ts', content: shared.map((n) => `export * from './${n}'`).join('\n') + '\n' })
  for (let m = 0; m < 60; m++) {
    const dir = `src/features/feature-${m}`
    const names: string[] = []
    for (let f = 0; f < 24; f++) {
      const name = `F${m}Part${f}`
      names.push(name)
      const a = shared[(m + f) % 40], b = shared[(m * 7 + f * 3) % 40]
      const prev = f > 0 ? names[f - 1] : undefined
      files.push({
        path: `${dir}/${name}.tsx`,
        content: `import { useMemo } from 'react'\nimport { ${a}${a === b ? '' : `, ${b}`} } from '@/components'\n${prev ? `import { ${prev} } from './${prev}'\n` : ''}export function ${name}({ title, items }: { title: string; items: string[] }) {\n  const sorted = useMemo(() => [...items].sort(), [items])\n  return (\n    <section data-m="${m}">\n      <h2>{title}</h2>\n      <${a} label={title} tone="b" />\n      {sorted.map((item) => <${b} key={item} label={item} />)}\n      ${prev ? `<${prev} title={title} items={items} />` : '<p>leaf</p>'}\n      ${Array.from({ length: (m * 31 + f * 17) % 11 }, (_, k) => `<div className="row-${k}"><span>{title}</span></div>`).join('')}\n    </section>\n  )\n}\n`,
      })
    }
    files.push({ path: `${dir}/index.ts`, content: `export { ${names[23]} as Feature${m} } from './${names[23]}'\n` })
  }
  files.push({
    path: 'src/App.tsx',
    content: Array.from({ length: 60 }, (_, m) => `import { Feature${m} } from './features/feature-${m}'`).join('\n') + `\nexport default function App() { return <>${Array.from({ length: 60 }, (_, m) => `<Feature${m} title="t" items={[]} />`).join('')}</> }\n`,
  })
  return files
}

describe('large synthetic project', () => {
  it('scans ~1,500 files within the time budget, with correct totals', async () => {
    const files = generateProject()
    expect(files.length).toBeGreaterThanOrEqual(1500)
    const t0 = Date.now()
    const cold = await scan(files)
    const coldMs = Date.now() - t0
    const { result } = cold
    expect(result.stats.files).toBe(files.length - 1)
    expect(result.stats.parsedFiles).toBe(files.length - 1)
    expect(result.stats.components).toBe(40 + 60 * 24 + 1)
    expect(result.modules.filter((m) => m.kind === 'feature')).toHaveLength(60)
    // Every feature part renders two shared components (or one twice) through the barrel and alias
    const sharedUsages = result.components.filter((c) => c.module === 'src/components').reduce((n, c) => n + c.usageCount, 0)
    expect(sharedUsages).toBe(60 * 24 * 2)
    // Each part is rendered by the next part; the last one by App through the feature barrel
    expect(comp(result, 'src/features/feature-7/F7Part0.tsx#F7Part0').usageCount).toBe(1)
    expect(comp(result, 'src/features/feature-7/F7Part23.tsx#F7Part23').usages[0].file).toBe('src/App.tsx')
    expect(result.unused.map((u) => u.id)).toEqual(['src/App.tsx#App'])
    expect(coldMs).toBeLessThan(20000)

    const t1 = Date.now()
    const warm = await scan(files, { cache: cold.cache })
    const warmMs = Date.now() - t1
    expect(warm.result.stats.cachedFiles).toBe(files.length - 1)
    expect(warm.result.stats.usages).toBe(result.stats.usages)
    expect(warmMs).toBeLessThan(coldMs)
    console.info(`synthetic project: ${files.length} files, ${result.stats.components} components, cold ${coldMs} ms, warm ${warmMs} ms`)
  }, 60000)
})
