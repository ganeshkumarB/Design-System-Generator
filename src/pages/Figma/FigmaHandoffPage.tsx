import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Button, Card, CodeBlock, CopyButton, PageHeader, Tabs } from '../../components/common'
import { appTokensJson, exportCss, exportMarkdown, slugFilename } from '../../engine/exporters'
import { effectiveGuidelines } from '../../engine/guidelines'
import { componentCatalog } from '../../engine/componentCatalog'
import { auditAccessibility } from '../../engine/a11y'
import { useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import { mapComponents } from '../../figma'
import { COMPONENTS } from '../../components/ui-library'
import { Markdown } from '../../utils/markdown'
import { downloadText } from '../../utils/download'

type Tab = 'markdown' | 'json' | 'css'

export default function FigmaHandoffPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const lib = useComponentLibrary()
  const { toast } = useToast()
  const [tab, setTab] = useState<Tab>('markdown')
  const [generatedOn] = useState(() => new Date().toLocaleDateString())

  const markdown = useMemo(() => {
    const g = effectiveGuidelines(active)
    const pick = (id: string) => g.find((s) => s.id === id)
    const catalog = componentCatalog()
    const rows = mapComponents(COMPONENTS, lib.components, active)
    const a11y = auditAccessibility(active)
    const lines: string[] = [`# ${active.name} · developer handoff`, '', `Version ${active.version} · ${generatedOn} · ${active.themes.length} themes`, '', '## Token reference', '', 'Full token tables are in the appendix; the exports (tokens.css, tokens.json, Tailwind, component sources) are generated from the same values.', '']
    for (const id of ['color', 'typography', 'spacing', 'elevation']) { const s = pick(id); if (s) lines.push(`## ${s.title}`, '', s.content.replace(/^## /gm, '### '), '') }
    lines.push('## Component specifications', '', '| Component | Figma name | Variant properties | Sizes | States | Tokens |', '|---|---|---|---|---|---|')
    for (const r of rows) lines.push(`| ${r.name} | \`${r.figmaName}\` | ${Object.entries(r.variantProperties).map(([k, v]) => `${k}: ${v.join('/')}`).join('; ') || '—'} | ${r.sizes.join('/') || '—'} | ${r.states.join(', ') || '—'} | ${r.tokenDependencies.slice(0, 6).map((t) => `\`${t}\``).join(', ')}${r.tokenDependencies.length > 6 ? ' …' : ''} |`)
    lines.push('', '## Variant documentation', '')
    for (const c of catalog) if (c.variants.length) lines.push(`- **${c.name}**: ${c.variants.join(', ')}${c.sizes.length ? ` · sizes ${c.sizes.join('/')}` : ''}`)
    for (const c of lib.components) lines.push(`- **${c.name}** (custom): ${c.variants.map((v) => v.name).join(', ')} · sizes ${c.sizes.map((s) => s.name).join('/')} · states ${c.states.join(', ')}`)
    lines.push('', '## Accessibility notes', '', `Target WCAG 2.2 ${a11y.target.toUpperCase()}: ${a11y.counts.pass} checks pass, ${a11y.counts.warn} warnings, ${a11y.counts.fail} fail across ${a11y.themes.length} themes. Colour checks only; keyboard, semantics and motion are reviewed in code.`, '')
    const acc = pick('accessibility'); if (acc) lines.push(acc.content.replace(/^## /gm, '### '), '')
    lines.push('## CSS implementation references', '', '```css', exportCss(active, { categories: ['Colors', 'Spacing', 'Radius'], utilities: false }).split('\n').slice(0, 40).join('\n'), '/* … full file: tokens.css */', '```', '')
    lines.push('## Appendix · full token reference', '', exportMarkdown(active).split('## Token reference')[1] ?? '')
    return lines.join('\n')
  }, [active, lib.components, generatedOn])
  const json = useMemo(() => JSON.stringify({ $format: 'dsg-handoff', system: { id: active.id, name: active.name, version: active.version }, tokens: (appTokensJson(active) as { tokens: unknown }).tokens, components: mapComponents(COMPONENTS, lib.components, active), customComponents: lib.components.map((c) => ({ id: c.id, name: c.name, slug: c.slug, variants: c.variants.map((v) => v.name), sizes: c.sizes.map((s) => s.name), states: c.states })) }, null, 2) + '\n', [active, lib.components])
  const css = useMemo(() => exportCss(active), [active])
  const current = tab === 'markdown' ? { content: markdown, file: slugFilename(active, 'handoff.md'), mime: 'text/markdown' } : tab === 'json' ? { content: json, file: slugFilename(active, 'handoff.json'), mime: 'application/json' } : { content: css, file: slugFilename(active, 'tokens.css'), mime: 'text/css' }

  return (
    <>
      <PageHeader title="Developer handoff" description="One document for engineers: token reference, component and variant specifications, typography, colour and spacing rules, accessibility notes and CSS references, generated from the current system and the mapping tables." actions={<><CopyButton value={current.content} label="Copy" /><Button variant="primary" icon={<Download size={14} />} onClick={() => { downloadText(current.file, current.content, current.mime); toast({ title: `Downloaded ${current.file}` }) }}>Download</Button></>} />
      <Tabs ariaLabel="Format" variant="pills" value={tab} onChange={setTab} items={[{ id: 'markdown', label: 'Markdown' }, { id: 'json', label: 'JSON' }, { id: 'css', label: 'CSS' }]} className="mb-4" />
      {tab === 'markdown' ? <Card padded={false}><div className="scrollbar-thin max-h-[760px] overflow-auto px-6 py-5"><Markdown source={markdown} /></div></Card> : <CodeBlock code={current.content} filename={current.file} language={tab === 'json' ? 'json' : 'css'} mime={current.mime} maxHeight={760} />}
    </>
  )
}
