import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, Download, GitCompareArrows, ListChecks, Pencil, Wand2, X } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { CATEGORIES, DENSITIES, STYLES } from '../../engine/generator'
import { Button, IconButton, PageHeader, Textarea } from '../../components/common'
import { formatRelative } from '../../utils/format'
import { reviewQueue } from '../../codebase/importSystem'
import { importedHref } from '../Components/imported/importedUi'

export function OverviewHeader({ onNavigate, onReimport }: { onNavigate: (id: RouteId) => void; onReimport?: () => void }) {
  const { active, renameSystem, updateActive } = useDesignSystem()
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(active.name)
  const [editingDesc, setEditingDesc] = useState(false)
  const [descDraft, setDescDraft] = useState(active.description)
  const titleInput = useRef<HTMLInputElement>(null)
  const titleButton = useRef<HTMLButtonElement>(null)

  useEffect(() => { if (editingTitle) { titleInput.current?.focus(); titleInput.current?.select() } }, [editingTitle])

  const startTitle = () => { setTitleDraft(active.name); setEditingTitle(true) }
  const saveTitle = () => {
    const name = titleDraft.trim()
    if (name && name !== active.name) renameSystem(active.id, name)
    setEditingTitle(false)
    requestAnimationFrame(() => titleButton.current?.focus())
  }
  const cancelTitle = () => { setEditingTitle(false); requestAnimationFrame(() => titleButton.current?.focus()) }
  const onTitleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); saveTitle() }
    if (e.key === 'Escape') { e.preventDefault(); cancelTitle() }
  }

  const startDesc = () => { setDescDraft(active.description); setEditingDesc(true) }
  const saveDesc = () => {
    const description = descDraft.trim()
    if (description !== active.description) updateActive((ds) => ({ ...ds, description }))
    setEditingDesc(false)
  }

  const category = CATEGORIES.find((c) => c.id === active.input.category)?.name ?? active.input.category
  const style = STYLES.find((s) => s.id === active.input.style)?.name ?? active.input.style
  const density = DENSITIES.find((d) => d.id === active.input.density)?.name ?? active.input.density
  const created = new Date(active.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  const origin = active.origin?.kind === 'codebase' ? active.origin : null
  const queue = origin ? reviewQueue(active) : []

  return (
    <div className="mb-6">
      <PageHeader
        className="mb-2"
        eyebrow={origin ? 'Generated from codebase' : 'Active system'}
        title={
          editingTitle ? (
            <span className="flex items-center gap-2">
              <input
                ref={titleInput}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={onTitleKey}
                onBlur={saveTitle}
                aria-label="System name"
                maxLength={80}
                className="h-9 min-w-[240px] rounded-control border border-accent-500 bg-surface px-2.5 text-[18px] font-semibold tracking-[-0.01em] text-ink ring-2 ring-accent-200 focus:outline-none"
              />
              <IconButton label="Save name" onMouseDown={(e) => e.preventDefault()} onClick={saveTitle}><Check size={15} /></IconButton>
              <IconButton label="Cancel renaming" onMouseDown={(e) => e.preventDefault()} onClick={cancelTitle}><X size={15} /></IconButton>
            </span>
          ) : (
            <span className="group flex items-center gap-1.5">
              <button
                ref={titleButton}
                type="button"
                onClick={startTitle}
                title="Rename system"
                className="-mx-1.5 rounded-[6px] px-1.5 text-left hover:bg-slate-100"
              >
                {active.name}
              </button>
              <IconButton label="Rename system" onClick={startTitle} className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100"><Pencil size={14} /></IconButton>
            </span>
          )
        }
        actions={
          origin ? (
            <>
              {onReimport && <Button icon={<GitCompareArrows size={14} aria-hidden />} onClick={onReimport}>Re-import &amp; compare</Button>}
              <Button variant="primary" icon={<ListChecks size={14} aria-hidden />} disabled={!queue.length} onClick={() => { if (queue[0]) window.location.hash = importedHref(queue[0].id).slice(1) }}>
                {queue.length ? `Review ${queue.length} ${queue.length === 1 ? 'component' : 'components'}` : 'Nothing to review'}
              </Button>
            </>
          ) : (
            <>
              <Button icon={<Wand2 size={14} aria-hidden />} onClick={() => onNavigate('generate')}>Open generator</Button>
              <Button variant="primary" icon={<Download size={14} aria-hidden />} onClick={() => onNavigate('css')}>Export</Button>
            </>
          )
        }
      />

      <div className="max-w-[720px]">
        {editingDesc ? (
          <div className="flex flex-col gap-2">
            <Textarea
              value={descDraft}
              onChange={(e) => setDescDraft(e.target.value)}
              aria-label="System description"
              rows={3}
              autoFocus
              onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setEditingDesc(false) } }}
            />
            <div className="flex items-center gap-2">
              <Button size="sm" variant="primary" onClick={saveDesc}>Save description</Button>
              <Button size="sm" variant="ghost" onClick={() => setEditingDesc(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <p className="text-[13.5px] leading-[1.5] text-ink-2">
            {active.description || <span className="text-ink-4">No description yet.</span>}{' '}
            <button type="button" onClick={startDesc} className="inline text-[12.5px] font-medium text-accent-700 underline-offset-2 hover:underline">Edit</button>
          </p>
        )}
        <p className="mt-2 text-[12px] text-ink-3">
          {origin
            ? <>{origin.files.length.toLocaleString()} files from <span className="font-medium text-ink-2">{origin.source}</span> · Imported {formatRelative(origin.importedAt)} · Updated {formatRelative(active.updatedAt)} · v{active.version}</>
            : <>Created {created} · Updated {formatRelative(active.updatedAt)} · v{active.version} · {category} · {style} · {density}</>}
        </p>
      </div>
    </div>
  )
}
