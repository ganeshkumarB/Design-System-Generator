import { Archive, ArchiveRestore, Copy, Download, Ellipsis, FolderOpen, Pencil, SlidersHorizontal, Star, Trash2 } from 'lucide-react'
import type { DesignSystem } from '../../types/designSystem'
import { Badge, ColorSwatch, DsPreview, IconButton, Menu, type MenuItem } from '../../components/common'
import { SHADE_KEYS } from '../../types/designSystem'
import { categoryName, isArchived, primaryOf, projectStatus, styleName, themeSummary, tokenCount } from '../../workspace/projects'
import { cx, formatRelative } from '../../utils/format'
import { normaliseSelection } from '../../studio/catalog'

/** The components a project chose in Build Components: the count every screen uses */
const chosenCount = (ds: DesignSystem) => normaliseSelection(ds.componentSelection).length

export interface ProjectActions {
  open: (ds: DesignSystem) => void
  settings: (ds: DesignSystem) => void
  rename: (ds: DesignSystem) => void
  duplicate: (ds: DesignSystem) => void
  exportDefault: (ds: DesignSystem) => void
  favorite: (ds: DesignSystem) => void
  archive: (ds: DesignSystem) => void
  unarchive: (ds: DesignSystem) => void
  remove: (ds: DesignSystem) => void
  canArchive: (ds: DesignSystem) => boolean
}

interface ViewProps { ds: DesignSystem; active: boolean; actions: ProjectActions }

function menuItems(ds: DesignSystem, a: ProjectActions): MenuItem[] {
  const archived = isArchived(ds)
  return [
    { id: 'open', label: 'Open', icon: <FolderOpen />, onSelect: () => a.open(ds), disabled: archived },
    { id: 'settings', label: 'Project settings', icon: <SlidersHorizontal />, onSelect: () => a.settings(ds), disabled: archived },
    { id: 'rename', label: 'Rename', icon: <Pencil />, onSelect: () => a.rename(ds) },
    { id: 'duplicate', label: 'Duplicate', icon: <Copy />, onSelect: () => a.duplicate(ds) },
    { id: 'export', label: 'Export', icon: <Download />, onSelect: () => a.exportDefault(ds) },
    archived
      ? { id: 'unarchive', label: 'Restore from archive', icon: <ArchiveRestore />, separatorBefore: true, onSelect: () => a.unarchive(ds) }
      : { id: 'archive', label: a.canArchive(ds) ? 'Archive' : 'Archive (needs another open project)', icon: <Archive />, separatorBefore: true, disabled: !a.canArchive(ds), onSelect: () => a.archive(ds) },
    { id: 'delete', label: 'Delete…', icon: <Trash2 />, danger: true, onSelect: () => a.remove(ds) },
  ]
}

function FavoriteButton({ ds, actions }: { ds: DesignSystem; actions: ProjectActions }) {
  const on = !!ds.meta?.favorite
  return (
    <IconButton label={on ? `Remove ${ds.name} from favourites` : `Add ${ds.name} to favourites`} aria-pressed={on} size="sm" onClick={() => actions.favorite(ds)} disabled={isArchived(ds)}>
      <Star size={15} className={on ? 'fill-amber-400 text-amber-500' : undefined} />
    </IconButton>
  )
}

function ProjectMenu({ ds, actions }: { ds: DesignSystem; actions: ProjectActions }) {
  return (
    <Menu
      label={`Actions for ${ds.name}`}
      width={250}
      items={menuItems(ds, actions)}
      trigger={(props) => <IconButton {...props} label={`Actions for ${ds.name}`} size="sm"><Ellipsis size={16} /></IconButton>}
    />
  )
}

/** Opening is the card's main action; archived projects have to be restored first, so they open nothing */
function openLabel(ds: DesignSystem) {
  return isArchived(ds) ? `${ds.name}, archived` : `Open ${ds.name}`
}

export function ProjectCard({ ds, active, actions }: ViewProps) {
  const status = projectStatus(ds)
  const primary = ds.colors.find((c) => c.role === 'primary')
  const archived = isArchived(ds)
  return (
    <li className={cx('group relative flex flex-col overflow-hidden rounded-card border bg-surface transition-colors', active ? 'border-ink' : 'border-line hover:border-line-strong', archived && 'opacity-80')}>
      {/* Brand preview: the system's own type, button and badge on its own surface */}
      <DsPreview ds={ds} themeId={ds.activeThemeId} aria-hidden className="flex h-[84px] items-center justify-between gap-3 px-4">
        <span className="ds-h2" style={{ margin: 0, lineHeight: 1 }}>Aa</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="ds-badge ds-badge--primary">Badge</span>
          <span className="ds-btn ds-btn--primary ds-btn--sm">Button</span>
        </span>
      </DsPreview>
      {primary && (
        <div className="flex h-1.5" aria-hidden>
          {SHADE_KEYS.map((k) => <span key={k} className="flex-1" style={{ background: primary.scale[k] }} />)}
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-[14px] font-semibold leading-5 text-ink">
              <button type="button" disabled={archived} onClick={() => actions.open(ds)} aria-label={openLabel(ds)} className="rounded outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:rounded-card focus-visible:after:ring-2 focus-visible:after:ring-accent-600 disabled:cursor-default">
                {ds.name}
              </button>
            </h3>
            <p className="truncate text-[12px] text-ink-3">{categoryName(ds)}{styleName(ds) && ` · ${styleName(ds)}`}</p>
          </div>
          <div className="relative z-10 -mr-1.5 -mt-1 flex shrink-0 items-center">
            <FavoriteButton ds={ds} actions={actions} />
            <ProjectMenu ds={ds} actions={actions} />
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
          <div className="flex items-center gap-1.5"><dt className="sr-only">Primary colour</dt><dd className="flex items-center gap-1.5 font-mono text-[11.5px] text-ink-2"><ColorSwatch color={primaryOf(ds)} size={12} rounded={3} />{primaryOf(ds)}</dd></div>
          <div><dt className="sr-only">Themes</dt><dd className="truncate text-ink-2" title={themeSummary(ds)}>{themeSummary(ds)}</dd></div>
          <div><dt className="sr-only">Tokens</dt><dd className="text-ink-2"><span className="tabular font-medium text-ink">{tokenCount(ds)}</span> tokens</dd></div>
          <div><dt className="sr-only">Components</dt><dd className="text-ink-2"><span className="tabular font-medium text-ink">{chosenCount(ds)}</span> {chosenCount(ds) === 1 ? 'component' : 'components'}</dd></div>
        </dl>
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <p className="truncate text-[11.5px] text-ink-3">Modified <time dateTime={ds.updatedAt} title={new Date(ds.updatedAt).toLocaleString()}>{formatRelative(ds.updatedAt)}</time></p>
          <span className="flex shrink-0 items-center gap-1.5">
            {active && <Badge tone="accent">Active</Badge>}
            <Badge tone={status.tone}>{status.label}</Badge>
          </span>
        </div>
      </div>
    </li>
  )
}

export function ProjectTable({ projects, activeId, actions }: { projects: DesignSystem[]; activeId: string; actions: ProjectActions }) {
  return (
    <div className="scrollbar-thin overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full min-w-[820px] border-collapse text-left text-[12.5px]">
        <thead>
          <tr className="border-b border-line bg-slate-50 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">
            <th scope="col" className="px-4 py-2.5">Project</th>
            <th scope="col" className="px-3 py-2.5">Status</th>
            <th scope="col" className="px-3 py-2.5">Primary</th>
            <th scope="col" className="px-3 py-2.5 text-right">Tokens</th>
            <th scope="col" className="px-3 py-2.5 text-right">Components</th>
            <th scope="col" className="px-3 py-2.5">Themes</th>
            <th scope="col" className="px-3 py-2.5">Modified</th>
            <th scope="col" className="px-3 py-2.5"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {projects.map((ds) => {
            const status = projectStatus(ds)
            const archived = isArchived(ds)
            return (
              <tr key={ds.id} className={cx('border-b border-line last:border-0 hover:bg-slate-50/70', archived && 'text-ink-3')}>
                <th scope="row" className="max-w-[300px] px-4 py-2.5 font-normal">
                  <div className="flex items-center gap-2.5">
                    <ColorSwatch color={primaryOf(ds)} size={24} rounded={7} />
                    <div className="min-w-0">
                      <button type="button" disabled={archived} onClick={() => actions.open(ds)} aria-label={openLabel(ds)} className="block max-w-full truncate rounded text-left text-[13px] font-semibold text-ink underline-offset-2 hover:underline disabled:cursor-default disabled:no-underline">{ds.name}</button>
                      <p className="truncate text-[11.5px] text-ink-3">{categoryName(ds)}{styleName(ds) && ` · ${styleName(ds)}`}{ds.id === activeId && ' · Active'}</p>
                    </div>
                  </div>
                </th>
                <td className="px-3 py-2.5"><Badge tone={status.tone}>{status.label}</Badge></td>
                <td className="px-3 py-2.5 font-mono text-[11.5px] text-ink-2">{primaryOf(ds)}</td>
                <td className="tabular px-3 py-2.5 text-right text-ink">{tokenCount(ds)}</td>
                <td className="tabular px-3 py-2.5 text-right text-ink">{chosenCount(ds)}</td>
                <td className="max-w-[160px] truncate px-3 py-2.5 text-ink-2" title={themeSummary(ds)}>{themeSummary(ds)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-ink-2"><time dateTime={ds.updatedAt} title={new Date(ds.updatedAt).toLocaleString()}>{formatRelative(ds.updatedAt)}</time></td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center justify-end">
                    <FavoriteButton ds={ds} actions={actions} />
                    <ProjectMenu ds={ds} actions={actions} />
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
