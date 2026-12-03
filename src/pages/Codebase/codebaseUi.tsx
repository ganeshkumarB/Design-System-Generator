import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, ExternalLink, FolderSearch, Info, Loader2, TriangleAlert } from 'lucide-react'
import type { PageProps } from '../../App'
import { codebaseStore } from '../../codebase/store'
import type { AnalysisStatus, ScanResult, ScanSource, ScanSummary, ScannedComponent } from '../../codebase/types'
import { Badge, Button, CopyButton, EmptyState, PageHeader, Select } from '../../components/common'
import { cx } from '../../utils/format'
import { SOURCE_KIND_LABEL, STATUS_HELP, STATUS_LABEL, cbHref, formatDateTime, middleTruncate, plural, scanNotes, scanOptionLabel, sourceLink, type ScanNote } from './helpers'
import { CB_ROUTE } from './routes'
import { useCodebase, type CodebaseContext } from './useCodebase'

/* ───────────── Page gate: loading, empty and error states ───────────── */

export interface HeaderText { title: string; description: string }

/** Renders the page body only when a scan is loaded; otherwise the header with the state that applies */
export function ScanGate({ header, onNavigate, children }: { header: HeaderText; onNavigate: PageProps['onNavigate']; children: (ctx: CodebaseContext) => ReactNode }) {
  const { scan, index, summaries, state, activeId } = useCodebase()
  if (state === 'ready' && scan && index) return <>{children({ scan, index, summaries })}</>
  return (
    <>
      <PageHeader title={header.title} description={header.description} />
      {state === 'loading' && (
        <div role="status" className="flex items-center justify-center gap-2.5 rounded-card border border-line bg-surface px-6 py-14 text-[13px] text-ink-2">
          <Loader2 size={16} aria-hidden className="motion-safe:animate-spin" />
          Loading the scan from this browser
        </div>
      )}
      {state === 'empty' && (
        <EmptyState
          icon={<FolderSearch size={18} aria-hidden />}
          title="No codebase scanned yet"
          description="Connect a project to see which components it has, where each is used, and which are duplicated or unused. Source code is read as text and never run."
          action={<Button variant="primary" onClick={() => onNavigate(CB_ROUTE.sources)}>Connect a codebase</Button>}
        />
      )}
      {state === 'error' && (
        <div role="alert" className="rounded-card border border-red-200 bg-red-50 px-5 py-4">
          <p className="flex items-center gap-2 text-[13.5px] font-semibold text-red-800"><TriangleAlert size={15} aria-hidden /> This scan could not be loaded</p>
          <p className="mt-1 max-w-[640px] text-[12.5px] leading-[1.5] text-red-800">The saved scan is missing or could not be read from this browser's storage. Choose another scan, or scan the project again.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {summaries.length > 1 && <ScanSwitcher summaries={summaries} activeId={activeId ?? ''} />}
            <Button size="sm" onClick={() => void codebaseStore.refresh()}>Try again</Button>
            <Button size="sm" variant="primary" onClick={() => onNavigate(CB_ROUTE.sources)}>Open sources</Button>
          </div>
        </div>
      )}
    </>
  )
}

/* ───────────── Scan identity ───────────── */

export function ScanSwitcher({ summaries, activeId, className }: { summaries: ScanSummary[]; activeId: string; className?: string }) {
  const id = useId()
  return (
    <div className={cx('flex min-w-0 items-center gap-2', className)}>
      <label htmlFor={id} className="shrink-0 text-[12px] font-medium text-ink-2">Scan</label>
      <Select
        id={id}
        selectSize="sm"
        className="w-[260px] max-w-full min-w-0"
        value={activeId}
        onChange={(e) => codebaseStore.setActive(e.target.value)}
        options={summaries.map((s) => ({ value: s.id, label: scanOptionLabel(s) }))}
      />
    </div>
  )
}

/** One line that says which scan every number on the page comes from, with what the engine could not analyse */
export function ScanBar({ scan, summaries, className }: { scan: ScanResult; summaries: ScanSummary[]; className?: string }) {
  const { gaps, notes } = useMemo(() => scanNotes(scan), [scan])
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const total = gaps.length + notes.length
  return (
    <section aria-label="Scan in view" className={cx('mb-4 rounded-card border border-line bg-surface px-4 py-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="min-w-0 text-[12.5px] leading-5 text-ink-2">
          <span className="font-semibold text-ink [overflow-wrap:anywhere]">{scan.source.label}</span>
          <span className="mx-1.5 text-ink-3" aria-hidden>·</span>{SOURCE_KIND_LABEL[scan.source.kind]}
          <span className="mx-1.5 text-ink-3" aria-hidden>·</span>Scanned {formatDateTime(scan.createdAt)}
          <span className="mx-1.5 text-ink-3" aria-hidden>·</span><span className="tabular">{plural(scan.stats.components, 'component')}</span>
          <span className="mx-1.5 text-ink-3" aria-hidden>·</span><span className="tabular">{plural(scan.stats.usages, 'usage')}</span>
          <span className="mx-1.5 text-ink-3" aria-hidden>·</span><span className="tabular">{plural(scan.stats.parsedFiles, 'file')} analysed of {scan.stats.files.toLocaleString()}</span>
        </p>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {total > 0 && (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen(!open)}
              className={cx('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500',
                gaps.length ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100' : 'border-line text-ink-2 hover:bg-slate-50')}
            >
              {gaps.length ? <TriangleAlert size={12} aria-hidden /> : <Info size={12} aria-hidden />}
              {gaps.length ? `Counts may be low · ${plural(total, 'scan note')}` : plural(total, 'scan note')}
              <ChevronDown size={12} aria-hidden className={cx('motion-safe:transition-transform', open && 'rotate-180')} />
            </button>
          )}
          {summaries.length > 1 && <ScanSwitcher summaries={summaries} activeId={scan.id} />}
        </div>
      </div>
      {open && (
        <div id={panelId} className="scrollbar-thin mt-2 max-h-[320px] space-y-3 overflow-y-auto border-t border-line pt-2 text-[12px] text-ink-2">
          {gaps.length > 0 && <NoteGroup title="May lower the counts" items={gaps} tone="gap" />}
          {notes.length > 0 && <NoteGroup title={gaps.length ? 'Notes' : 'Notes · the counts are complete'} items={notes} tone="note" />}
        </div>
      )}
    </section>
  )
}

function NoteGroup({ title, items, tone }: { title: string; items: ScanNote[]; tone: 'gap' | 'note' }) {
  return (
    <div>
      <h3 className={cx('text-[11px] font-medium uppercase tracking-wide', tone === 'gap' ? 'text-amber-800' : 'text-ink-3')}>{title}</h3>
      <ul className="mt-1 space-y-1.5">
        {items.map((n) => (
          <li key={n.id} className="flex items-start gap-1.5">
            {tone === 'gap' ? <TriangleAlert size={12} aria-hidden className="mt-0.5 shrink-0 text-amber-600" /> : <Info size={12} aria-hidden className="mt-0.5 shrink-0 text-ink-4" />}
            <div className="min-w-0 flex-1">
              <p className="[overflow-wrap:anywhere]">{n.text}</p>
              {n.fix && <p className="mt-0.5 text-ink-3">{n.fix}</p>}
              {n.files && n.files.length > 0 && (
                <details className="mt-0.5">
                  <summary className="cursor-pointer text-ink-3 hover:text-ink-2">Show {plural(n.files.length, 'file')}</summary>
                  <ul className="mt-1 space-y-0.5 pl-1">
                    {n.files.slice(0, 200).map((f) => <li key={f.path}><span className="font-mono text-[11.5px] [overflow-wrap:anywhere]">{f.path}</span>{tone === 'gap' || new Set(n.files!.map((x) => x.reason)).size > 1 ? <span className="text-ink-3">: {f.reason}</span> : null}</li>)}
                    {n.files.length > 200 && <li className="text-ink-3">and {(n.files.length - 200).toLocaleString()} more</li>}
                  </ul>
                </details>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ───────────── Small pieces ───────────── */

const STATUS_TONE: Record<AnalysisStatus, 'success' | 'warning' | 'danger'> = { analyzed: 'success', partial: 'warning', unresolved: 'danger' }
export function StatusBadge({ status, notes }: { status: AnalysisStatus; notes?: string[] }) {
  const title = notes?.length ? notes.join(' ') : STATUS_HELP[status]
  return <span title={title}><Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge></span>
}

/** In-app link: a real anchor (copyable, opens in a new tab) that follows through the router so the target page reads its parameters */
export function GoLink({ href, onGo, className, children, title, ariaLabel, plain }: { href: string; onGo: PageProps['onGo']; className?: string; children: ReactNode; title?: string; ariaLabel?: string; plain?: boolean }) {
  return (
    <a
      href={href}
      title={title}
      aria-label={ariaLabel}
      onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; e.preventDefault(); onGo(href) }}
      className={cx('rounded-[4px]', !plain && 'text-accent-700 underline decoration-accent-300 underline-offset-2 hover:text-accent-800 hover:decoration-accent-600', className)}
    >
      {children}
    </a>
  )
}

/** Monospace path, shortened in the middle; the full path stays in `title` and for screen readers */
export function FilePath({ path, line, max = 44, className }: { path: string; line?: number; max?: number; className?: string }) {
  const full = line ? `${path}:${line}` : path
  const shown = line ? `${middleTruncate(path, max)}:${line}` : middleTruncate(path, max)
  return (
    <span title={full} className={cx('font-mono text-[11.5px] text-ink-2', className)}>
      {shown === full ? full : <><span aria-hidden>{shown}</span><span className="sr-only">{full}</span></>}
    </span>
  )
}

/** `file:line` with copy, and a link to the line on GitHub when the scan came from a repository */
export function SourceRef({ source, file, line, max }: { source: ScanSource; file: string; line?: number; max?: number }) {
  const url = sourceLink(source, file, line)
  const full = line ? `${file}:${line}` : file
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1">
      <FilePath path={file} line={line} max={max} className="min-w-0 [overflow-wrap:anywhere]" />
      <CopyButton compact size="xs" value={full} label={`Copy path ${full}`} />
      {url && (
        <a href={url} target="_blank" rel="noreferrer" title={`Open ${full} on GitHub (new tab)`} aria-label={`Open ${full} on GitHub (opens in a new tab)`} className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-slate-100 hover:text-ink">
          <ExternalLink size={13} aria-hidden />
        </a>
      )}
    </span>
  )
}

export function Pager({ page, pages, from, to, total, noun, onPage }: { page: number; pages: number; from: number; to: number; total: number; noun: string; onPage: (p: number) => void }) {
  if (total === 0) return null
  return (
    <nav aria-label={`${noun} pages`} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[12.5px] text-ink-2">
      <p className="tabular">Showing {from.toLocaleString()} to {to.toLocaleString()} of {total.toLocaleString()}</p>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <Button size="xs" icon={<ChevronLeft size={13} aria-hidden />} disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
          <span className="tabular" aria-current="page">Page {page} of {pages}</span>
          <Button size="xs" iconRight={<ChevronRight size={13} aria-hidden />} disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
        </div>
      )}
    </nav>
  )
}

export function CheckFilter({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={cx('inline-flex h-8 cursor-pointer select-none items-center gap-2 rounded-full border px-3 text-[12.5px] font-medium', checked ? 'border-accent-300 bg-accent-50 text-accent-800' : 'border-line bg-surface text-ink-2 hover:border-line-strong')}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--color-accent-600)]" />
      {label}
    </label>
  )
}

export function Fact({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="rounded-card border border-line bg-surface px-4 py-3">
      <dt className="text-[11.5px] font-medium text-ink-3">{label}</dt>
      <dd className="mt-0.5">
        <span className="tabular block text-[20px] font-semibold leading-7 tracking-[-0.01em] text-ink">{value}</span>
        {note && <span className="block text-[11.5px] leading-[1.4] text-ink-3">{note}</span>}
      </dd>
    </div>
  )
}

export function Chip({ children, mono, title }: { children: ReactNode; mono?: boolean; title?: string }) {
  return <span title={title} className={cx('inline-flex min-h-[20px] max-w-full items-center rounded-[6px] border border-line bg-surface-2 px-1.5 text-[11.5px] leading-[18px] text-ink-2 [overflow-wrap:anywhere]', mono && 'font-mono text-[11px]')}>{children}</span>
}

/** Link to a component's detail in the inventory */
export function ComponentLink({ component, onGo, onSelect, className }: { component: ScannedComponent; onGo: PageProps['onGo']; onSelect?: (id: string) => void; className?: string }) {
  if (onSelect) {
    return <button type="button" onClick={() => onSelect(component.id)} title={component.file} className={cx('rounded-[4px] text-left font-medium text-accent-700 underline decoration-accent-300 underline-offset-2 hover:text-accent-800 hover:decoration-accent-600', className)}>{component.name}</button>
  }
  return <GoLink href={cbHref.inventory({ c: component.id })} onGo={onGo} title={component.file} className={cx('font-medium', className)}>{component.name}</GoLink>
}

/* ───────────── Component picker (searchable select) ───────────── */

const PICKER_LIMIT = 30

export function ComponentPicker({ components, value, onChange, label, className }: { components: ScannedComponent[]; value: string | null; onChange: (id: string) => void; label: string; className?: string }) {
  const id = useId()
  const listId = `${id}-list`
  const inputRef = useRef<HTMLInputElement>(null)
  const selected = useMemo(() => components.find((c) => c.id === value) ?? null, [components, value])
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const deferred = useDeferredValue(query)
  const sorted = useMemo(() => [...components].sort((a, b) => b.usageCount - a.usageCount || a.name.localeCompare(b.name) || a.file.localeCompare(b.file)), [components])
  const { matches, total } = useMemo(() => {
    const terms = deferred.toLowerCase().split(/\s+/).filter(Boolean)
    const all = terms.length ? sorted.filter((c) => { const hay = `${c.name} ${c.file}`.toLowerCase(); return terms.every((t) => hay.includes(t)) }) : sorted
    return { matches: all.slice(0, PICKER_LIMIT), total: all.length }
  }, [sorted, deferred])
  const activeIndex = Math.min(active, Math.max(0, matches.length - 1))

  useEffect(() => {
    if (!open) return
    document.getElementById(`${id}-opt-${activeIndex}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex, id])

  const close = () => { setOpen(false); setQuery(''); setActive(0) }
  const pick = (c: ScannedComponent) => { onChange(c.id); close() }
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) setOpen(true); else setActive(Math.min(activeIndex + 1, matches.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (open) setActive(Math.max(activeIndex - 1, 0)) }
    else if (e.key === 'Enter') { if (open && matches[activeIndex]) { e.preventDefault(); pick(matches[activeIndex]) } }
    else if (e.key === 'Escape') { if (open) { e.preventDefault(); e.stopPropagation(); close() } }
    else if (e.key === 'Home' && open) { e.preventDefault(); setActive(0) }
    else if (e.key === 'End' && open) { e.preventDefault(); setActive(matches.length - 1) }
  }

  return (
    <div className={cx('relative min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 block text-[12.5px] font-medium text-ink-2">{label}</label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && matches[activeIndex] ? `${id}-opt-${activeIndex}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={selected ? undefined : 'Search by name or file path'}
          value={open ? query : selected ? selected.name : ''}
          onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true) }}
          onFocus={(e) => e.currentTarget.select()}
          onClick={() => setOpen(true)}
          onBlur={close}
          onKeyDown={onKeyDown}
          className="h-9 w-full min-w-0 rounded-control border border-line bg-surface pl-3 pr-8 text-[13px] text-ink placeholder:text-ink-3 hover:border-line-strong focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-200"
        />
        <ChevronsUpDown size={14} aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
        {open && (
          <div className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-[14px] border border-line bg-surface p-1.5 shadow-pop">
            <ul id={listId} role="listbox" aria-label={label} className="scrollbar-thin max-h-[300px] overflow-y-auto">
              {matches.map((c, i) => (
                <li
                  key={c.id}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={c.id === value}
                  // Keep focus in the input so blur does not close the list before the click lands
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(c)}
                  onMouseEnter={() => setActive(i)}
                  className={cx('flex cursor-pointer items-center justify-between gap-3 rounded-[8px] px-2.5 py-1.5', i === activeIndex ? 'bg-accent-50' : '', c.id === value && 'font-semibold')}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] text-ink">{c.name}</span>
                    <span className="block truncate font-mono text-[11px] text-ink-3">{c.file}</span>
                  </span>
                  <span className="tabular shrink-0 text-[11.5px] text-ink-3">{plural(c.usageCount, 'usage')}</span>
                </li>
              ))}
              {matches.length === 0 && <li role="presentation" className="px-2.5 py-2 text-[12.5px] text-ink-2">No component matches "{query}".</li>}
            </ul>
            {total > matches.length && <p className="border-t border-line px-2.5 pt-1.5 text-[11.5px] text-ink-3">Showing the {PICKER_LIMIT} most used of {total.toLocaleString()} matches. Type to narrow the list.</p>}
          </div>
        )}
      </div>
      {selected && !open && <p className="mt-1 truncate font-mono text-[11.5px] text-ink-3" title={selected.file}>{selected.file}</p>}
    </div>
  )
}
