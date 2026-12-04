import { useEffect, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Download, FileCode2, FileJson2, FileText, FolderOpen, Loader2, Menu as MenuIcon, Search, Settings, SlidersHorizontal, User } from 'lucide-react'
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
  const toReview = (active.components ?? []).filter((c) => c.status === 'review').length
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
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 sm:gap-2.5 sm:px-5">
      <div className="flex min-w-0 items-center gap-1.5">
        {mobile && <IconButton label="Open navigation" onClick={onOpenDrawer} size="md"><MenuIcon size={17} /></IconButton>}
        <a
          href={routeHref('home')}
          onClick={(e) => { e.preventDefault(); onNavigate('home') }}
          className="hidden shrink-0 items-center rounded-control outline-none focus-visible:ring-2 focus-visible:ring-accent-500 sm:flex"
          aria-label="Design System Generator home"
          title="Home"
        >
          <BrandMark size={28} className="shrink-0" />
        </a>
        <svg aria-hidden viewBox="0 0 12 24" className="hidden h-6 w-3 shrink-0 text-line-strong sm:block"><path d="M9 3 3 21" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" fill="none" /></svg>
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
            <button {...props} title="Active design system" className="-ml-1 flex h-8 min-w-0 max-w-[150px] items-center gap-2 rounded-control pl-1.5 pr-2 text-[13.5px] font-semibold text-ink outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-accent-500 sm:max-w-[220px]">
              <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-[4px] ring-1 ring-inset ring-black/10" style={{ background: active.input.primaryColor }} />
              <span className="truncate">{active.name}</span>
              <ChevronDown size={14} className="shrink-0 text-ink-3" aria-hidden />
            </button>
          )}
        />
      </div>

      <div className="flex min-w-0 flex-1 self-stretch pl-2 lg:pl-4">
        {!mobile && (
          <nav aria-label="Areas" className="flex min-w-0">
            <ul className="scrollbar-none flex max-w-full items-stretch gap-1 overflow-x-auto">
              {NAV_GROUPS.map((g) => {
                const current = g.id === area.id
                const target = areaEntry(g)
                const Icon = g.icon
                const badge = g.id === 'components' ? toReview : 0
                return (
                  <li key={g.id} className="flex shrink-0">
                    <a
                      href={routeHref(target)}
                      onClick={(e) => { e.preventDefault(); onNavigate(target) }}
                      aria-current={current ? 'true' : undefined}
                      aria-label={badge ? `${g.label}, ${badge} to review` : g.label}
                      title={badge ? `${g.label} · ${badge} to review` : g.label}
                      className={cx(
                        'group/tab relative flex items-center px-1 text-[13px] font-medium outline-none transition-colors',
                        current ? 'text-ink shadow-[inset_0_-2px_0_var(--color-ink)]' : 'text-ink-3 hover:text-ink',
                      )}
                    >
                      <span className="flex h-8 items-center gap-2 rounded-control px-2 group-hover/tab:bg-slate-100 group-focus-visible/tab:ring-2 group-focus-visible/tab:ring-accent-500">
                        <Icon size={16} strokeWidth={1.75} aria-hidden className={cx('shrink-0 xl:hidden', current ? 'text-ink' : 'text-ink-3')} />
                        <span className="hidden xl:inline">{g.label}</span>
                        {badge > 0 && <span aria-hidden className="hidden h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-100 px-1.5 text-[10.5px] font-semibold text-amber-900 tabular xl:inline-flex">{badge > 999 ? '999+' : badge}</span>}
                        {badge > 0 && <span aria-hidden className="-ml-1.5 h-1.5 w-1.5 self-start mt-2 rounded-full bg-amber-500 xl:hidden" />}
                      </span>
                    </a>
                  </li>
                )
              })}
            </ul>
          </nav>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search projects, tokens, components and pages"
          aria-keyshortcuts={IS_MAC ? 'Meta+K' : 'Control+K'}
          className="flex h-8 items-center gap-2 rounded-control border border-line bg-surface-2 px-2 text-[12.5px] text-ink-3 outline-none hover:border-line-strong hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500 2xl:w-[200px] 2xl:px-2.5"
        >
          <Search size={15} aria-hidden className="shrink-0" />
          <span className="hidden flex-1 text-left 2xl:block">Search</span>
          <kbd className="hidden rounded-[5px] border border-line bg-surface px-1.5 py-px font-sans text-[10.5px] font-medium text-ink-3 2xl:block">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
        <button
          type="button"
          onClick={() => saveNow()}
          aria-label={saveLabel}
          className={`hidden h-8 items-center gap-2 rounded-control px-2 text-[12px] outline-none hover:bg-slate-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500 sm:inline-flex ${saveState === 'error' ? 'text-red-700' : 'text-ink-3'}`}
          title={saveState === 'error' ? 'The last save failed. Select to try again.' : lastSavedAt ? `Last saved ${formatRelative(lastSavedAt)}` : 'Saved locally in this browser'}
        >
          {saveState === 'saving'
            ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />
            : <span aria-hidden className={cx('h-2 w-2 rounded-full', saveState === 'error' ? 'bg-red-600' : saveState === 'dirty' ? 'bg-amber-500' : 'bg-emerald-500')} />}
          {/* Problems always show their words; the routine "saved" status needs room */}
          <span aria-hidden className={saveState === 'error' || saveState === 'dirty' ? 'hidden lg:inline' : 'hidden xl:inline'}>{saveState === 'error' || saveState === 'dirty' ? saveLabel : 'Saved'}</span>
        </button>
        <Menu
          label="Export"
          width={280}
          items={[...orderedExports, { id: 'center', label: 'Open export center', icon: <ChevronRight />, separatorBefore: true, onSelect: () => onNavigate('handoff') }]}
          trigger={(props) => (
            <Button {...props} size="sm" variant="secondary" icon={<Download size={14} />} iconRight={<ChevronDown size={13} className="hidden opacity-80 sm:block" />} aria-label="Export"><span className="hidden sm:inline">Export</span></Button>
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
            <button {...props} aria-label="Profile menu" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-ink-2 outline-none ring-1 ring-line-strong hover:bg-slate-200/70 focus-visible:ring-2 focus-visible:ring-accent-500">
              {profile.name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || 'ME'}
            </button>
          )}
        />
      </div>
    </header>
  )
}
