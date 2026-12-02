import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, CodeBlock, CopyButton, Field, Input, PageHeader, Switch, Tabs } from '../../components/common'
import { TOKEN_CATEGORIES, type TokenCategory } from '../../engine/tokenModel'
import { FORMAT_INFO, defaultExportOptions, exportTokens, previewTree } from '../../figma'
import type { TokenFormat } from '../../figma/types/figma.types'
import { downloadText } from '../../utils/download'
import { cx } from '../../utils/format'

export default function FigmaExportPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const { toast } = useToast()
  const [opts, setOpts] = useState(() => defaultExportOptions(active))
  const result = useMemo(() => exportTokens(active, opts), [active, opts])
  const tree = useMemo(() => previewTree(active, opts), [active, opts])
  const info = FORMAT_INFO[opts.format]
  const toggleCat = (c: TokenCategory) => setOpts((o) => ({ ...o, categories: o.categories.includes(c) ? o.categories.filter((x) => x !== c) : [...o.categories, c] }))
  const groups = useMemo(() => Array.from(new Set(tree.map((t) => t.group.split('.')[0]))), [tree])

  return (
    <>
      <PageHeader title="Export tokens for Figma" description="Choose a format, the categories and themes to include, and rename groups to match your Figma conventions. Files are generated from the saved tokens when you download." actions={<><CopyButton value={result.content} label="Copy" /><Button variant="primary" icon={<Download size={14} />} onClick={() => { downloadText(result.filename, result.content, result.mime); toast({ title: `Downloaded ${result.filename}`, description: `${result.tokenCount} tokens` }) }}>Download {result.filename}</Button></>} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4">
          <Card title="Format">
            <Tabs ariaLabel="Format" variant="pills" value={opts.format} onChange={(f: TokenFormat) => setOpts((o) => ({ ...o, format: f }))} items={(Object.keys(FORMAT_INFO) as TokenFormat[]).map((f) => ({ id: f, label: FORMAT_INFO[f].name }))} className="flex-wrap" />
            <p className="mt-3 text-[12.5px] leading-[1.5] text-ink-2">{info.description}</p>
            {info.limitations.length > 0 && <ul className="mt-2 list-disc pl-4 text-[12px] leading-[1.5] text-amber-800">{info.limitations.map((l) => <li key={l}>{l}</li>)}</ul>}
          </Card>
          <Card title="Categories" description={`${opts.categories.length} of ${TOKEN_CATEGORIES.length}`}>
            <div className="flex flex-wrap gap-1.5">{TOKEN_CATEGORIES.map((c) => <button key={c} type="button" aria-pressed={opts.categories.includes(c)} onClick={() => toggleCat(c)} className={cx('rounded-full border px-2.5 py-0.5 text-[12px]', opts.categories.includes(c) ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink-2')}>{c}</button>)}</div>
          </Card>
          <Card title="Themes" description="The base theme is always exported.">
            <ul className="flex flex-col gap-1.5">{active.themes.map((t) => <li key={t.id}><Switch checked={opts.themeIds.includes(t.id) || t.mode === 'light'} disabled={t.mode === 'light'} onChange={(v) => setOpts((o) => ({ ...o, themeIds: v ? [...o.themeIds, t.id] : o.themeIds.filter((x) => x !== t.id) }))} label={`${t.name} (${t.mode})`} /></li>)}</ul>
            {opts.format === 'tokens-studio' && <div className="mt-3"><Switch checked={opts.includeThemesConfig} onChange={(v) => setOpts((o) => ({ ...o, includeThemesConfig: v }))} label="Include $themes and $metadata" description="Tokens Studio theme configuration" /></div>}
          </Card>
          <Card title="Group names" description="Rename exported top-level groups; aliases are rewritten to match.">
            <div className="flex flex-col gap-2">{groups.map((g) => <Field key={g} label={g} htmlFor={`grp-${g}`}><Input id={`grp-${g}`} inputSize="sm" mono value={opts.groupNames[g] ?? ''} placeholder={g} onChange={(e) => setOpts((o) => ({ ...o, groupNames: { ...o.groupNames, [g]: e.target.value } }))} /></Field>)}</div>
          </Card>
        </aside>
        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Structure" description={`${result.tokenCount} tokens`} padded={false}>
            <ul className="grid grid-cols-1 divide-y divide-line md:grid-cols-2 md:divide-y-0">{tree.map((t) => <li key={t.group} className="flex items-center justify-between gap-3 border-line px-4 py-2 text-[12.5px] md:border-b"><span className="shrink-0 font-mono text-ink">{t.group}</span><span className="flex min-w-0 items-center gap-2"><span className="truncate font-mono text-[11px] text-ink-4">{t.sample.slice(0, 2).join(', ')}</span><Badge>{t.count}</Badge></span></li>)}</ul>
          </Card>
          <CodeBlock code={result.content} filename={result.filename} language={opts.format === 'css' ? 'css' : 'json'} mime={result.mime} maxHeight={620} />
          {result.limitations.length > 0 && <p className="text-[12px] text-ink-3">Limitations for this export: {result.limitations.join(' ')}</p>}
        </div>
      </div>
    </>
  )
}
