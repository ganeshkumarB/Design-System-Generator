import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Download, Moon, Sun } from 'lucide-react'
import type { PageProps } from '../../App'
import { Button, Dialog, DsPreview, ErrorBoundary, SegmentedControl, usePreviewTheme } from '../../components/common'
import { GALLERY, galleryPreview } from '../../component-generator/gallery'
import { TEMPLATES } from '../../component-generator/templates'
import { VIEWPORTS, type ComponentDefinition } from '../../component-generator/types/component.types'
import { ComponentRenderer } from '../../component-generator/render/ComponentRenderer'
import { useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import { getTheme } from '../../engine/resolve'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { useToast } from '../../hooks/useToast'
import { useDesignSystem } from '../../store/designSystemStore'
import { downloadBytes } from '../../utils/download'
import { readJson, writeJson } from '../../workspace/storage'
import { buildComponentPackage, buildSystemPackage, type ExportPackage } from '../../codestudio/package'
import { withStableIds } from '../../codestudio/stableIds'
import type { PreviewPick } from '../../codestudio/preview'
import { compareWithSnapshot, snapshotKey, snapshotStore, useStudioSettings } from '../../codestudio/store'
import { loadTailwind, type TailwindRuntime } from '../../codestudio/tailwindRuntime'
import { exportLinkedCss } from '../../codestudio/tokens'
import { STYLING_LABEL, stylingNote, type StudioIssue, type StudioSettings } from '../../codestudio/types'
import { createZip } from '../../codestudio/zip'
import { CodePanel, type CodeTab } from './CodePanel'
import { PreviewPanel, type PreviewMode, type ViewportId } from './PreviewPanel'
import { SourceList } from './SourceList'
import { sourceKey, type SourceItem } from './sources'
import { Splitter } from './Splitter'

// ------------------------------------------------------------- Tailwind compiler, loaded on demand

let twState: { status: 'idle' | 'loading' | 'ready' | 'error'; runtime: TailwindRuntime | null } = { status: 'idle', runtime: null }
const twListeners = new Set<() => void>()
const setTw = (next: typeof twState) => { twState = next; for (const l of twListeners) l() }
function ensureTailwind() {
  if (twState.status === 'loading' || twState.status === 'ready') return
  setTw({ status: 'loading', runtime: null })
  loadTailwind().then((runtime) => setTw({ status: 'ready', runtime }), () => setTw({ status: 'error', runtime: null }))
}
const useTailwind = () => useSyncExternalStore((l) => { twListeners.add(l); return () => twListeners.delete(l) }, () => twState, () => twState)

// ------------------------------------------------------------- panel widths (a per-viewer convenience)

/** Gallery and template definitions are built once, with ids derived from their slug, so exports match across sessions */
const builtDefs = new Map<string, ComponentDefinition>()
function builtDef(key: string, kind: string, id: string): ComponentDefinition | null {
  const cached = builtDefs.get(key)
  if (cached) return cached
  const item = kind === 'gallery' ? GALLERY.find((g) => g.id === id) : undefined
  const built = item ? galleryPreview(item) : kind === 'template' ? TEMPLATES.find((t) => t.id === id)?.build() : undefined
  const made = built && withStableIds(built)
  if (made) builtDefs.set(key, made)
  return made ?? null
}

const LAYOUT_KEY = 'dsg.codestudio.layout.v1'
interface Layout { left: number; right: number }
const DEFAULT_LAYOUT: Layout = { left: 232, right: 460 }

type Pending = { kind: 'component' | 'system'; pkg: ExportPackage; key: string; label: string; changed: number | null; changedPaths: string[]; empty: boolean }

export default function CodeStudioPage({ onNavigate }: PageProps) {
  const { active: ds } = useDesignSystem()
  const lib = useComponentLibrary()
  const [settings, saveSettings] = useStudioSettings()
  const { toast } = useToast()
  const tw = useTailwind()
  const needsTailwind = settings.styling === 'tailwind'
  // Load when Tailwind is chosen (which also retries after an error), and again if the state was reset
  const twIdle = tw.status === 'idle'
  useEffect(() => { if (needsTailwind) ensureTailwind() }, [needsTailwind, twIdle])
  const twReady = !needsTailwind || tw.status === 'ready'
  const order = tw.runtime?.order

  // Sources
  const items = useMemo<SourceItem[]>(() => [
    ...lib.components.map((c) => ({ kind: 'saved' as const, id: c.id, name: c.name, category: c.category })),
    ...GALLERY.map((g) => ({ kind: 'gallery' as const, id: g.id, name: g.name, category: g.category })),
    ...TEMPLATES.map((t) => ({ kind: 'template' as const, id: t.id, name: t.name, category: t.category })),
  ], [lib.components])
  const [selected, setSelected] = useState(() => {
    const id = readQueryParamOnce('id')
    if (id && lib.byId[id]) return `saved:${id}`
    return lib.components[0] ? `saved:${lib.components[0].id}` : `gallery:${GALLERY[0].id}`
  })
  const def = useMemo<ComponentDefinition | null>(() => {
    const [kind, ...rest] = selected.split(':')
    const id = rest.join(':')
    return kind === 'saved' ? lib.byId[id] ?? null : builtDef(selected, kind, id)
  }, [selected, lib.byId])

  // Preview controls
  const startTheme = usePreviewTheme(ds)
  const [themeId, setThemeId] = useState(() => startTheme.id)
  const theme = ds.themes.find((t) => t.id === themeId) ?? getTheme(ds)
  const [viewport, setViewport] = useState<ViewportId>(() => (typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'desktop'))
  const [mode, setMode] = useState<PreviewMode>('live')
  const [pickState, setPickState] = useState<PreviewPick & { for: string }>({ for: '', variantId: '', sizeId: '', state: 'default' })
  const pick: PreviewPick = def && pickState.for === def.id && def.variants.some((v) => v.id === pickState.variantId) ? pickState : { variantId: def?.defaultVariantId ?? '', sizeId: def?.defaultSizeId ?? '', state: 'default' }
  const setPick = (p: PreviewPick) => def && setPickState({ ...p, for: def.id })
  const [fullscreen, setFullscreen] = useState(false)
  const [tab, setTab] = useState<CodeTab>('code')
  const [layout, setLayoutState] = useState<Layout>(() => ({ ...DEFAULT_LAYOUT, ...readJson<Partial<Layout>>(LAYOUT_KEY, {}) }))
  const setLayout = (next: Layout) => { setLayoutState(next); writeJson(LAYOUT_KEY, next) }
  const [snapTick, setSnapTick] = useState(0)
  const [pending, setPending] = useState<Pending | null>(null)

  useEffect(() => {
    if (!fullscreen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFullscreen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen])

  // Generation: recomputed whenever the definition, the system or the settings change
  const gen = useMemo(() => {
    if (!def || !twReady) return null
    try { return { pkg: buildComponentPackage(def, ds, lib.byId, settings, { tailwindOrder: order }), error: null } } catch (e) { return { pkg: null, error: (e as Error).message } }
  }, [def, ds, lib.byId, settings, twReady, order])
  const pkg = gen?.pkg ?? null
  const out = pkg?.outputs[0] ?? null
  const compiled = useMemo(() => (out?.tailwind && tw.runtime ? tw.runtime.compile(out.preview.candidates) : null), [out, tw.runtime])
  const issues = useMemo<StudioIssue[]>(() => [...(pkg?.issues ?? []), ...(compiled?.invalid.map((c) => ({ id: `tw-invalid:${c}`, severity: 'error' as const, check: 'unsupported' as const, message: `Tailwind does not recognise ${c}` })) ?? [])], [pkg, compiled])
  const tokenCss = useMemo(() => exportLinkedCss(ds), [ds])
  const key = snapshotKey('component', selected, settings)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const changes = useMemo(() => (pkg ? compareWithSnapshot(snapshotStore.get(key), pkg.files) : null), [pkg, key, snapTick])

  // Exports: validated first, then zipped and downloaded; nothing is written anywhere else
  const startExport = (kind: 'component' | 'system') => {
    if (!twReady) return
    let p: ExportPackage, k: string, label: string
    if (kind === 'component') {
      if (!def) return
      p = buildComponentPackage(def, ds, lib.byId, settings, { tailwindOrder: order, tailwindCss: compiled?.css })
      k = key; label = def.name
    } else {
      const candidates = lib.components.flatMap((c) => buildComponentPackage(c, ds, lib.byId, settings, { tailwindOrder: order }).outputs[0].preview.candidates)
      p = buildSystemPackage(ds, lib.components, lib.byId, settings, { tailwindOrder: order, skipUnsupported: true, tailwindCss: tw.runtime && needsTailwind ? tw.runtime.compile(candidates).css : undefined })
      k = snapshotKey('system', ds.id, settings); label = ds.name
    }
    const prev = compareWithSnapshot(snapshotStore.get(k), p.files)
    const changedPaths = prev ? prev.filter((c) => c.status !== 'same').map((c) => `${c.path.slice(p.root.length + 1)} (${c.status})`) : []
    const changed = prev ? changedPaths.length : null
    const errors = p.issues.filter((i) => i.severity === 'error').length
    const leftOut = p.issues.filter((i) => i.id.startsWith('left-out:')).length
    const empty = kind === 'system' && lib.components.length === 0
    const next: Pending = { kind, pkg: p, key: k, label, changed, changedPaths, empty }
    if (errors || leftOut || empty || (changed !== null && changed > 0)) { setPending(next); return }
    finish(next)
  }
  const finish = useCallback((p: Pending) => {
    const zip = createZip(p.pkg.files.map((f) => ({ path: f.path, content: f.content })))
    downloadBytes(`${p.pkg.root}.zip`, zip, 'application/zip')
    const kept = snapshotStore.record(p.key, p.label, p.pkg.files)
    setSnapTick((n) => n + 1)
    setPending(null)
    toast({ title: `Downloaded ${p.pkg.root}.zip`, description: `${p.pkg.files.length} files · ${stylingNote(settings)}${kept ? '' : ' · too large to keep for the next diff'}` })
  }, [settings, toast])

  const changeSettings = (next: StudioSettings) => {
    if (next.framework === 'html' && next.styling === 'css-modules') { next = { ...next, styling: 'css' }; toast({ title: 'Switched to CSS', description: 'CSS Modules are imported from JavaScript by a bundler, which HTML output does not have.' }) }
    saveSettings(next)
  }

  const docsPreview = def && (
    <ErrorBoundary label="The variant preview">
      <DsPreview ds={ds} theme={theme} pinned className="flex flex-wrap items-start gap-6 rounded-control border border-line p-5">
        {def.variants.map((v) => <div key={v.id} className="flex flex-col gap-2"><span className="text-[11px] font-medium" style={{ color: 'var(--ds-color-text-tertiary)' }}>{v.name}</span><ComponentRenderer def={def} ds={ds} theme={theme} ctx={{ variantId: v.id, sizeId: def.defaultSizeId, state: 'default', viewportWidth: 1280, library: lib.byId }} /></div>)}
      </DsPreview>
    </ErrorBoundary>
  )

  const twNote = needsTailwind && (tw.status === 'loading' || tw.status === 'idle') ? 'Loading the Tailwind compiler…' : needsTailwind && tw.status === 'error' ? 'The Tailwind compiler could not load. Check your connection and choose Tailwind again.' : null
  const errorCount = issues.filter((i) => i.severity === 'error').length

  return (
    <>
      <header className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">Code Studio</h1>
          <p className="max-w-[720px] text-[13px] text-ink-3">Code, tokens and docs generated from your component definitions by deterministic templates: the same input always gives the same files. Preview, check and download; nothing is written to a connected repository.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon={<Download size={14} />} disabled={!pkg || !twReady} onClick={() => startExport('component')}>Export component</Button>
          <Button variant="secondary" icon={<Download size={14} />} disabled={!twReady} onClick={() => startExport('system')} >Export system</Button>
        </div>
      </header>

      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-line bg-surface px-3 py-2" role="toolbar" aria-label="Output settings">
        <SegmentedControl ariaLabel="Framework" size="sm" value={settings.framework} onChange={(framework) => changeSettings({ ...settings, framework })} options={[{ value: 'react', label: 'React' }, { value: 'html', label: 'HTML' }]} />
        {settings.framework === 'react'
          ? <SegmentedControl ariaLabel="Language" size="sm" value={settings.language} onChange={(language) => changeSettings({ ...settings, language })} options={[{ value: 'ts', label: 'TypeScript' }, { value: 'js', label: 'JavaScript' }]} />
          : <span className="text-[12px] text-ink-4">Static HTML, no script</span>}
        <SegmentedControl ariaLabel="Styling" size="sm" value={settings.styling} onChange={(styling) => changeSettings({ ...settings, styling })} options={(settings.framework === 'react' ? (['css', 'css-modules', 'tailwind'] as const) : (['css', 'tailwind'] as const)).map((s) => ({ value: s, label: STYLING_LABEL[s] }))} />
        <span className="hidden h-5 w-px bg-line sm:block" aria-hidden />
        <SegmentedControl ariaLabel="Viewport" size="sm" value={viewport} onChange={setViewport} options={VIEWPORTS.map((v) => ({ value: v.id, label: `${v.name} ${v.width}` }))} />
        <SegmentedControl ariaLabel="Theme" size="sm" value={theme.id} onChange={setThemeId} options={ds.themes.map((t) => ({ value: t.id, label: <>{t.mode === 'dark' ? <Moon size={11} aria-hidden /> : <Sun size={11} aria-hidden />}{t.name}</> }))} />
        <span className="ml-auto text-[12px] text-ink-3" role="status">{twNote ?? (out ? (out.supported ? `${errorCount ? `${errorCount} error${errorCount === 1 ? '' : 's'}` : 'All checks pass'} · ${pkg!.files.length} files` : 'Not supported with these settings') : '')}</span>
      </div>

      <div className="flex flex-col gap-3 lg:h-[calc(100dvh-15rem)] lg:min-h-[560px] lg:flex-row lg:gap-0">
        <aside className="flex h-72 min-h-0 flex-col overflow-hidden rounded-card border border-line bg-surface lg:h-auto lg:w-[var(--studio-left)] lg:shrink-0" style={{ '--studio-left': `${layout.left}px` } as React.CSSProperties} aria-label="Component sources">
          <SourceList items={items} selected={selected} onSelect={(i) => setSelected(sourceKey(i))} />
        </aside>
        <Splitter label="Resize component list" value={layout.left} min={180} max={360} onChange={(left) => setLayout({ ...layout, left })} />
        <div className="min-h-[360px] min-w-0 flex-1">
          {!def ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 rounded-card border border-line bg-surface p-6 text-center">
              <p className="text-[13.5px] font-medium text-ink">This component is no longer in the library</p>
              <Button size="sm" onClick={() => onNavigate('cg-library')}>Open My Components</Button>
            </div>
          ) : (
            <PreviewPanel def={def} ds={ds} theme={theme} library={lib.byId} out={out} pick={pick} onPick={setPick} viewport={viewport} mode={mode} onMode={setMode} tokenCss={tokenCss} tailwindCss={compiled?.css ?? null} tailwindState={tw.status} fullscreen={fullscreen} onFullscreen={setFullscreen} />
          )}
        </div>
        <Splitter label="Resize code panel" value={layout.right} min={340} max={760} invert onChange={(right) => setLayout({ ...layout, right })} />
        <div className="h-[70vh] min-h-[420px] min-w-0 lg:h-auto lg:w-[var(--studio-right)] lg:shrink-0" style={{ '--studio-right': `${layout.right}px` } as React.CSSProperties}>
          {gen?.error ? (
            <div role="alert" className="h-full rounded-card border border-red-200 bg-red-50 p-4 text-[13px] text-red-800">Generation failed: {gen.error}</div>
          ) : pkg && out ? (
            <CodePanel files={pkg.files} issues={issues} docs={out.docs} docsPreview={docsPreview} changes={changes} tab={tab} onTab={setTab} root={pkg.root} unsupported={out.supported ? null : { reasons: out.blockers.map((b) => b.message.replace(/^Tailwind: /, '')), fallback: settings.styling !== 'css' ? { label: 'Use plain CSS', onClick: () => changeSettings({ ...settings, styling: 'css' }) } : undefined }} />
          ) : (
            <div role="status" className="flex h-full items-center justify-center rounded-card border border-line bg-surface p-6 text-[12.5px] text-ink-3">{twNote ?? 'Pick a component.'}</div>
          )}
        </div>
      </div>

      <Dialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending?.kind === 'system' ? `Export ${pending.label}` : `Export ${pending?.label ?? ''}`}
        description={pending ? `${pending.pkg.files.length} files in ${pending.pkg.root}.zip · ${stylingNote(settings)}` : undefined}
        footer={<><Button variant="ghost" onClick={() => setPending(null)}>Cancel</Button><Button variant={pending?.pkg.issues.some((i) => i.severity === 'error') ? 'danger' : 'primary'} onClick={() => pending && finish(pending)}>{pending?.pkg.issues.some((i) => i.severity === 'error') ? 'Download anyway' : 'Download'}</Button></>}
      >
        {pending && <ExportSummary pending={pending} />}
      </Dialog>
    </>
  )
}

function ExportSummary({ pending }: { pending: Pending }) {
  const errors = pending.pkg.issues.filter((i) => i.severity === 'error')
  const left = pending.pkg.issues.filter((i) => i.id.startsWith('left-out:'))
  return (
    <div className="space-y-3 text-[13px] text-ink-2">
      {errors.length > 0 && (
        <div>
          <p className="font-medium text-red-700">{errors.length} check{errors.length === 1 ? '' : 's'} failed</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[12.5px]">{errors.slice(0, 8).map((i) => <li key={i.id}>{i.message}</li>)}{errors.length > 8 && <li>and {errors.length - 8} more (see Checks)</li>}</ul>
        </div>
      )}
      {left.length > 0 && (
        <div>
          <p className="font-medium text-ink">{left.length} component{left.length === 1 ? '' : 's'} left out</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[12.5px]">{left.slice(0, 8).map((i) => <li key={i.id}>{i.message}</li>)}</ul>
          <p className="mt-1 text-[12px] text-ink-3">Export them with CSS or CSS Modules instead.</p>
        </div>
      )}
      {pending.empty && <p>Your library has no saved components, so this ZIP holds the tokens, theme and docs only. Gallery and template components are included once you save them to your library.</p>}
      {pending.changed !== null && pending.changed > 0 && (
        <div>
          <p>{pending.changed} file{pending.changed === 1 ? '' : 's'} differ from your last export with these settings{pending.kind === 'component' ? ' (see Changes)' : ''}. The download is a new ZIP; files you already copied into a project are not touched.</p>
          {pending.kind === 'system' && <ul className="mt-1 list-disc space-y-0.5 pl-5 font-mono text-[12px]">{pending.changedPaths.slice(0, 8).map((c) => <li key={c}>{c}</li>)}{pending.changedPaths.length > 8 && <li className="font-sans">and {pending.changedPaths.length - 8} more</li>}</ul>}
        </div>
      )}
    </div>
  )
}
