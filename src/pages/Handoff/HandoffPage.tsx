import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { AlertTriangle, ArrowDown, ArrowRight, Check, Download, History } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { auditAccessibility } from '../../engine/a11y'
import { COMPONENT_SOURCE_FILES, EXPORTS, slugFilename, type ExportArtifact } from '../../engine/exporters'
import { buildTokenIndex, type TokenTier } from '../../engine/tokenModel'
import { normaliseSelection } from '../../studio/catalog'
import { semanticColor } from '../../engine/resolve'
import { defaultExportOptions, exportTokens } from '../../figma'
import type { TokenFormat } from '../../figma/types/figma.types'
import { Badge, Button, Card, CopyButton, PageHeader, Tabs } from '../../components/common'
import { downloadText } from '../../utils/download'
import { cx, formatRelative } from '../../utils/format'
import { HealthSummaryCard } from '../Intelligence/HealthSummaryCard'
import { ComponentsArt, ThemesArt } from '../Guidelines/GuidelineArt'

/* ---------- File glyphs: one small paper per file type, so the exports read at a glance ---------- */

type Kind = 'css' | 'json' | 'tw' | 'js' | 'md' | 'tsx'
const KIND_OF = (a: ExportArtifact): Kind => (a.id.startsWith('tailwind-v3') ? 'js' : a.id.startsWith('tailwind') ? 'tw' : a.language === 'json' ? 'json' : a.language === 'markdown' ? 'md' : 'css')
const KIND: Record<Kind, { label: string; chip: string }> = {
  css: { label: 'CSS', chip: 'bg-sky-100 text-sky-800' },
  tw: { label: 'TW', chip: 'bg-cyan-100 text-cyan-800' },
  json: { label: 'JSON', chip: 'bg-amber-100 text-amber-800' },
  js: { label: 'JS', chip: 'bg-yellow-100 text-yellow-800' },
  md: { label: 'MD', chip: 'bg-slate-200 text-ink-2' },
  tsx: { label: 'TSX', chip: 'bg-violet-100 text-violet-800' },
}

function FileGlyph({ kind, className, style }: { kind: Kind; className?: string; style?: CSSProperties }) {
  return (
    <span aria-hidden className={cx('relative block h-12 w-10 shrink-0', className)} style={style}>
      <span className="absolute inset-0 rounded-[6px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08),0_0_0_1px_rgba(15,23,42,0.08)] dark:bg-slate-100 dark:shadow-[0_0_0_1px_var(--color-line-strong)] [clip-path:polygon(0_0,68%_0,100%_24%,100%_100%,0_100%)]" />
      <span className="absolute right-0 top-0 h-[24%] w-[32%] rounded-bl-[4px] bg-slate-200" />
      <span className="absolute left-2 right-3 top-[38%] flex flex-col gap-[3px]"><span className="h-[2px] rounded-full bg-slate-200" /><span className="h-[2px] w-2/3 rounded-full bg-slate-200" /></span>
      <span className={cx('absolute -left-1.5 bottom-1.5 rounded-[4px] px-1 text-[8.5px] font-bold leading-[14px] tracking-[0.02em]', KIND[kind].chip)}>{KIND[kind].label}</span>
    </span>
  )
}

const bytes = (s: string) => new TextEncoder().encode(s).length
const kb = (n: number) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`)

/* ---------- Code sample: real lines from the generated files ---------- */

type Sample = 'css' | 'tailwind' | 'react'

/** The first line of the stylesheet that sets each variable, in the root block and in the dark block */
function cssSample(css: string): string {
  const lines = css.split('\n')
  const dark = lines.findIndex((l) => l.startsWith('[data-theme='))
  const pick = (name: string, from: number, to: number) => lines.slice(from, to).find((l) => l.trim().startsWith(`${name}:`))?.trim()
  const names = ['--color-text-primary', '--color-interactive-primary', '--spacing-4', '--radius-md']
  const root = names.map((n) => pick(n, 0, dark < 0 ? lines.length : dark)).filter(Boolean)
  const out = [':root {', ...root.map((l) => `  ${l}`), '}']
  if (dark >= 0) {
    const d = names.slice(0, 2).map((n) => pick(n, dark, lines.length)).filter(Boolean)
    if (d.length) out.push('', lines[dark].trim(), ...d.map((l) => `  ${l}`), '}')
  }
  return out.join('\n')
}

const TAILWIND_SAMPLE = `<button class="bg-interactive-primary text-text-on-primary
               rounded-md h-10 px-4 text-label">
  Save changes
</button>`

const reactSample = (themeId: string) => `import { Button, Input } from './components'

<div className="ds-root" data-theme="${themeId}">
  <Input label="Search accounts" />
  <Button variant="primary">Save changes</Button>
</div>`

/** Comments dim, strings and colours stand out; nothing else is parsed */
function Line({ text }: { text: string }) {
  if (/^\s*(\/\*|\/\/)/.test(text)) return <span className="text-slate-500">{text}</span>
  const parts = text.split(/("[^"]*"|'[^']*'|#[0-9a-f]{6}\b|--[a-z0-9-]+(?=:))/i)
  return (
    <>
      {parts.map((p, i) =>
        /^#[0-9a-f]{6}$/i.test(p) ? (
          <span key={i} className="text-[#f1f5f9]"><span className="mr-1 inline-block h-2.5 w-2.5 translate-y-[1px] rounded-[2px] ring-1 ring-white/25" style={{ background: p }} />{p}</span>
        ) : /^--/.test(p) ? <span key={i} className="text-sky-300">{p}</span>
          : /^["']/.test(p) ? <span key={i} className="text-emerald-300">{p}</span>
            : <span key={i} className="text-slate-300">{p}</span>,
      )}
    </>
  )
}

/* ---------- Readiness: what an engineer checks before taking the files ---------- */

function Ready({ tone, title, detail, action }: { tone: 'ok' | 'warn' | 'info'; title: string; detail: string; action?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full', tone === 'ok' ? 'bg-emerald-50 text-emerald-700' : tone === 'warn' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-ink-3')}>
        {tone === 'ok' ? <Check size={14} strokeWidth={2.5} aria-hidden /> : tone === 'warn' ? <AlertTriangle size={14} aria-hidden /> : <History size={14} aria-hidden />}
        <span className="sr-only">{tone === 'ok' ? 'Ready:' : tone === 'warn' ? 'Needs attention:' : ''}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-medium text-ink">{title}</span>
        <span className="block truncate text-[12px] text-ink-3">{detail}</span>
      </span>
      {action}
    </li>
  )
}

const TIER_LABEL: Record<TokenTier, string> = { primitive: 'core', semantic: 'purpose', component: 'component', custom: 'custom' }

export default function HandoffPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active, activeTheme, saveState, versionsOf } = useDesignSystem()
  const { toast } = useToast()
  const index = useMemo(() => buildTokenIndex(active, activeTheme), [active, activeTheme])
  const tiers = useMemo(() => {
    const t: Record<TokenTier, number> = { primitive: 0, semantic: 0, component: 0, custom: 0 }
    for (const e of index) t[e.tier]++
    return t
  }, [index])
  // The components this system chose in Build Components: the count every screen uses
  const chosen = useMemo(() => normaliseSelection(active.componentSelection).length, [active.componentSelection])
  const a11y = useMemo(() => auditAccessibility(active), [active])
  // Every file is built once per change, so the tiles can say how big each one is
  const files = useMemo(() => EXPORTS.map((a) => { const text = a.build(active); return { a, size: bytes(text), lines: text.split('\n').length, text } }), [active])
  const sources = useMemo(() => COMPONENT_SOURCE_FILES.map((f) => f.build(active)), [active])
  // Figma gets the same tokens as the code: the two formats Figma plugins read
  const figmaFiles = useMemo(() => (['tokens-studio', 'w3c'] as TokenFormat[]).map((format) => {
    const r = exportTokens(active, { ...defaultExportOptions(active), format })
    return { format, filename: format === 'w3c' ? 'figma-variables.json' : 'tokens-studio.json', result: r, size: bytes(r.content) }
  }), [active])
  const [sample, setSample] = useState<Sample>('css')

  const versions = versionsOf(active.id)
  const semanticPerTheme = Object.keys(activeTheme.semantic).length
  const totalTokens = index.length + (active.themes.length - 1) * semanticPerTheme
  const reactFiles = COMPONENT_SOURCE_FILES.filter((f) => f.language === 'tsx').length
  const bundleFiles = files.filter((f) => f.a.bundle)
  const bundleSize = bundleFiles.reduce((n, f) => n + f.size, 0)
  const lightId = (active.themes.find((t) => t.mode === 'light') ?? active.themes[0]).id
  const darkTheme = active.themes.find((t) => t.mode === 'dark')

  const code = sample === 'css' ? cssSample(files.find((f) => f.a.id === 'css')?.text ?? '') : sample === 'tailwind' ? TAILWIND_SAMPLE : reactSample(active.activeThemeId)
  const codeFile = sample === 'css' ? slugFilename(active, 'tokens.css') : sample === 'tailwind' ? 'App.html' : 'App.tsx'

  // A real path through the layers: the shade behind the primary action, the semantic name, an alias, a component
  const semanticRef = String(activeTheme.semantic['interactive.primary'] ?? 'primary.600')
  const primaryHex = semanticColor(active, 'interactive.primary', activeTheme.id)
  const darkRef = darkTheme ? String(darkTheme.semantic['interactive.primary'] ?? '') : ''
  const radiusMd = active.radius.find((r) => r.id === 'md')?.value ?? 8

  const downloadOne = (a: ExportArtifact, text: string) => { downloadText(slugFilename(active, a.filename), text, a.mime); toast({ title: `Downloaded ${slugFilename(active, a.filename)}` }) }
  const downloadAll = () => {
    for (const f of bundleFiles) downloadText(slugFilename(active, f.a.filename), f.text, f.a.mime)
    toast({ title: `Downloaded ${bundleFiles.length} files` })
  }
  const downloadComponents = () => {
    COMPONENT_SOURCE_FILES.forEach((f, i) => downloadText(f.filename, sources[i], 'text/plain'))
    toast({ title: `Downloaded ${COMPONENT_SOURCE_FILES.length} source files` })
  }

  const go = (id: RouteId, label: string) => <Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} aria-hidden />} onClick={() => onNavigate(id)} className="shrink-0">{label}</Button>

  const flow: { tier: string; count: string; route: RouteId; example: ReactNode }[] = [
    { tier: 'Core', count: `${tiers.primitive}`, route: 'tokens', example: <><span className="h-3 w-3 rounded-[3px]" style={{ background: primaryHex }} />{semanticRef}</> },
    { tier: 'Purpose', count: `${semanticPerTheme} × ${active.themes.length}`, route: 'themes', example: <>interactive.primary<span className="text-ink-4">→ {semanticRef}{darkRef && darkRef !== semanticRef ? ` / ${darkRef}` : ''}</span></> },
    { tier: 'Component', count: `${tiers.component}`, route: 'tokens', example: <>button.radius<span className="text-ink-4">→ radius.md · {radiusMd}px</span></> },
    { tier: 'Components', count: `${chosen}`, route: 'components', example: <><span className="inline-flex h-4 items-center px-1.5 text-[9.5px] font-semibold" style={{ background: primaryHex, color: semanticColor(active, 'text.on-primary', activeTheme.id), borderRadius: Math.min(radiusMd, 6) }}>Button</span>reads both</> },
  ]

  return (
    <>
      <PageHeader title="Developer handoff" description={`Everything an engineer needs to build with ${active.name}.`} />

      <div className="grid grid-cols-12 gap-4">
        {/* Lead: the bundle, whether it is ready, and what the code looks like */}
        {/* Two columns only when the card itself is wide enough; a narrow card stacks instead of wrapping word by word */}
        <Card className="@container col-span-12" padded={false}>
          <div className="grid grid-cols-1 @min-[960px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="flex flex-col gap-5 p-5 sm:p-6">
              <div className="flex items-center gap-5">
                <span aria-hidden className="flex h-[76px] shrink-0 items-center rounded-[12px] bg-surface-2 pl-5 pr-3">
                  {bundleFiles.map((f, i) => (
                    <FileGlyph key={f.a.id} kind={KIND_OF(f.a)} className="-ml-3 first:ml-0" style={{ transform: `rotate(${(i - (bundleFiles.length - 1) / 2) * 5}deg) translateY(${Math.abs(i - (bundleFiles.length - 1) / 2) * 2}px)` }} />
                  ))}
                </span>
                <span className="min-w-0">
                  <span className="block text-[17px] font-semibold tracking-[-0.01em] text-ink">The bundle</span>
                  <span className="block text-[12.5px] text-ink-3">{bundleFiles.length} files · {kb(bundleSize)} · built from the saved tokens</span>
                </span>
              </div>
              <Button variant="primary" className="h-10 w-full justify-center sm:w-auto sm:self-start" icon={<Download size={15} aria-hidden />} onClick={downloadAll}>Download bundle</Button>

              <ul aria-label="Readiness" className="flex flex-col divide-y divide-line border-t border-line">
                <Ready tone="ok" title={`${totalTokens.toLocaleString()} tokens`} detail={(Object.keys(tiers) as TokenTier[]).filter((t) => tiers[t] > 0).map((t) => `${tiers[t]} ${TIER_LABEL[t]}`).join(' · ')} action={go('tokens', 'Explore')} />
                {chosen > 0 ? (
                  <Ready tone="ok" title={`${chosen} component${chosen === 1 ? '' : 's'} chosen`} detail={`The download has React code for ${reactFiles} core files: Button, Input, Card and more`} action={go('components', 'Change')} />
                ) : (
                  <Ready tone="warn" title="No components chosen" detail={`Pick the set your product needs. The download still has ${reactFiles} core React files.`} action={go('components', 'Choose')} />
                )}
                {a11y.counts.fail > 0 ? (
                  <Ready tone="warn" title={`${a11y.counts.fail} contrast check${a11y.counts.fail === 1 ? '' : 's'} fail`} detail={`${a11y.counts.pass} pass · ${a11y.counts.warn} warnings · WCAG ${a11y.target.toUpperCase()}, colour only`} action={go('accessibility', 'Fix')} />
                ) : (
                  <Ready tone="ok" title="Every contrast check passes" detail={`${a11y.counts.pass} checks · WCAG ${a11y.target.toUpperCase()}, colour only`} action={go('accessibility', 'Audit')} />
                )}
                <Ready
                  tone="info"
                  title={`Version ${active.version}`}
                  detail={`${saveState === 'error' ? 'Not saved' : saveState === 'saved' ? `Edited ${formatRelative(active.updatedAt)}` : 'Saving…'} · ${versions.length} snapshot${versions.length === 1 ? '' : 's'}`}
                  action={go('systems', 'Versions')}
                />
              </ul>
            </div>

            <div className="flex min-w-0 flex-col gap-3 border-t border-line bg-surface-2 p-4 sm:p-5 @min-[960px]:border-l @min-[960px]:border-t-0">
              <div className="flex items-center justify-between gap-3">
                <Tabs<Sample> variant="pills" ariaLabel="Code sample" value={sample} onChange={setSample} items={[{ id: 'css', label: 'CSS variables' }, { id: 'tailwind', label: 'Tailwind' }, { id: 'react', label: 'React' }]} />
                <CopyButton value={code} size="xs" label="Copy" />
              </div>
              <div role="tabpanel" aria-label={`${codeFile} sample`} className="overflow-hidden rounded-[10px] bg-slate-900">
                <div className="flex items-center gap-1.5 border-b border-white/10 px-3.5 py-2">
                  <span aria-hidden className="flex gap-1"><span className="h-2 w-2 rounded-full bg-white/15" /><span className="h-2 w-2 rounded-full bg-white/15" /><span className="h-2 w-2 rounded-full bg-white/15" /></span>
                  <span className="ml-2 truncate font-mono text-[11px] text-slate-400">{codeFile}</span>
                </div>
                <pre className="scrollbar-thin min-h-[206px] overflow-x-auto px-3.5 py-3 font-mono text-[12px] leading-[1.7]"><code>{code.split('\n').map((l, i) => <span key={i} className="block min-h-[1.7em]"><Line text={l} /></span>)}</code></pre>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-[11.5px] font-medium text-ink-3">Renders as</span>
                <div className="rounded-[10px] bg-surface ring-1 ring-line [&>div]:bg-transparent"><ComponentsArt ds={active} /></div>
              </div>
            </div>
          </div>
        </Card>

        {/* Designers get a library from the same tokens engineers get as code */}
        <Card className="col-span-12" title="Figma" description="The same tokens as the code, for a Figma library. Each theme becomes a mode when imported.">
          <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {figmaFiles.map((f) => (
              <li key={f.format} className="min-w-0">
                <FileTile kind="json" title={f.format === 'w3c' ? 'Figma variables (W3C)' : 'Tokens Studio plugin'} filename={slugFilename(active, f.filename)} meta={`${kb(f.size)} · ${active.themes.length} theme${active.themes.length === 1 ? '' : 's'}`} onClick={() => { downloadText(slugFilename(active, f.filename), f.result.content, f.result.mime); toast({ title: `Downloaded ${slugFilename(active, f.filename)}` }) }} />
              </li>
            ))}
          </ul>
        </Card>

        {/* How a value travels from a shade to a component */}
        <Card className="col-span-12" title="How tokens flow" description="Change a core value and every layer after it follows.">
          <ol className="grid gap-2 md:grid-cols-[repeat(4,minmax(0,1fr))] md:gap-0">
            {flow.map((f, i) => (
              <li key={f.tier} className="flex flex-col items-stretch md:flex-row md:items-center">
                <button
                  type="button"
                  onClick={() => onNavigate(f.route)}
                  className="flex min-w-0 flex-1 flex-col gap-2 rounded-[10px] bg-surface-2 p-3.5 text-left outline-none transition-shadow hover:ring-1 hover:ring-line-strong focus-visible:ring-2 focus-visible:ring-accent-500"
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-[12px] font-medium text-ink-3">{f.tier}</span>
                    <span className="text-[18px] font-semibold tabular-nums leading-6 text-ink">{f.count}</span>
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[11.5px] text-ink-2">{f.example}</span>
                </button>
                {i < flow.length - 1 && (
                  <span aria-hidden className="grid place-items-center py-1 text-ink-4 md:px-1.5 md:py-0">
                    <ArrowRight size={14} className="hidden md:block" /><ArrowDown size={14} className="md:hidden" />
                  </span>
                )}
              </li>
            ))}
          </ol>
        </Card>

        <HealthSummaryCard className="col-span-12 xl:col-span-7" onNavigate={onNavigate} />

        <Card className="col-span-12 xl:col-span-5" title="Themes" description={`Switched with one attribute · ${semanticPerTheme} purpose tokens each`} actions={go('themes', 'Builder')}>
          <div className="[&>div]:p-3.5"><ThemesArt ds={active} /></div>
          <ul className="mt-3 flex flex-col gap-1.5">
            {active.themes.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="flex items-center gap-1.5 text-ink-2">{t.name}{t.id === activeTheme.id && <Badge tone="accent">active</Badge>}</span>
                <span className="font-mono text-[11.5px] text-ink-3">{t.id === lightId ? ':root' : `[data-theme="${t.id}"]`}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="col-span-12" title="Every file" description="Each is generated from the saved tokens when you click it." actions={go('css', 'Export centre')}>
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {files.map(({ a, size, lines, text }) => (
              <li key={a.id} className="min-w-0">
                <FileTile kind={KIND_OF(a)} title={a.label} filename={slugFilename(active, a.filename)} meta={`${kb(size)} · ${lines} lines`} inBundle={a.bundle} onClick={() => downloadOne(a, text)} />
              </li>
            ))}
            <li className="min-w-0">
              <FileTile kind="tsx" title="React components" filename={`${reactFiles} components · README, helpers`} meta={kb(sources.reduce((n, s) => n + bytes(s), 0))} onClick={downloadComponents} />
            </li>
          </ul>
        </Card>
      </div>
    </>
  )
}

function FileTile({ kind, title, filename, meta, inBundle, onClick }: { kind: Kind; title: string; filename: string; meta: string; inBundle?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Download ${title}, ${filename}`}
      className="group flex h-full w-full items-center gap-3.5 rounded-[12px] border border-line bg-surface p-3 pl-4 text-left outline-none transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-card focus-visible:ring-2 focus-visible:ring-accent-500"
    >
      <FileGlyph kind={kind} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-ink" title={title}>{title}</span>
        <span className="block truncate font-mono text-[11px] text-ink-4">{filename}</span>
        <span className="flex items-center gap-1.5 text-[11.5px] text-ink-3">{meta}{inBundle && <span className="rounded-[5px] bg-slate-100 px-1.5 text-[10.5px] font-medium text-ink-3">In bundle</span>}</span>
      </span>
      <Download size={15} aria-hidden className="shrink-0 text-ink-4 transition-colors group-hover:text-ink" />
    </button>
  )
}
