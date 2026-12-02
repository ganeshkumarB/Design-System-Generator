import { useMemo } from 'react'
import { Accessibility, ArrowRight, Blocks, Braces, Download, FileCode2, FileJson2, FileText, History, Moon, Sun, Wind } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { auditAccessibility } from '../../engine/a11y'
import { BUNDLE, COMPONENT_SOURCE_FILES, EXPORTS, slugFilename } from '../../engine/exporters'
import { buildTokenIndex, type TokenTier } from '../../engine/tokenModel'
import { componentCatalog } from '../../engine/componentCatalog'
import { Badge, Button, Card, KeyValue, PageHeader } from '../../components/common'
import { downloadText } from '../../utils/download'
import { cx, formatRelative } from '../../utils/format'
import { HealthSummaryCard } from '../Intelligence/HealthSummaryCard'

const TIER_LABEL: Record<TokenTier, string> = { primitive: 'Primitive', semantic: 'Semantic', component: 'Component', custom: 'Custom' }

export default function HandoffPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active, activeTheme, saveState, lastSavedAt, versionsOf } = useDesignSystem()
  const { toast } = useToast()
  const index = useMemo(() => buildTokenIndex(active, activeTheme), [active, activeTheme])
  const tiers = useMemo(() => {
    const t: Record<TokenTier, number> = { primitive: 0, semantic: 0, component: 0, custom: 0 }
    for (const e of index) t[e.tier]++
    return t
  }, [index])
  const catalog = useMemo(() => componentCatalog(), [])
  const a11y = useMemo(() => auditAccessibility(active), [active])
  const versions = versionsOf(active.id)
  const semanticPerTheme = Object.keys(activeTheme.semantic).length
  const totalTokens = index.length + (active.themes.length - 1) * semanticPerTheme

  const downloadAll = () => {
    for (const a of BUNDLE) downloadText(slugFilename(active, a.filename), a.build(active), a.mime)
    toast({ title: `Downloaded ${BUNDLE.length} files` })
  }
  const downloadComponents = () => {
    for (const f of COMPONENT_SOURCE_FILES) downloadText(f.filename, f.build(active), 'text/plain')
    toast({ title: `Downloaded ${COMPONENT_SOURCE_FILES.length} source files` })
  }

  const icon = (id: string) => id.startsWith('json') ? <FileJson2 size={14} /> : id === 'markdown' ? <FileText size={14} /> : id.startsWith('tailwind') ? <Wind size={14} /> : <FileCode2 size={14} />

  return (
    <>
      <PageHeader
        title="Developer handoff"
        description={`Everything an engineer needs from ${active.name} in one place: what exists, how healthy it is, and every export in its current state.`}
        actions={<Button variant="primary" icon={<Download size={14} />} onClick={downloadAll}>Download bundle ({BUNDLE.length} files)</Button>}
      />

      <div className="grid grid-cols-12 gap-4">
        <Card className="col-span-12 md:col-span-6 xl:col-span-3" title="Tokens" description={`${totalTokens.toLocaleString()} across ${active.themes.length} themes`} actions={<Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate('tokens')}>Explore</Button>}>
          <p className="text-[30px] font-semibold leading-9 tabular tracking-[-0.02em] text-ink">{index.length.toLocaleString()}</p>
          <p className="mb-3 text-[12px] text-ink-3">in the {activeTheme.name} theme</p>
          <dl className="divide-y divide-line">
            {(Object.keys(tiers) as TokenTier[]).map((t) => <KeyValue key={t} label={TIER_LABEL[t]} value={tiers[t]} mono />)}
          </dl>
        </Card>

        <Card className="col-span-12 md:col-span-6 xl:col-span-3" title="Components" description={`${catalog.length} in the studio`} actions={<Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate('components')}>Studio</Button>}>
          <p className="text-[30px] font-semibold leading-9 tabular tracking-[-0.02em] text-ink">{catalog.length}</p>
          <p className="mb-3 text-[12px] text-ink-3">{catalog.reduce((n, c) => n + Math.max(1, c.variants.length), 0)} variants · {COMPONENT_SOURCE_FILES.filter((f) => f.language === 'tsx').length} React source files</p>
          <dl className="divide-y divide-line">
            {Array.from(new Set(catalog.map((c) => c.category))).map((cat) => <KeyValue key={cat} label={cat} value={catalog.filter((c) => c.category === cat).length} mono />)}
          </dl>
        </Card>

        <Card className="col-span-12 md:col-span-6 xl:col-span-3" title="Themes" description={`${active.themes.length} theme${active.themes.length === 1 ? '' : 's'} · ${semanticPerTheme} semantic tokens each`} actions={<Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate('themes')}>Builder</Button>}>
          <ul className="flex flex-col gap-1.5">
            {active.themes.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 text-[13px]">
                <span className="inline-flex items-center gap-1.5 text-ink">{t.mode === 'dark' ? <Moon size={13} className="text-ink-3" aria-hidden /> : <Sun size={13} className="text-ink-3" aria-hidden />}{t.name}</span>
                <span className="flex items-center gap-1.5">{t.id === activeTheme.id && <Badge tone="accent">active</Badge>}<span className="font-mono text-[11.5px] text-ink-4">{t.id === (active.themes.find((x) => x.mode === 'light') ?? active.themes[0]).id ? ':root' : `[data-theme="${t.id}"]`}</span></span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="col-span-12 md:col-span-6 xl:col-span-3" title="Last updated" description={saveState === 'saved' && lastSavedAt ? `Saved locally ${formatRelative(lastSavedAt)}` : 'Saving…'} actions={<Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate('systems')}>Versions</Button>}>
          <dl className="divide-y divide-line">
            <KeyValue label="Updated" value={<time dateTime={active.updatedAt} title={new Date(active.updatedAt).toLocaleString()}>{formatRelative(active.updatedAt)}</time>} />
            <KeyValue label="Created" value={new Date(active.createdAt).toLocaleDateString()} />
            <KeyValue label="Version" value={active.version} mono />
            <KeyValue label="Snapshots" value={<span className="inline-flex items-center gap-1"><History size={12} aria-hidden />{versions.length}</span>} />
          </dl>
        </Card>

        <HealthSummaryCard className="col-span-12 xl:col-span-7" onNavigate={onNavigate} />

        <Card className="col-span-12 xl:col-span-5" title="Accessibility" description={`WCAG 2.2 ${a11y.target.toUpperCase()} colour checks across ${a11y.themes.length} themes`} actions={<Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate('accessibility')}>Full audit</Button>}>
          <div className="mb-3 grid grid-cols-3 gap-2">
            {(['pass', 'warn', 'fail'] as const).map((s) => (
              <div key={s} className={cx('rounded-control border px-3 py-2', s === 'pass' ? 'border-emerald-200 bg-emerald-50' : s === 'warn' ? 'border-amber-200 bg-amber-50' : 'border-red-200 bg-red-50')}>
                <p className={cx('text-[11px] font-semibold uppercase tracking-[0.06em]', s === 'pass' ? 'text-emerald-700' : s === 'warn' ? 'text-amber-700' : 'text-red-700')}>{s === 'warn' ? 'Warnings' : s}</p>
                <p className="text-[22px] font-semibold leading-7 tabular text-ink">{a11y.counts[s]}</p>
              </div>
            ))}
          </div>
          <ul className="flex flex-col gap-1 text-[12.5px]">
            {a11y.themes.map((t) => (
              <li key={t.themeId} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-ink-2"><Accessibility size={13} aria-hidden className="text-ink-3" />{t.themeName}</span>
                <span className="font-mono text-[11.5px] tabular text-ink-3">{t.counts.pass} / {t.counts.warn} / {t.counts.fail}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11.5px] text-ink-4">Colour checks only; not a compliance statement.</p>
        </Card>

        <Card className="col-span-12" title="Exports" description="Each file is generated from the current saved tokens when you click." padded={false}>
          <ul className="grid grid-cols-1 divide-y divide-line md:grid-cols-2 md:divide-y-0 xl:grid-cols-4">
            {EXPORTS.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 border-line px-5 py-3 md:border-b xl:[&:nth-child(n+5)]:border-b-0">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-ink-2">{icon(a.id)}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-ink">{a.label}</span>
                    <span className="block truncate font-mono text-[11px] text-ink-4">{slugFilename(active, a.filename)}</span>
                  </span>
                </span>
                <Button size="xs" variant="secondary" icon={<Download size={12} />} onClick={() => { downloadText(slugFilename(active, a.filename), a.build(active), a.mime); toast({ title: `Downloaded ${a.filename}` }) }}>Get</Button>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-ink-2"><Blocks size={14} /></span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium text-ink">React component sources</span>
                  <span className="block truncate font-mono text-[11px] text-ink-4">{COMPONENT_SOURCE_FILES.length} files · Button, Input, Card…</span>
                </span>
              </span>
              <Button size="xs" variant="secondary" icon={<Download size={12} />} onClick={downloadComponents}>Get</Button>
            </li>
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3 text-[12.5px] text-ink-3">
            <span className="inline-flex items-center gap-1.5"><Braces size={13} aria-hidden />Token paths map to CSS variables one-to-one; themes switch by <span className="font-mono">data-theme</span>.</span>
            <Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate('css')}>Open export centre</Button>
          </div>
        </Card>
      </div>
    </>
  )
}
