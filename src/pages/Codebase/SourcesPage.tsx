import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { FileArchive, FileJson, FolderSearch, GitBranch, ShieldCheck, Terminal, Trash2, TriangleAlert, Upload } from 'lucide-react'
import type { PageProps } from '../../App'
import { codebaseStore, useScans } from '../../codebase/store'
import type { ScanProgress, ScanResult, ScanSummary } from '../../codebase/types'
import { Badge, Button, Card, ConfirmDialog, CopyButton, EmptyState, Field, Input, PageHeader } from '../../components/common'
import { useToast } from '../../hooks/useToast'
import { cx } from '../../utils/format'
import { AGENT_COMMAND, importAgentScan, parseGithubInput, scanGithub, scanZip, type IngestHandle } from './deps'
import { SOURCE_KIND_LABEL, formatDateTime, formatDuration, plural } from './helpers'
import { CB_ROUTE } from './routes'
import { useGenerateSystem } from './useGenerateSystem'

type Method = 'zip' | 'github' | 'agent'
const PHASE_LABEL: Record<ScanProgress['phase'], string> = { reading: 'Reading files', parsing: 'Parsing source', linking: 'Linking usages between files', done: 'Saving the scan' }
const NEXT_STEP: Record<Method, string> = {
  zip: 'Check that the file is a .zip of the project source, then choose it again. For very large projects, zip only the source folder or use the local scanner.',
  github: 'Check the repository name and branch, and that the repository is public. If GitHub\'s rate limit was reached, wait and try again, or use the local scanner.',
  agent: 'Run the scanner again in the project folder and import the JSON file it writes. Files edited by hand or made by another tool are not accepted.',
}

function ErrorNote({ id, message, method }: { id?: string; message: string; method: Method }) {
  return (
    <div id={id} role="alert" className="rounded-[12px] border border-red-200 bg-red-50 px-3 py-2.5 text-[12.5px] leading-[1.5] text-red-800">
      <p className="flex items-start gap-1.5 font-semibold"><TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" /><span className="[overflow-wrap:anywhere]">{message}</span></p>
      {/* GitHub errors already say what to do next (wait, check the name, or use another method) */}
      {method !== 'github' && <p className="mt-1">{NEXT_STEP[method]}</p>}
    </div>
  )
}

function DoneNote({ result, onOpen, onGenerate, generating }: { result: ScanResult; onOpen: () => void; onGenerate: () => void; generating: boolean }) {
  return (
    <div role="status" className="rounded-[12px] border border-lime-200 bg-lime-100 px-3 py-2.5 text-[12.5px] leading-[1.5] text-lime-800">
      <p className="font-semibold">Scan complete: {plural(result.stats.components, 'component')} in {plural(result.stats.parsedFiles, 'file')}.</p>
      {result.stats.cachedFiles > 0 && <p>{plural(result.stats.cachedFiles, 'unchanged file')} reused from the previous scan.</p>}
      <span className="mt-2 flex flex-wrap gap-1.5">
        <Button size="xs" variant="primary" onClick={onOpen}>Open inventory</Button>
        <Button size="xs" loading={generating} onClick={onGenerate}>Generate system</Button>
      </span>
    </div>
  )
}

function ProgressPanel({ progress, onCancel }: { progress: ScanProgress | null; onCancel: () => void }) {
  const total = progress?.total ?? 0
  const done = Math.min(progress?.done ?? 0, total)
  const known = total > 0
  const label = progress ? PHASE_LABEL[progress.phase] : 'Starting'
  const pct = known ? Math.round((done / total) * 100) : 0
  return (
    <div className="rounded-[12px] border border-line bg-surface-2 px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <p role="status" className="text-[12.5px] font-semibold text-ink">{label}</p>
        <span className="tabular text-[12px] text-ink-2">{known ? `${done.toLocaleString()} of ${total.toLocaleString()} (${pct}%)` : 'Counting files'}</span>
      </div>
      <div
        role="progressbar"
        aria-label="Scan progress"
        aria-valuemin={0}
        aria-valuemax={known ? total : undefined}
        aria-valuenow={known ? done : undefined}
        aria-valuetext={known ? `${label}: ${done} of ${total}` : `${label}: counting files`}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div className={cx('h-full rounded-full bg-accent-600 motion-safe:transition-[width] motion-safe:duration-150', !known && 'w-1/4 motion-safe:animate-pulse')} style={known ? { width: `${pct}%` } : undefined} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="min-w-0 truncate font-mono text-[11.5px] text-ink-3" title={progress?.file}>{progress?.file ?? ' '}</p>
        <Button size="xs" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}

function MethodCard({ icon, title, summary, children }: { icon: ReactNode; title: string; summary: string; children: ReactNode }) {
  return (
    <Card className="flex min-w-0 flex-col" padded={false}>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-slate-100 text-ink-2">{icon}</span>
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold leading-5 text-ink">{title}</h2>
            <p className="mt-0.5 text-[12.5px] leading-[1.45] text-ink-2">{summary}</p>
          </div>
        </div>
        {children}
      </div>
    </Card>
  )
}

export default function SourcesPage({ onNavigate }: PageProps) {
  const { summaries, activeId, loaded } = useScans()
  const { toast } = useToast()
  const { generate, busy: generating } = useGenerateSystem(onNavigate)
  const zipInput = useRef<HTMLInputElement>(null)
  const agentInput = useRef<HTMLInputElement>(null)
  const repoId = useId()
  const repoHelpId = useId()
  const repoErrorId = useId()
  const job = useRef<{ handle: IngestHandle; cancelled: boolean } | null>(null)
  const [running, setRunning] = useState<Method | null>(null)
  const [progress, setProgress] = useState<ScanProgress | null>(null)
  const [errors, setErrors] = useState<Partial<Record<Method, string>>>({})
  const [done, setDone] = useState<{ method: Method; result: ScanResult } | null>(null)
  const [notice, setNotice] = useState<{ method: Method; text: string } | null>(null)
  const [repo, setRepo] = useState('')
  const [dragging, setDragging] = useState(false)
  const [deleting, setDeleting] = useState<ScanSummary | null>(null)

  // A scan left running when the page is closed would keep a worker busy for a result nobody sees
  useEffect(() => () => { if (job.current) { job.current.cancelled = true; job.current.handle.cancel() } }, [])

  const begin = (method: Method) => { setRunning(method); setProgress(null); setDone(null); setNotice(null); setErrors((e) => ({ ...e, [method]: undefined })) }
  const fail = (method: Method, err: unknown) => setErrors((e) => ({ ...e, [method]: err instanceof Error && err.message ? err.message : 'The scan stopped for an unknown reason.' }))

  const run = (method: 'zip' | 'github', start: () => IngestHandle) => {
    if (running) return
    begin(method)
    let entry: { handle: IngestHandle; cancelled: boolean }
    try {
      entry = { handle: start(), cancelled: false }
    } catch (err) { setRunning(null); fail(method, err); return }
    job.current = entry
    entry.handle.promise
      .then((result) => { if (entry.cancelled) return; setDone({ method, result }); toast({ title: 'Scan complete', description: `${plural(result.stats.components, 'component')} found in ${result.source.label}.` }) })
      .catch((err: unknown) => { if (!entry.cancelled) fail(method, err) })
      .finally(() => { if (job.current === entry) { job.current = null; setRunning(null); setProgress(null) } })
  }
  const cancel = () => {
    const entry = job.current
    if (!entry || !running) return
    entry.cancelled = true
    entry.handle.cancel()
    job.current = null
    setNotice({ method: running, text: 'Scan cancelled. Nothing was saved.' })
    setRunning(null)
    setProgress(null)
  }

  /** One archive, or an app with the library archives it imports, scanned as one codebase */
  const startZip = (list: FileList | null | undefined) => {
    const files = [...(list ?? [])]
    if (!files.length) return
    const bad = files.find((f) => !/\.zip$/i.test(f.name) && !/zip/i.test(f.type))
    if (bad) { setDone(null); setErrors((e) => ({ ...e, zip: `"${bad.name}" is not a ZIP archive.` })); return }
    run('zip', () => scanZip(files, setProgress))
  }
  const parsedRepo = repo.trim() ? parseGithubInput(repo.trim()) : null
  const startGithub = () => {
    const input = repo.trim()
    if (!input) { setErrors((e) => ({ ...e, github: 'Enter a repository, for example owner/repo.' })); return }
    if (!parsedRepo) { setErrors((e) => ({ ...e, github: `"${input}" is not a repository reference. Use owner/repo, owner/repo#branch or a github.com link.` })); return }
    run('github', () => scanGithub(input, setProgress))
  }
  const startAgent = (file: File | undefined) => {
    if (!file || running) return
    begin('agent')
    importAgentScan(file)
      .then((result) => { setDone({ method: 'agent', result }); toast({ title: 'Scan imported', description: `${plural(result.stats.components, 'component')} found in ${result.source.label}.` }) })
      .catch((err: unknown) => fail('agent', err))
      .finally(() => setRunning(null))
  }

  const view = (s: ScanSummary) => { codebaseStore.setActive(s.id); onNavigate(CB_ROUTE.inventory) }
  const confirmDelete = () => {
    const target = deleting
    setDeleting(null)
    if (!target) return
    codebaseStore.remove(target.id)
      .then(() => toast({ title: 'Scan deleted', description: `${target.source.label}, ${formatDateTime(target.createdAt)}` }))
      .catch((err: unknown) => toast({ title: 'The scan could not be deleted', description: err instanceof Error ? err.message : undefined, variant: 'error' }))
  }
  const openInventory = () => onNavigate(CB_ROUTE.inventory)
  const busyElsewhere = (m: Method) => running !== null && running !== m

  return (
    <>
      <PageHeader
        title="Codebase sources"
        description="Scan a product codebase by ZIP, GitHub or the local scanner."
      />

      <p className="mb-5 flex items-center gap-2 text-[12.5px] text-ink-2" title="node_modules, build output, generated files and assets are skipped.">
        <ShieldCheck size={15} aria-hidden className="shrink-0 text-ink-3" />Code is read as text, never run. Scans stay in this browser.
      </p>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MethodCard icon={<FileArchive size={16} aria-hidden />} title="Upload ZIP" summary="Read in this browser, never uploaded.">
          <input ref={zipInput} type="file" accept=".zip,application/zip,application/x-zip-compressed" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { startZip(e.target.files); e.target.value = '' }} />
          {running === 'zip' ? <ProgressPanel progress={progress} onCancel={cancel} /> : (
            <button
              type="button"
              disabled={busyElsewhere('zip')}
              onClick={() => zipInput.current?.click()}
              onDragOver={(e) => { e.preventDefault(); if (!running) setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); if (!running) startZip(e.dataTransfer.files) }}
              className={cx(
                'flex min-h-[112px] w-full flex-col items-center justify-center gap-1.5 rounded-[14px] border border-dashed px-4 py-5 text-center motion-safe:transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                dragging ? 'border-accent-500 bg-accent-50' : 'border-line-strong bg-surface-2 hover:border-accent-300 hover:bg-accent-50',
              )}
            >
              <Upload size={18} aria-hidden className="text-ink-3" />
              <span className="text-[13px] font-semibold text-ink">Choose ZIP files</span>
              <span className="text-[12px] text-ink-2">or drop them here</span>
            </button>
          )}
          {running !== 'zip' && <p className="text-[12px] text-ink-3">To include a shared library, select its ZIP together with the app's. They are scanned as one codebase; the smaller archive's files go in a folder named after it.</p>}
          {errors.zip && <ErrorNote message={errors.zip} method="zip" />}
          {notice?.method === 'zip' && <p role="status" className="text-[12.5px] text-ink-2">{notice.text}</p>}
          {done?.method === 'zip' && <DoneNote result={done.result} onOpen={openInventory} onGenerate={() => void generate(done.result)} generating={generating === done.result.id} />}
        </MethodCard>

        <MethodCard icon={<GitBranch size={16} aria-hidden />} title="GitHub repository" summary="Any public repository.">
          {running === 'github' ? <ProgressPanel progress={progress} onCancel={cancel} /> : (
            <form className="flex flex-col gap-2.5" noValidate onSubmit={(e) => { e.preventDefault(); startGithub() }}>
              <Field label="Repository" htmlFor={repoId}>
                <Input
                  id={repoId}
                  mono
                  value={repo}
                  onChange={(e) => { setRepo(e.target.value); if (errors.github) setErrors((x) => ({ ...x, github: undefined })) }}
                  placeholder="owner/repo#branch"
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="none"
                  aria-invalid={errors.github ? true : undefined}
                  aria-describedby={errors.github ? `${repoErrorId} ${repoHelpId}` : repoHelpId}
                />
              </Field>
              <p id={repoHelpId} className="text-[12px] leading-[1.5] text-ink-2">
                {parsedRepo
                  ? <>Will scan <span className="font-mono text-[11.5px] text-ink">{parsedRepo.owner}/{parsedRepo.name}</span>, {parsedRepo.ref ? <>branch <span className="font-mono text-[11.5px] text-ink">{parsedRepo.ref}</span></> : 'default branch'}.</>
                  : <>Accepts <span className="font-mono text-[11.5px]">owner/repo</span>, <span className="font-mono text-[11.5px]">owner/repo#branch</span> or a github.com link.</>}
              </p>
              <Button type="submit" variant="primary" disabled={busyElsewhere('github')} className="self-start">Scan repository</Button>
            </form>
          )}
          {errors.github && <ErrorNote id={repoErrorId} message={errors.github} method="github" />}
          {notice?.method === 'github' && <p role="status" className="text-[12.5px] text-ink-2">{notice.text}</p>}
          {done?.method === 'github' && <DoneNote result={done.result} onOpen={openInventory} onGenerate={() => void generate(done.result)} generating={generating === done.result.id} />}
        </MethodCard>

        <MethodCard icon={<Terminal size={16} aria-hidden />} title="Local scanner" summary="For private code. Runs on your machine.">
          <ol className="flex list-decimal flex-col gap-2.5 pl-4 text-[12.5px] leading-[1.5] text-ink-2 marker:font-semibold marker:text-ink">
            <li>In this app's repository run <code className="font-mono text-[11.5px] text-ink">npm run scan-agent:build</code>, then copy <code className="font-mono text-[11.5px] text-ink [overflow-wrap:anywhere]">scanner-agent/dist/dsg-scan.mjs</code> into the project folder. It needs Node.js 18 or later and nothing else.</li>
            <li>
              Run this command in the project folder:
              <span className="mt-1.5 flex items-start gap-1.5 rounded-[10px] border border-line bg-surface-2 py-1.5 pl-2.5 pr-1.5">
                <code className="min-w-0 flex-1 font-mono text-[11.5px] leading-[1.6] text-ink [overflow-wrap:anywhere]">{AGENT_COMMAND}</code>
                <CopyButton compact size="xs" value={AGENT_COMMAND} label="Copy command" />
              </span>
            </li>
            <li>
              Import the JSON file it writes:
              <input ref={agentInput} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { startAgent(e.target.files?.[0]); e.target.value = '' }} />
              <span className="mt-1.5 block">
                <Button icon={<FileJson size={14} aria-hidden />} loading={running === 'agent'} disabled={busyElsewhere('agent')} onClick={() => agentInput.current?.click()}>{running === 'agent' ? 'Importing scan' : 'Import scan file'}</Button>
              </span>
            </li>
          </ol>
          {errors.agent && <ErrorNote message={errors.agent} method="agent" />}
          {done?.method === 'agent' && <DoneNote result={done.result} onOpen={openInventory} onGenerate={() => void generate(done.result)} generating={generating === done.result.id} />}
        </MethodCard>
      </div>
      {running && running !== 'agent' && <p className="mt-2 text-[12px] text-ink-2">One scan runs at a time. The other options are available again when this scan finishes or is cancelled.</p>}

      <section aria-labelledby="cb-history" className="mt-8">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="cb-history" className="text-[15px] font-semibold text-ink">Scan history {summaries.length > 0 && <span className="tabular ml-1 text-[13px] font-normal text-ink-3">{summaries.length}</span>}</h2>
          {summaries.length > 0 && <p className="text-[12px] text-ink-2">To scan a source again, upload the archive again or enter the same repository. Unchanged files are reused.</p>}
        </div>
        {!loaded ? (
          <p role="status" className="rounded-card border border-line bg-surface px-5 py-8 text-center text-[13px] text-ink-2">Loading saved scans</p>
        ) : summaries.length === 0 ? (
          <EmptyState icon={<FolderSearch size={18} aria-hidden />} title="No scans yet" description="Your scans will show here." />
        ) : (
          <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
            <div className="scrollbar-thin overflow-x-auto" tabIndex={0} role="region" aria-labelledby="cb-history">
              <table className="w-full min-w-[860px] border-collapse text-left text-[12.5px]">
                <thead className="bg-surface-2 text-[11.5px] text-ink-2">
                  <tr>
                    <th scope="col" className="border-b border-line px-4 py-2 font-semibold">Source</th>
                    <th scope="col" className="border-b border-line px-3 py-2 font-semibold">Kind</th>
                    <th scope="col" className="border-b border-line px-3 py-2 font-semibold">Scanned</th>
                    <th scope="col" className="border-b border-line px-3 py-2 text-right font-semibold">Files</th>
                    <th scope="col" className="border-b border-line px-3 py-2 text-right font-semibold">Components</th>
                    <th scope="col" className="border-b border-line px-3 py-2 text-right font-semibold">Duration</th>
                    <th scope="col" className="border-b border-line px-3 py-2 text-right font-semibold" title="Unchanged files whose analysis was reused from the previous scan">Reused files</th>
                    <th scope="col" className="border-b border-line px-4 py-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {summaries.map((s) => {
                    const current = s.id === activeId
                    return (
                      <tr key={s.id} aria-current={current ? 'true' : undefined} className={current ? 'bg-accent-50' : undefined}>
                        <th scope="row" className="max-w-[320px] px-4 py-2 font-medium text-ink">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="[overflow-wrap:anywhere]">{s.source.label}</span>
                            {current && <Badge tone="accent">In view</Badge>}
                          </span>
                          {s.source.repo && <span className="block font-mono text-[11.5px] font-normal text-ink-3">{s.source.repo.ref}{s.source.repo.sha ? ` @ ${s.source.repo.sha.slice(0, 7)}` : ''}</span>}
                        </th>
                        <td className="px-3 py-2 text-ink-2">{SOURCE_KIND_LABEL[s.source.kind]}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-ink-2">{formatDateTime(s.createdAt)}</td>
                        <td className="tabular px-3 py-2 text-right text-ink">{s.stats.files.toLocaleString()}</td>
                        <td className="tabular px-3 py-2 text-right text-ink">{s.stats.components.toLocaleString()}</td>
                        <td className="tabular whitespace-nowrap px-3 py-2 text-right text-ink-2">{formatDuration(s.stats.durationMs)}</td>
                        <td className="tabular px-3 py-2 text-right text-ink-2">{s.stats.cachedFiles.toLocaleString()}</td>
                        <td className="px-4 py-2">
                          <span className="flex items-center justify-end gap-1.5">
                            <Button size="xs" onClick={() => view(s)} aria-label={`View ${s.source.label}, scanned ${formatDateTime(s.createdAt)}`}>View</Button>
                            <Button size="xs" loading={generating === s.id} disabled={!!generating && generating !== s.id} onClick={() => void generate(s.id)} aria-label={`Generate a design system from ${s.source.label}, scanned ${formatDateTime(s.createdAt)}`}>Generate system</Button>
                            <Button size="xs" variant="ghost" icon={<Trash2 size={12} aria-hidden />} onClick={() => setDeleting(s)} aria-label={`Delete ${s.source.label}, scanned ${formatDateTime(s.createdAt)}`}>Delete</Button>
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        tone="danger"
        title="Delete this scan?"
        description={deleting ? `${deleting.source.label}, scanned ${formatDateTime(deleting.createdAt)}, is removed from this browser. This cannot be undone. The project itself is not touched, and you can scan it again.` : ''}
        confirmLabel="Delete scan"
        onConfirm={confirmDelete}
      />
    </>
  )
}
