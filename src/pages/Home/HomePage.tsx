import { useMemo, useState } from 'react'
import { ArrowRight, LayoutGrid, List, SearchX } from 'lucide-react'
import type { PageProps } from '../../App'
import type { DesignSystem, ProjectStatus } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { useProfile } from '../../hooks/useProfile'
import { Button, Card, ConfirmDialog, Dialog, EmptyState, Field, Input, SearchInput, SegmentedControl, Select } from '../../components/common'
import { normaliseSelection } from '../../studio/catalog'
import { useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import { prefsStore, usePrefs, type ProjectSort } from '../../workspace/prefs'
import { useActivity } from '../../workspace/activity'
import { exportProject } from '../../workspace/exportProject'
import { STATUS_OPTIONS, filterProjects, isArchived, openedAt, primaryOf, sortProjects, tokenCount, type ProjectScope } from '../../workspace/projects'
import { ActivityRow } from '../Activity/activityUi'
import { ProjectCard, ProjectTable, type ProjectActions } from './ProjectViews'
import { HomeHero, HomeStartTiles } from './HomeHero'

const SORTS: { value: ProjectSort; label: string }[] = [
  { value: 'opened', label: 'Last opened' },
  { value: 'modified', label: 'Last modified' },
  { value: 'created', label: 'Date created' },
  { value: 'name', label: 'Name' },
]

/** Search and the status filter only earn their space once the list is long enough to need them */
const FILTER_AT = 7

export default function HomePage({ onNavigate, onGo }: PageProps) {
  const store = useDesignSystem()
  const { systems, active } = store
  const prefs = usePrefs()
  const { profile } = useProfile()
  const { toast } = useToast()
  const { components: customComponents } = useComponentLibrary()
  const activity = useActivity()

  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<ProjectScope>('open')
  const [status, setStatus] = useState<ProjectStatus | 'any'>('any')
  const [renaming, setRenaming] = useState<DesignSystem | null>(null)
  const [draftName, setDraftName] = useState('')
  const [deleting, setDeleting] = useState<DesignSystem | null>(null)

  const open = useMemo(() => systems.filter((s) => !isArchived(s)), [systems])
  const chosen = useMemo(() => open.reduce((n, s) => n + normaliseSelection(s.componentSelection).length, 0), [open])
  const archivedCount = systems.length - open.length
  const totalTokens = useMemo(() => open.reduce((n, s) => n + tokenCount(s), 0), [open])
  const visible = useMemo(() => sortProjects(filterProjects(systems, { query, scope, status }), prefs.workspace.sort), [systems, query, scope, status, prefs.workspace.sort])
  const recent = useMemo(() => [...open].filter((s) => s.meta?.lastOpenedAt).sort((a, b) => openedAt(b).localeCompare(openedAt(a))).slice(0, prefs.workspace.recentCount), [open, prefs.workspace.recentCount])
  const filtered = query.trim() !== '' || scope !== 'open' || status !== 'any'
  const showFilters = open.length >= FILTER_AT || query.trim() !== '' || status !== 'any'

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
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-6">
        <HomeHero
          name={profile.name.split(/\s+/)[0] || 'there'}
          summary={`${open.length} ${open.length === 1 ? 'project' : 'projects'} · ${totalTokens.toLocaleString()} tokens · ${(chosen + customComponents.length).toLocaleString()} ${chosen + customComponents.length === 1 ? 'component' : 'components'}`}
          onPrompt={(text) => onGo(`#/generate?start=prompt${text ? `&prompt=${encodeURIComponent(text)}` : ''}`)}
        />
        <HomeStartTiles
          project={active.name}
          primary={primaryOf(active)}
          scale={active.colors.find((c) => c.role === 'primary')?.scale}
          tokens={tokenCount(active)}
          onContinue={() => actions.open(active)}
          onTemplates={() => onNavigate('templates')}
          onImport={() => onGo('#/systems?import=1')}
          onScreenshot={() => onNavigate('analyze-image')}
          onBlank={() => onGo('#/generate?mode=scratch')}
        />
      </div>


      <div>
      <div className="flex min-w-0 flex-col gap-10">
      {/* With only a few projects the full list already shows everything, so a second row of the same cards would be noise */}
      {prefs.workspace.showRecent && recent.length > 1 && open.length > prefs.workspace.recentCount && (
        <section aria-labelledby="home-recent">
          <h2 id="home-recent" className="mb-3 text-[15px] font-semibold text-ink">Recently opened</h2>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(250px,1fr))]">
            {recent.map((ds) => <ProjectCard key={ds.id} ds={ds} active={ds.id === active.id} actions={actions} />)}
          </ul>
        </section>
      )}

      <section aria-labelledby="home-projects">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
          <h2 id="home-projects" className="text-[15px] font-semibold text-ink">
            {scope === 'archived' ? 'Archived' : scope === 'favorites' ? 'Favourites' : 'Projects'}
            <span className="tabular ml-2 text-[12.5px] font-normal text-ink-3" aria-live="polite">{visible.length}{filtered ? ` of ${scope === 'archived' ? archivedCount : open.length}` : ''}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {showFilters && <SearchInput value={query} onChange={setQuery} placeholder="Search projects" ariaLabel="Search projects" className="w-full sm:w-[200px]" />}
            <SegmentedControl<ProjectScope>
              size="sm"
              ariaLabel="Show"
              value={scope}
              onChange={setScope}
              options={[{ value: 'open', label: 'All' }, { value: 'favorites', label: 'Favourites' }, { value: 'archived', label: `Archived${archivedCount ? ` (${archivedCount})` : ''}` }]}
            />
            {showFilters && <Select selectSize="sm" aria-label="Filter by status" value={status} disabled={scope === 'archived'} onChange={(e) => setStatus(e.target.value as ProjectStatus | 'any')} options={[{ value: 'any', label: 'Any status' }, ...STATUS_OPTIONS]} className="w-[130px]" />}
            <Select selectSize="sm" aria-label="Sort projects" value={prefs.workspace.sort} onChange={(e) => prefsStore.update('workspace', { sort: e.target.value as ProjectSort })} options={SORTS.map((s) => ({ value: s.value, label: s.label }))} className="w-[140px]" />
            <div className="hidden sm:block">
            <SegmentedControl<'grid' | 'list'>
              size="sm"
              ariaLabel="Project layout"
              value={prefs.workspace.view}
              onChange={(view) => prefsStore.update('workspace', { view })}
              options={[{ value: 'grid', label: <LayoutGrid size={14} aria-label="Grid" />, title: 'Grid' }, { value: 'list', label: <List size={14} aria-label="List" />, title: 'List' }]}
            />
            </div>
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
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(250px,1fr))]">
            {visible.map((ds) => <ProjectCard key={ds.id} ds={ds} active={ds.id === active.id} actions={actions} />)}
          </ul>
        ) : (
          <ProjectTable projects={visible} activeId={active.id} actions={actions} />
        )}
      </section>

        <Card
          title="Recent activity"
          actions={<Button size="xs" variant="ghost" iconRight={<ArrowRight size={13} aria-hidden />} onClick={() => onNavigate('activity')}>View all</Button>}
          padded={false}
        >
          {activity.length === 0 ? (
            <p className="px-5 py-4 text-[12.5px] leading-[1.5] text-ink-3">Nothing yet. Your changes and exports will show here.</p>
          ) : (
            <ul className="divide-y divide-line px-5">
              {activity.slice(0, 5).map((e) => <ActivityRow key={e.id} event={e} actions={e.href ? <Button size="xs" variant="ghost" onClick={() => onGo(e.href!)}>Open</Button> : undefined} />)}
            </ul>
          )}
        </Card>
      </div>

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
