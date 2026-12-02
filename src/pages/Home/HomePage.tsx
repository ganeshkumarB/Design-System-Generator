import { useMemo, useState } from 'react'
import { ArrowRight, FileUp, FolderOpen, ImageUp, LayoutGrid, List, MessageSquare, Plus, SearchX, SwatchBook } from 'lucide-react'
import type { PageProps } from '../../App'
import type { DesignSystem, ProjectStatus } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { useProfile } from '../../hooks/useProfile'
import { Button, Card, ConfirmDialog, Dialog, EmptyState, Field, Input, SearchInput, SegmentedControl, Select } from '../../components/common'
import { componentCatalog } from '../../engine/componentCatalog'
import { useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import { SYSTEM_TEMPLATES } from '../../templates/systemTemplates'
import { useUserTemplates } from '../../templates/userTemplates'
import { prefsStore, usePrefs, type ProjectSort } from '../../workspace/prefs'
import { useActivity } from '../../workspace/activity'
import { exportProject } from '../../workspace/exportProject'
import { STATUS_OPTIONS, filterProjects, isArchived, openedAt, sortProjects, tokenCount, type ProjectScope } from '../../workspace/projects'
import { ActivityRow } from '../Activity/activityUi'
import { ProjectCard, ProjectTable, type ProjectActions } from './ProjectViews'
import { TemplateSwatches } from '../Templates/TemplateSwatches'

const SORTS: { value: ProjectSort; label: string }[] = [
  { value: 'opened', label: 'Last opened' },
  { value: 'modified', label: 'Last modified' },
  { value: 'created', label: 'Date created' },
  { value: 'name', label: 'Name' },
]

function QuickAction({ icon, title, hint, onClick }: { icon: React.ReactNode; title: string; hint: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="group flex h-full w-full items-start gap-3 rounded-card border border-line bg-surface p-3.5 text-left transition-colors hover:border-line-strong hover:bg-slate-50">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-slate-100 text-ink-2 group-hover:bg-ink group-hover:text-white">{icon}</span>
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold leading-5 text-ink">{title}</span>
          <span className="block text-[12px] leading-[1.4] text-ink-3">{hint}</span>
        </span>
      </button>
    </li>
  )
}

function Stat({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="rounded-card border border-line bg-surface px-4 py-3">
      <dt className="text-[11.5px] font-medium text-ink-3">{label}</dt>
      <dd className="mt-0.5">
        <span className="tabular block text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink">{value.toLocaleString()}</span>
        <span className="block truncate text-[11.5px] text-ink-3">{note}</span>
      </dd>
    </div>
  )
}

export default function HomePage({ onNavigate, onGo }: PageProps) {
  const store = useDesignSystem()
  const { systems, active } = store
  const prefs = usePrefs()
  const { profile } = useProfile()
  const { toast } = useToast()
  const { components: customComponents } = useComponentLibrary()
  const userTemplates = useUserTemplates()
  const activity = useActivity()

  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<ProjectScope>('open')
  const [status, setStatus] = useState<ProjectStatus | 'any'>('any')
  const [renaming, setRenaming] = useState<DesignSystem | null>(null)
  const [draftName, setDraftName] = useState('')
  const [deleting, setDeleting] = useState<DesignSystem | null>(null)

  const builtIn = useMemo(() => componentCatalog().length, [])
  const open = useMemo(() => systems.filter((s) => !isArchived(s)), [systems])
  const archivedCount = systems.length - open.length
  const totalTokens = useMemo(() => open.reduce((n, s) => n + tokenCount(s), 0), [open])
  const visible = useMemo(() => sortProjects(filterProjects(systems, { query, scope, status }), prefs.workspace.sort), [systems, query, scope, status, prefs.workspace.sort])
  const recent = useMemo(() => [...open].filter((s) => s.meta?.lastOpenedAt).sort((a, b) => openedAt(b).localeCompare(openedAt(a))).slice(0, prefs.workspace.recentCount), [open, prefs.workspace.recentCount])
  const filtered = query.trim() !== '' || scope !== 'open' || status !== 'any'

  const actions: ProjectActions = {
    open: (ds) => { store.setActive(ds.id); onNavigate(prefs.workspace.openView) },
    settings: (ds) => { store.setActive(ds.id); onNavigate('project') },
    rename: (ds) => { setDraftName(ds.name); setRenaming(ds) },
    duplicate: (ds) => { store.duplicateSystem(ds.id); toast({ title: `Duplicated ${ds.name}`, description: 'The copy is now the active project.' }) },
    exportDefault: (ds) => { const files = exportProject(ds, prefs); toast({ title: files.length === 1 ? `Downloaded ${files[0]}` : `Exported ${files.length} files`, description: files.length > 1 ? files.join(', ') : undefined }) },
    favorite: (ds) => store.setFavorite(ds.id, !ds.meta?.favorite),
    archive: (ds) => { store.archiveSystem(ds.id); toast({ title: `Archived ${ds.name}`, description: 'Find it under Archived. Nothing was deleted.' }) },
    unarchive: (ds) => { store.unarchiveSystem(ds.id); toast({ title: `Restored ${ds.name}` }) },
    remove: (ds) => setDeleting(ds),
    canArchive: (ds) => store.canArchive(ds.id),
  }

  const commitRename = () => {
    if (!renaming) return
    const next = draftName.trim()
    if (next && next !== renaming.name) { store.renameSystem(renaming.id, next); toast({ title: `Renamed to ${next}` }) }
    setRenaming(null)
  }
  const clearFilters = () => { setQuery(''); setScope('open'); setStatus('any') }

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-[640px]">
          <h1 className="text-[26px] font-semibold leading-8 tracking-[-0.02em] text-ink">Welcome back, {profile.name.split(/\s+/)[0] || 'there'}</h1>
          <p className="mt-1.5 text-[13.5px] leading-[1.5] text-ink-2">
            {open.length} {open.length === 1 ? 'project' : 'projects'} in this browser. <span className="font-medium text-ink">{active.name}</span> is the active one.
          </p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <Button icon={<FolderOpen size={14} aria-hidden />} onClick={() => actions.open(active)}>Open {active.name.length > 22 ? 'active project' : active.name}</Button>
          <Button variant="primary" icon={<Plus size={15} aria-hidden />} onClick={() => onGo('#/generate?mode=prompt')}>New design system</Button>
        </div>
      </header>

      <section aria-labelledby="home-quick">
        <h2 id="home-quick" className="sr-only">Quick actions</h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <QuickAction icon={<Plus size={16} aria-hidden />} title="Create new" hint="Start from neutral defaults and set every value yourself" onClick={() => onGo('#/generate?mode=scratch')} />
          <QuickAction icon={<MessageSquare size={16} aria-hidden />} title="Generate from prompt" hint="Describe the product; keywords set category, style and density" onClick={() => onGo('#/generate?mode=prompt')} />
          <QuickAction icon={<FileUp size={16} aria-hidden />} title="Import existing" hint="Load a design system file exported from this app" onClick={() => onGo('#/systems?import=1')} />
          <QuickAction icon={<ImageUp size={16} aria-hidden />} title="Analyze screenshot" hint="Measure colours, type and layout from an image" onClick={() => onNavigate('analyze-image')} />
          <QuickAction icon={<SwatchBook size={16} aria-hidden />} title="Browse templates" hint={`${SYSTEM_TEMPLATES.length} configured starting points`} onClick={() => onNavigate('templates')} />
        </ul>
      </section>

      <section aria-labelledby="home-totals">
        <h2 id="home-totals" className="sr-only">Workspace totals</h2>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Projects" value={open.length} note={archivedCount ? `${archivedCount} archived` : 'None archived'} />
          <Stat label="Tokens" value={totalTokens} note={`Across ${open.length} open ${open.length === 1 ? 'project' : 'projects'}`} />
          <Stat label="Components" value={builtIn + customComponents.length} note={`${builtIn} built in, ${customComponents.length} custom`} />
          <Stat label="Templates" value={SYSTEM_TEMPLATES.length + userTemplates.length} note={userTemplates.length ? `${userTemplates.length} saved by you` : 'All built in'} />
        </dl>
      </section>

      {/* With only a few projects the full list already shows everything, so a second row of the same cards would be noise */}
      {prefs.workspace.showRecent && recent.length > 1 && open.length > prefs.workspace.recentCount && (
        <section aria-labelledby="home-recent">
          <h2 id="home-recent" className="mb-3 text-[15px] font-semibold text-ink">Recently opened</h2>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {recent.map((ds) => <ProjectCard key={ds.id} ds={ds} active={ds.id === active.id} componentCount={builtIn} actions={actions} />)}
          </ul>
        </section>
      )}

      <section aria-labelledby="home-projects">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
          <h2 id="home-projects" className="text-[15px] font-semibold text-ink">
            {scope === 'archived' ? 'Archived projects' : scope === 'favorites' ? 'Favourite projects' : 'All projects'}
            <span className="tabular ml-2 text-[12.5px] font-normal text-ink-3" aria-live="polite">{visible.length}{filtered ? ` of ${scope === 'archived' ? archivedCount : open.length}` : ''}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={query} onChange={setQuery} placeholder="Search projects" ariaLabel="Search projects" className="w-full sm:w-[220px]" />
            <SegmentedControl<ProjectScope>
              size="sm"
              ariaLabel="Show"
              value={scope}
              onChange={setScope}
              options={[{ value: 'open', label: 'All' }, { value: 'favorites', label: 'Favourites' }, { value: 'archived', label: `Archived${archivedCount ? ` (${archivedCount})` : ''}` }]}
            />
            <Select selectSize="sm" aria-label="Filter by status" value={status} disabled={scope === 'archived'} onChange={(e) => setStatus(e.target.value as ProjectStatus | 'any')} options={[{ value: 'any', label: 'Any status' }, ...STATUS_OPTIONS]} className="w-[130px]" />
            <Select selectSize="sm" aria-label="Sort projects" value={prefs.workspace.sort} onChange={(e) => prefsStore.update('workspace', { sort: e.target.value as ProjectSort })} options={SORTS.map((s) => ({ value: s.value, label: `Sort: ${s.label}` }))} className="w-[170px]" />
            <SegmentedControl<'grid' | 'list'>
              size="sm"
              ariaLabel="Project layout"
              value={prefs.workspace.view}
              onChange={(view) => prefsStore.update('workspace', { view })}
              options={[{ value: 'grid', label: <LayoutGrid size={14} aria-label="Grid" />, title: 'Grid' }, { value: 'list', label: <List size={14} aria-label="List" />, title: 'List' }]}
            />
          </div>
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon={<SearchX size={18} aria-hidden />}
            title={scope === 'archived' && !query ? 'Nothing is archived' : scope === 'favorites' && !query && status === 'any' ? 'No favourites yet' : 'No projects match'}
            description={scope === 'archived' && !query ? 'Archiving hides a project from the workspace without deleting it.' : scope === 'favorites' && !query && status === 'any' ? 'Use the star on a project to keep it at the top of every list.' : 'Try a different search or clear the filters.'}
            action={filtered ? <Button size="sm" onClick={clearFilters}>Clear filters</Button> : undefined}
          />
        ) : prefs.workspace.view === 'grid' ? (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visible.map((ds) => <ProjectCard key={ds.id} ds={ds} active={ds.id === active.id} componentCount={builtIn} actions={actions} />)}
          </ul>
        ) : (
          <ProjectTable projects={visible} activeId={active.id} componentCount={builtIn} actions={actions} />
        )}
      </section>

      <div className="grid grid-cols-12 gap-6">
        <Card
          title="Recent activity"
          description="Recorded as you work in this browser"
          actions={<Button size="xs" variant="ghost" iconRight={<ArrowRight size={13} aria-hidden />} onClick={() => onNavigate('activity')}>View all</Button>}
          className="col-span-12 lg:col-span-7"
          padded={false}
        >
          {activity.length === 0 ? (
            <p className="px-5 py-6 text-[12.5px] leading-[1.5] text-ink-3">Nothing recorded yet. Creating, editing, exporting, auditing and saving versions will appear here from now on.</p>
          ) : (
            <ul className="divide-y divide-line px-5">
              {activity.slice(0, 6).map((e) => <ActivityRow key={e.id} event={e} actions={e.href ? <Button size="xs" variant="ghost" onClick={() => onGo(e.href!)}>Open</Button> : undefined} />)}
            </ul>
          )}
        </Card>

        <Card
          title="Templates"
          description="Configured starting points with light and dark themes"
          actions={<Button size="xs" variant="ghost" iconRight={<ArrowRight size={13} aria-hidden />} onClick={() => onNavigate('templates')}>Browse all</Button>}
          className="col-span-12 lg:col-span-5"
          padded={false}
        >
          <ul className="divide-y divide-line">
            {SYSTEM_TEMPLATES.slice(0, 5).map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => onGo(`#/templates?t=${t.id}`)} className="flex w-full items-center gap-3 px-5 py-2.5 text-left hover:bg-slate-50">
                  <TemplateSwatches template={t} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">{t.name}</span>
                    <span className="block truncate text-[12px] text-ink-3">{t.bestFor.join(' · ')}</span>
                  </span>
                  <ArrowRight size={14} aria-hidden className="shrink-0 text-ink-4" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Dialog
        open={!!renaming}
        onClose={() => setRenaming(null)}
        title="Rename project"
        width="sm"
        footer={<><Button onClick={() => setRenaming(null)}>Cancel</Button><Button variant="primary" disabled={!draftName.trim()} onClick={commitRename}>Rename</Button></>}
      >
        <form onSubmit={(e) => { e.preventDefault(); commitRename() }} className="pb-2">
          <Field label="Name" htmlFor="rename-project">
            <Input id="rename-project" value={draftName} onChange={(e) => setDraftName(e.target.value)} autoFocus maxLength={80} />
          </Field>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        tone="danger"
        title={`Delete “${deleting?.name ?? ''}”?`}
        description="The project and all of its saved versions are removed from this browser. This cannot be undone. To keep it out of the way without losing it, archive it instead."
        confirmLabel="Delete project"
        onConfirm={() => { if (deleting) { store.deleteSystem(deleting.id); toast({ title: `Deleted ${deleting.name}` }) } setDeleting(null) }}
      />
    </div>
  )
}
