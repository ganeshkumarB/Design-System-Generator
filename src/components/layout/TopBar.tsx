import { Check, ChevronDown, ChevronRight, Cloud, CloudAlert, CloudUpload, Download, FileCode2, FileJson2, FileText, FolderOpen, Loader2, Menu as MenuIcon, PanelLeftClose, PanelLeftOpen, Search, Settings, SlidersHorizontal, User } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { navItem } from './navigation'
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

export function TopBar({ route, onNavigate, collapsed, mobile, onToggleSidebar, onOpenSystems, onOpenProfile, onOpenSearch }: {
  route: RouteId
  onNavigate: (id: RouteId) => void
  collapsed: boolean
  mobile: boolean
  onToggleSidebar: () => void
  onOpenSystems: () => void
  onOpenProfile: () => void
  onOpenSearch: () => void
}) {
  const prefs = usePrefs()
  const { active, saveState, lastSavedAt, saveNow, systems, setActive } = useDesignSystem()
  const { toast } = useToast()
  const { profile } = useProfile()
  const item = navItem(route)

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
  const openSystems = systems.filter((s) => !isArchived(s) || s.id === active.id)

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-2 px-3 sm:gap-4 sm:px-5">
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <IconButton label={mobile ? 'Open navigation' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={onToggleSidebar} size="md">
          {mobile ? <MenuIcon size={17} /> : collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </IconButton>
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex min-w-0 items-center gap-1 text-[13px]">
            <li className="min-w-0">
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
                  <button {...props} className="flex max-w-[150px] items-center gap-1 rounded-full border border-line bg-surface px-3 py-1.5 font-medium text-ink hover:bg-slate-50 sm:max-w-[260px]">
                    <span className="truncate">{active.name}</span>
                    <ChevronDown size={14} className="shrink-0 text-ink-3" aria-hidden />
                  </button>
                )}
              />
            </li>
            <li aria-hidden className="hidden text-ink-4 sm:block"><ChevronRight size={14} /></li>
            <li aria-current="page" className="hidden truncate text-ink-2 sm:block">{item.label}</li>
          </ol>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search projects, tokens, components and pages"
          aria-keyshortcuts={IS_MAC ? 'Meta+K' : 'Control+K'}
          className="flex h-9 items-center gap-2 rounded-full border border-line bg-surface px-2.5 text-[12.5px] text-ink-3 hover:bg-slate-50 hover:text-ink lg:w-[200px] lg:px-3"
        >
          <Search size={15} aria-hidden className="shrink-0" />
          <span className="hidden flex-1 text-left lg:block">Search</span>
          <kbd className="hidden rounded border border-line bg-slate-50 px-1.5 py-px font-sans text-[10.5px] font-medium text-ink-3 lg:block">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
        <button
          type="button"
          onClick={() => saveNow()}
          className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] hover:bg-slate-200/60 hover:text-ink xl:inline-flex ${saveState === 'error' ? 'text-red-700' : 'text-ink-3'}`}
          title={saveState === 'error' ? 'The last save failed. Select to try again.' : lastSavedAt ? `Last saved ${formatRelative(lastSavedAt)}` : 'Saved locally in this browser'}
        >
          {saveState === 'error' ? <CloudAlert size={14} className="text-red-600" aria-hidden /> : saveState === 'dirty' ? <CloudUpload size={14} className="text-amber-500" aria-hidden /> : saveState === 'saving' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Cloud size={14} className="text-emerald-500" aria-hidden />}
          <span>{saveState === 'error' ? 'Not saved · Retry' : saveState === 'dirty' ? 'Unsaved changes · Save' : 'Saved locally'}</span>
        </button>
        <Menu
          label="Export"
          width={280}
          items={[...orderedExports, { id: 'center', label: 'Open export center', icon: <ChevronRight />, separatorBefore: true, onSelect: () => onNavigate('handoff') }]}
          trigger={(props) => (
            <Button {...props} size="sm" variant="primary" icon={<Download size={14} />} iconRight={<ChevronDown size={13} className="hidden opacity-80 sm:block" />} aria-label="Export"><span className="hidden sm:inline">Export</span></Button>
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
            <button {...props} aria-label="Profile menu" className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-accent-100 text-[11px] font-semibold text-accent-800 hover:bg-accent-200">
              {profile.name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || 'ME'}
            </button>
          )}
        />
      </div>
    </header>
  )
}
