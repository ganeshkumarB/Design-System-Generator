import { useEffect, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Cloud, CloudAlert, CloudUpload, Download, FileCode2, FileJson2, FileText, FolderOpen, Loader2, Menu as MenuIcon, Search, Settings, SlidersHorizontal, User } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { NAV_GROUPS, areaEntry, areaOf } from './navigation'
import { routeHref } from '../../hooks/useHashRoute'
import { BrandMark } from './BrandMark'
import { cx } from '../../utils/format'
import { useDesignSystem } from '../../store/designSystemStore'
import { Button, IconButton, Menu } from '../common'
import { BUNDLE, artifact, slugFilename } from '../../engine/exporters'
import { downloadText } from '../../utils/download'
import { useToast } from '../../hooks/useToast'
import { useProfile } from '../../hooks/useProfile'
import { formatRelative } from '../../utils/format'
import { isArchived } from '../../workspace/projects'
import { usePrefs, type DefaultExportFormat } from '../../workspace/prefs'
import type { ExportArtifact } from '../../engine/exporters'

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/** The artifact a default-format download produces; `bundle` downloads every file */
const DEFAULT_FORMAT_ARTIFACT: Record<Exclude<DefaultExportFormat, 'bundle'>, ExportArtifact['id']> = { css: 'css', json: 'json', tailwind: 'tailwind', markdown: 'markdown' }

export function TopBar({ route, onNavigate, mobile, onOpenDrawer, onOpenSystems, onOpenProfile, onOpenSearch }: {
  route: RouteId
  onNavigate: (id: RouteId) => void
  mobile: boolean
  onOpenDrawer: () => void
  onOpenSystems: () => void
  onOpenProfile: () => void
  onOpenSearch: () => void
}) {
  const prefs = usePrefs()
  const { active, saveState, lastSavedAt, saveNow, systems, setActive } = useDesignSystem()
  const { toast } = useToast()
  const { profile } = useProfile()
  const area = areaOf(route)
  // Keeps "Saved 3 min ago" honest while nothing else re-renders the bar
  const [, tick] = useState(0)
  useEffect(() => { const t = window.setInterval(() => tick((n) => n + 1), 60_000); return () => window.clearInterval(t) }, [])

  const exportAll = () => {
    for (const e of BUNDLE) downloadText(slugFilename(active, e.filename), e.build(active), e.mime)
    toast({ title: `Exported ${BUNDLE.length} files`, description: BUNDLE.map((a) => a.filename).join(', ') })
  }
  const exportOne = (id: ExportArtifact['id']) => {
    // The JSON preference decides which of the two JSON formats a plain "JSON" download means
    const art = artifact(id === 'json' && prefs.export.jsonFormat === 'app' ? 'json-app' : id)
    downloadText(slugFilename(active, art.filename), art.build(active), art.mime)
    toast({ title: `Downloaded ${art.filename}` })
  }
  const format = prefs.export.defaultFormat
  const defaultArt = format === 'bundle' ? null : artifact(DEFAULT_FORMAT_ARTIFACT[format])
  const exportItems = [
    { id: 'css', label: 'Download CSS variables', icon: <FileCode2 />, onSelect: () => exportOne('css') },
    { id: 'json', label: 'Download tokens JSON', icon: <FileJson2 />, onSelect: () => exportOne('json') },
    { id: 'tailwind', label: 'Download Tailwind v4 theme', icon: <FileCode2 />, onSelect: () => exportOne('tailwind') },
    { id: 'markdown', label: 'Download documentation', icon: <FileText />, onSelect: () => exportOne('markdown') },
    { id: 'bundle', label: 'Download everything', icon: <Download />, onSelect: exportAll },
  ]
  // The default format from Settings leads the menu; the rest follow in their usual order
  const lead = exportItems.find((i) => i.id === format)!
  const orderedExports = [{ ...lead, label: `${defaultArt ? `Download ${defaultArt.filename}` : 'Download everything'} (default)` }, ...exportItems.filter((i) => i.id !== format).map((i, n) => ({ ...i, separatorBefore: n === 0 }))]
  const saveLabel = saveState === 'error' ? 'Not saved · Retry' : saveState === 'dirty' ? 'Unsaved changes · Save' : lastSavedAt ? `Saved ${formatRelative(lastSavedAt)}` : 'Saved locally'
  const openSystems = systems.filter((s) => !isArchived(s) || s.id === active.id)

  return (
    <header className="flex h-[68px] shrink-0 items-center gap-2 px-3 sm:gap-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        {mobile && <IconButton label="Open navigation" onClick={onOpenDrawer} size="md"><MenuIcon size={17} /></IconButton>}
        <a
          href={routeHref('home')}
          onClick={(e) => { e.preventDefault(); onNavigate('home') }}
          className="hidden shrink-0 items-center gap-2.5 rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-accent-500 sm:flex"
          aria-label="Design System Generator home"
        >
          <BrandMark size={36} className="shrink-0 drop-shadow-sm" />
          <span className="hidden text-[15px] font-semibold leading-[1.15] tracking-[-0.01em] text-ink 2xl:block">Design System<br />Generator</span>
        </a>
        <Menu
          label="Switch design system"
          width={280}
          align="start"
          items={[
            ...openSystems.map((s) => ({ id: s.id, label: s.name, icon: s.id === active.id ? <Check /> : <span className="inline-block h-4 w-4" />, onSelect: () => setActive(s.id) })),
            { id: 'all', label: 'All projects', icon: <FolderOpen />, separatorBefore: true, onSelect: () => onNavigate('home') },
            { id: 'project', label: 'Project settings', icon: <SlidersHorizontal />, onSelect: () => onNavigate('project') },
            { id: 'manage', label: 'Versions and import…', icon: <Settings />, onSelect: onOpenSystems },
          ]}
          trigger={(props) => (
            <button {...props} title="Active design system" className="flex h-9 min-w-0 max-w-[150px] items-center gap-2 rounded-full border border-line bg-surface pl-2 pr-2.5 text-[13px] font-medium text-ink shadow-xs hover:border-line-strong sm:max-w-[220px]">
              <span aria-hidden className="h-4 w-4 shrink-0 rounded-full border border-black/10" style={{ background: active.input.primaryColor }} />
              <span className="truncate">{active.name}</span>
              <ChevronDown size={14} className="shrink-0 text-ink-3" aria-hidden />
            </button>
          )}
        />
      </div>

      <div className="flex min-w-0 flex-1 justify-center">
        {!mobile && (
          <nav aria-label="Areas" className="min-w-0">
            <ul className="scrollbar-none flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-line bg-surface/90 p-1 shadow-xs backdrop-blur">
              {NAV_GROUPS.map((g) => {
                const current = g.id === area.id
                const target = areaEntry(g)
                const Icon = g.icon
                return (
                  <li key={g.id} className="shrink-0">
                    <a
                      href={routeHref(target)}
                      onClick={(e) => { e.preventDefault(); onNavigate(target) }}
                      aria-current={current ? 'true' : undefined}
                      aria-label={g.label}
                      title={g.label}
                      className={cx(
                        'flex h-9 items-center gap-2 rounded-full px-3 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-500 xl:px-4',
                        current ? 'bg-accent-100 text-accent-800' : 'text-ink-2 hover:bg-slate-100/80 hover:text-ink',
                      )}
                    >
                      <Icon size={16} strokeWidth={1.75} aria-hidden className={cx('shrink-0 xl:hidden', current ? 'text-accent-700' : 'text-ink-3')} />
                      <span className="hidden xl:inline">{g.label}</span>
                    </a>
                  </li>
                )
              })}
            </ul>
          </nav>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search projects, tokens, components and pages"
          aria-keyshortcuts={IS_MAC ? 'Meta+K' : 'Control+K'}
          className="flex h-9 items-center gap-2 rounded-full border border-line bg-surface px-2.5 text-[12.5px] text-ink-3 shadow-xs hover:border-line-strong hover:text-ink 2xl:w-[190px] 2xl:px-3"
        >
          <Search size={15} aria-hidden className="shrink-0" />
          <span className="hidden flex-1 text-left 2xl:block">Search</span>
          <kbd className="hidden rounded border border-line bg-slate-50 px-1.5 py-px font-sans text-[10.5px] font-medium text-ink-3 2xl:block">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
        <button
          type="button"
          onClick={() => saveNow()}
          aria-label={saveLabel}
          className={`hidden h-9 items-center gap-1.5 rounded-full px-2.5 text-[12px] hover:bg-slate-200/60 hover:text-ink sm:inline-flex ${saveState === 'error' ? 'text-red-700' : 'text-ink-3'}`}
          title={saveState === 'error' ? 'The last save failed. Select to try again.' : lastSavedAt ? `Last saved ${formatRelative(lastSavedAt)}` : 'Saved locally in this browser'}
        >
          {saveState === 'error' ? <CloudAlert size={15} className="text-red-600" aria-hidden /> : saveState === 'dirty' ? <CloudUpload size={15} className="text-amber-500" aria-hidden /> : saveState === 'saving' ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Cloud size={15} className="text-emerald-500" aria-hidden />}
          {/* Problems always show their words; the routine "saved" status needs room */}
          <span aria-hidden className={saveState === 'error' || saveState === 'dirty' ? 'hidden lg:inline' : 'hidden 2xl:inline'}>{saveLabel}</span>
        </button>
        <Menu
          label="Export"
          width={280}
          items={[...orderedExports, { id: 'center', label: 'Open export center', icon: <ChevronRight />, separatorBefore: true, onSelect: () => onNavigate('handoff') }]}
          trigger={(props) => (
            <Button {...props} size="md" variant="primary" icon={<Download size={14} />} iconRight={<ChevronDown size={13} className="hidden opacity-80 sm:block" />} aria-label="Export"><span className="hidden sm:inline">Export</span></Button>
          )}
        />
        <Menu
          label="Profile"
          width={220}
          items={[
            { id: 'who', label: `${profile.name} · ${profile.role}`, icon: <User />, disabled: true },
            { id: 'edit', label: 'Edit profile', icon: <User />, onSelect: onOpenProfile },
            { id: 'settings', label: 'Settings', icon: <Settings />, separatorBefore: true, onSelect: () => onNavigate('settings') },
          ]}
          trigger={(props) => (
            <button {...props} aria-label="Profile menu" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-100 text-[11.5px] font-semibold text-accent-800 ring-1 ring-accent-200 hover:bg-accent-200">
              {profile.name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || 'ME'}
            </button>
          )}
        />
      </div>
    </header>
  )
}
