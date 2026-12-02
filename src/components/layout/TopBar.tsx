import { Check, ChevronDown, ChevronRight, Cloud, CloudUpload, Download, FileCode2, FileJson2, FileText, FolderOpen, Loader2, PanelLeftClose, PanelLeftOpen, Settings, User } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { navItem } from './navigation'
import { useDesignSystem } from '../../store/designSystemStore'
import { Button, IconButton, Menu } from '../common'
import { BUNDLE, artifact, slugFilename } from '../../engine/exporters'
import { downloadText } from '../../utils/download'
import { useToast } from '../../hooks/useToast'
import { useProfile } from '../../hooks/useProfile'
import { formatRelative } from '../../utils/format'

export function TopBar({ route, onNavigate, collapsed, onToggleSidebar, onOpenSystems, onOpenProfile }: {
  route: RouteId
  onNavigate: (id: RouteId) => void
  collapsed: boolean
  onToggleSidebar: () => void
  onOpenSystems: () => void
  onOpenProfile: () => void
}) {
  const { active, saveState, lastSavedAt, saveNow, systems, setActive } = useDesignSystem()
  const { toast } = useToast()
  const { profile } = useProfile()
  const item = navItem(route)

  const exportAll = () => {
    for (const e of BUNDLE) downloadText(slugFilename(active, e.filename), e.build(active), e.mime)
    toast({ title: `Exported ${BUNDLE.length} files`, description: BUNDLE.map((a) => a.filename).join(', ') })
  }

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 px-5">
      <div className="flex min-w-0 items-center gap-2">
        <IconButton label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={onToggleSidebar} size="md">
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </IconButton>
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex min-w-0 items-center gap-1 text-[13px]">
            <li className="min-w-0">
              <Menu
                label="Switch design system"
                width={280}
                align="start"
                items={[
                  ...systems.map((s) => ({ id: s.id, label: s.name, icon: s.id === active.id ? <Check /> : <span className="inline-block h-4 w-4" />, onSelect: () => setActive(s.id) })),
                  { id: 'manage', label: 'Manage systems…', icon: <FolderOpen />, separatorBefore: true, onSelect: onOpenSystems },
                ]}
                trigger={(props) => (
                  <button {...props} className="flex max-w-[260px] items-center gap-1 rounded-full border border-line bg-surface px-3 py-1.5 font-medium text-ink hover:bg-slate-50">
                    <span className="truncate">{active.name}</span>
                    <ChevronDown size={14} className="shrink-0 text-ink-3" aria-hidden />
                  </button>
                )}
              />
            </li>
            <li aria-hidden className="text-ink-4"><ChevronRight size={14} /></li>
            <li aria-current="page" className="truncate text-ink-2">{item.label}</li>
          </ol>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={saveNow}
          className="hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] text-ink-3 hover:bg-slate-200/60 hover:text-ink md:inline-flex"
          title={lastSavedAt ? `Last saved ${formatRelative(lastSavedAt)}` : 'Saved locally in this browser'}
        >
          {saveState === 'dirty' ? <CloudUpload size={14} className="text-amber-500" aria-hidden /> : saveState === 'saving' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Cloud size={14} className="text-emerald-500" aria-hidden />}
          <span>{saveState === 'dirty' ? 'Unsaved changes · Save' : 'Saved locally'}</span>
        </button>
        <Button size="sm" variant="secondary" icon={<FolderOpen size={14} />} onClick={onOpenSystems}>My Systems</Button>
        <Menu
          label="Export"
          width={260}
          items={[
            { id: 'css', label: 'Download CSS variables', icon: <FileCode2 />, onSelect: () => { downloadText(slugFilename(active, 'tokens.css'), artifact('css').build(active), 'text/css'); toast({ title: 'Downloaded tokens.css' }) } },
            { id: 'json', label: 'Download tokens JSON', icon: <FileJson2 />, onSelect: () => { downloadText(slugFilename(active, 'tokens.json'), artifact('json').build(active), 'application/json'); toast({ title: 'Downloaded tokens.json' }) } },
            { id: 'tw', label: 'Download Tailwind v4 theme', icon: <FileCode2 />, onSelect: () => { downloadText(slugFilename(active, 'tailwind.css'), artifact('tailwind').build(active), 'text/css'); toast({ title: 'Downloaded tailwind.css' }) } },
            { id: 'md', label: 'Download documentation', icon: <FileText />, onSelect: () => { downloadText(slugFilename(active, 'DESIGN-SYSTEM.md'), artifact('markdown').build(active), 'text/markdown'); toast({ title: 'Downloaded DESIGN-SYSTEM.md' }) } },
            { id: 'all', label: 'Download everything', icon: <Download />, separatorBefore: true, onSelect: exportAll },
            { id: 'center', label: 'Open export center', icon: <ChevronRight />, onSelect: () => onNavigate('css') },
          ]}
          trigger={(props) => (
            <Button {...props} size="sm" variant="primary" icon={<Download size={14} />} iconRight={<ChevronDown size={13} className="opacity-80" />}>Export</Button>
          )}
        />
        <Menu
          label="Profile"
          width={220}
          items={[
            { id: 'who', label: `${profile.name} · ${profile.role}`, icon: <User />, disabled: true },
            { id: 'edit', label: 'Edit profile', icon: <Settings />, onSelect: onOpenProfile },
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
