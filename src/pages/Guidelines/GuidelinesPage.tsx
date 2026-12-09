import { useCallback, useEffect, useMemo, useState } from 'react'
import { BookOpen, ChevronsDownUp, ChevronsUpDown, Plus, RefreshCw } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { GuidelineSection } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { effectiveGuidelines, generateGuidelines } from '../../engine/guidelines'
import { exportMarkdown, slugFilename } from '../../engine/exporters'
import { Button, CopyButton, Dialog, DownloadButton, EmptyState, Field, Input, PageHeader } from '../../components/common'
import { slugify } from '../../utils/id'
import { cx } from '../../utils/format'
import { GuidelineSectionCard } from './GuidelineSectionCard'
import { sectionArt } from './sectionArt'
import { ConfirmDialog } from '../../components/common'
import { prefersReducedMotion } from '../../utils/motion'
import { readQueryParamOnce } from '../../hooks/useQueryParam'

export default function GuidelinesPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { active, updateActive } = useDesignSystem()
  const { toast } = useToast()
  const [addOpen, setAddOpen] = useState(false)
  const [deleting, setDeleting] = useState<GuidelineSection | null>(null)
  const [current, setCurrent] = useState<string | null>(null)

  const generated = useMemo(() => generateGuidelines(active), [active])
  const sections = useMemo(() => effectiveGuidelines(active), [active])
  const generatedById = useMemo(() => new Map(generated.map((g) => [g.id, g])), [generated])
  const markdown = useMemo(() => exportMarkdown(active), [active])
  const unedited = sections.filter((g) => !g.edited && generatedById.has(g.id)).length
  const editedCount = sections.filter((g) => g.edited).length

  const jump = useCallback((id: string) => {
    const el = document.getElementById(`guideline-${id}`)
    el?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    el?.querySelector<HTMLElement>('h2, input')?.focus?.({ preventScroll: true })
    setCurrent(id)
  }, [])

  // Each section leads with a picture of its tokens; the written guidance opens on request
  const arts = useMemo(() => new Map(sections.map((g) => [g.id, sectionArt(g, active, jump)])), [sections, active, jump])
  const openable = sections.filter((g) => { const a = arts.get(g.id); return a && !a.complete }).map((g) => g.id)
  const [linked] = useState(() => readQueryParamOnce('s'))
  const [open, setOpen] = useState<Set<string>>(() => new Set(linked ? [linked] : []))
  const allOpen = openable.length > 0 && openable.every((id) => open.has(id))
  const toggle = (id: string) => setOpen((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const toggleAll = () => setOpen(allOpen ? new Set() : new Set(openable))

  // Track the section in view so the table of contents reflects scroll position
  useEffect(() => {
    const nodes = sections.map((g) => document.getElementById(`guideline-${g.id}`)).filter((n): n is HTMLElement => !!n)
    if (!nodes.length || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (visible) setCurrent(visible.target.id.replace('guideline-', ''))
    }, { rootMargin: '-10% 0px -70% 0px', threshold: 0 })
    nodes.forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [sections])

  const regenerate = () => {
    updateActive((ds) => {
      const fresh = generateGuidelines(ds)
      const next = ds.guidelines.map((g) => (g.edited ? g : (fresh.find((f) => f.id === g.id) ?? g)))
      // Sections the generator now produces but the system lacks are appended
      for (const f of fresh) if (!next.some((g) => g.id === f.id)) next.push(f)
      return { ...ds, guidelines: next }
    })
    toast({ title: `Regenerated ${unedited} section${unedited === 1 ? '' : 's'}`, description: editedCount ? `${editedCount} edited section${editedCount === 1 ? '' : 's'} kept as written.` : undefined })
  }

  const patchSection = (id: string, patch: Partial<GuidelineSection>) =>
    updateActive((ds) => {
      const exists = ds.guidelines.some((g) => g.id === id)
      const base = exists ? ds.guidelines : [...ds.guidelines, ...generateGuidelines(ds).filter((g) => g.id === id)]
      return { ...ds, guidelines: base.map((g) => (g.id === id ? { ...g, ...patch } : g)) }
    })

  const resetSection = (id: string) => {
    updateActive((ds) => {
      const fresh = generateGuidelines(ds).find((f) => f.id === id)
      if (!fresh) return ds
      return { ...ds, guidelines: ds.guidelines.map((g) => (g.id === id ? { ...fresh } : g)) }
    })
    toast({ title: 'Section reset to generated text' })
  }

  const addSection = (title: string) => {
    const base = slugify(title)
    let id = base
    let n = 2
    while (active.guidelines.some((g) => g.id === id) || generatedById.has(id)) id = `${base}-${n++}`
    updateActive((ds) => ({ ...ds, guidelines: [...ds.guidelines, { id, title, content: '', edited: true }] }))
    setAddOpen(false)
    toast({ title: `Added "${title}"`, description: 'Open Edit to write its content.' })
    window.setTimeout(() => jump(id), 50)
  }

  const deleteSection = () => {
    if (!deleting) return
    updateActive((ds) => ({ ...ds, guidelines: ds.guidelines.filter((g) => g.id !== deleting.id) }))
    toast({ title: `Deleted "${deleting.title}"` })
    setDeleting(null)
  }

  // Search links to one section with ?s=<id>, read once above, in state, so the effect's development double-run still sees it
  useEffect(() => {
    if (!linked) return
    const t = window.setTimeout(() => {
      const el = document.getElementById(`guideline-${linked}`)
      el?.scrollIntoView({ block: 'start' })
      el?.querySelector<HTMLElement>('h2, input')?.focus?.({ preventScroll: true })
      if (el) setCurrent(linked)
    }, 60)
    return () => window.clearTimeout(t)
  }, [linked])

  return (
    <>
      <PageHeader
        title="Docs"
        description="Guidelines for using the system, drawn from its tokens."
        actions={
          <>
            <CopyButton value={markdown} label="Copy" />
            <DownloadButton filename={slugFilename(active, 'DESIGN-SYSTEM.md')} content={markdown} mime="text/markdown" label="Download Markdown" />
          </>
        }
      />

      <div className="grid grid-cols-12 gap-6">
        <nav aria-label="Sections" className="col-span-12 lg:col-span-3">
          <div className="flex flex-col gap-1 lg:sticky lg:top-0">
            <p className="mb-1 px-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">Contents</p>
            <ol className="flex flex-col gap-0.5">
              {sections.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    onClick={() => jump(g.id)}
                    aria-current={current === g.id ? 'true' : undefined}
                    className={cx(
                      'flex w-full items-center justify-between gap-2 rounded-full px-3 py-1.5 text-left text-[13px] transition-colors',
                      current === g.id ? 'bg-ink font-medium text-on-ink' : 'text-ink-2 hover:bg-slate-200/60 hover:text-ink',
                    )}
                  >
                    <span className="truncate">{g.title}</span>
                    {g.edited && <span className={cx('shrink-0 rounded-full px-1.5 text-[10.5px] font-medium', current === g.id ? 'bg-on-ink/15 text-on-ink' : 'bg-accent-100 text-accent-700')}>edited</span>}
                  </button>
                </li>
              ))}
            </ol>
            <div className="mt-2 flex flex-col items-start border-t border-line pt-2">
              {openable.length > 0 && (
                <Button size="sm" variant="ghost" icon={allOpen ? <ChevronsDownUp size={14} aria-hidden /> : <ChevronsUpDown size={14} aria-hidden />} onClick={toggleAll}>
                  {allOpen ? 'Hide all guidance' : 'Show all guidance'}
                </Button>
              )}
              <Button size="sm" variant="ghost" icon={<Plus size={14} aria-hidden />} onClick={() => setAddOpen(true)}>Add section</Button>
              {unedited > 0 && (
                <Button size="sm" variant="ghost" icon={<RefreshCw size={14} aria-hidden />} onClick={regenerate} title="Store the current generated text for every section you haven't edited">Sync unedited</Button>
              )}
            </div>
            <p className="mt-2 px-2 text-[12px] text-ink-3">{sections.length} sections · {editedCount} edited</p>
          </div>
        </nav>

        <div className="col-span-12 flex flex-col gap-4 lg:col-span-9">
          {sections.length === 0 ? (
            <EmptyState
              icon={<BookOpen size={18} />}
              title="No guideline sections"
              description="Regenerate to rebuild the standard sections from the current tokens, or add your own."
              action={<div className="flex gap-2"><Button variant="primary" icon={<RefreshCw size={14} />} onClick={regenerate}>Regenerate</Button><Button onClick={() => setAddOpen(true)}>Add section</Button></div>}
            />
          ) : (
            sections.map((g) => (
              <GuidelineSectionCard
                key={g.id}
                section={g}
                generatedContent={generatedById.get(g.id)?.content}
                isCustom={!generatedById.has(g.id)}
                onSave={({ title, content }) => { patchSection(g.id, { title, content, edited: true }); toast({ title: 'Section saved' }) }}
                onReset={() => resetSection(g.id)}
                onDelete={() => setDeleting(g)}
                art={arts.get(g.id)}
                open={open.has(g.id)}
                onToggle={() => toggle(g.id)}
              />
            ))
          )}
        </div>
      </div>

      <AddSectionDialog open={addOpen} onClose={() => setAddOpen(false)} existing={active.guidelines} onAdd={addSection} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        tone="danger"
        title={`Delete "${deleting?.title ?? ''}"?`}
        description="The section and its content are removed from the guidelines and from the exported documentation. This cannot be undone."
        confirmLabel="Delete section"
        onConfirm={deleteSection}
      />
    </>
  )
}

function AddSectionDialog({ open, onClose, existing, onAdd }: { open: boolean; onClose: () => void; existing: GuidelineSection[]; onAdd: (title: string) => void }) {
  const [title, setTitle] = useState('')
  const [touched, setTouched] = useState(false)
  useEffect(() => { if (open) { setTitle(''); setTouched(false) } }, [open])
  const trimmed = title.trim()
  const duplicate = existing.some((g) => g.title.toLowerCase() === trimmed.toLowerCase())
  const error = touched && !trimmed ? 'Give the section a title.' : duplicate ? 'A section with this title already exists.' : undefined
  const valid = trimmed.length > 0 && !duplicate
  const submit = () => { setTouched(true); if (valid) onAdd(trimmed) }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="sm"
      title="Add section"
      description="Custom sections are yours: regenerating never touches them."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} disabled={touched && !valid}>Add section</Button></>}
    >
      <form className="py-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <Field label="Title" htmlFor="add-section-title" error={error}>
          <Input id="add-section-title" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => setTouched(true)} placeholder="Motion" autoFocus aria-invalid={error ? true : undefined} />
        </Field>
      </form>
    </Dialog>
  )
}
