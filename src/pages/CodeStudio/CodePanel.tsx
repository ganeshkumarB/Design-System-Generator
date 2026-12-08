import { useMemo, useState } from 'react'
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import { Badge, Button, CodeBlock, Tabs } from '../../components/common'
import { Markdown } from '../../utils/markdown'
import { cx } from '../../utils/format'
import { diffLines } from '../../codestudio/diff'
import type { SnapshotChange } from '../../codestudio/store'
import { CHECK_LABEL, type CheckId, type StudioFile, type StudioIssue } from '../../codestudio/types'

export type CodeTab = 'code' | 'docs' | 'checks' | 'changes'

const LANG: Record<StudioFile['language'], string> = { tsx: 'tsx', jsx: 'tsx', ts: 'ts', js: 'js', css: 'css', html: 'html', markdown: 'markdown', json: 'json' }
const CHECKS: CheckId[] = ['syntax', 'imports', 'tokens', 'dependencies', 'unsupported', 'accessibility']
const CHECK_HELP: Record<CheckId, string> = {
  syntax: 'Every source parses (TypeScript, JavaScript, CSS, JSON, HTML tags balanced).',
  imports: 'Relative imports resolve to files in the export.',
  tokens: 'Every var(--…) without a fallback is defined by the exported tokens.',
  dependencies: 'Every package a file imports is declared.',
  unsupported: 'The chosen output can express this component faithfully.',
  accessibility: 'Labels, focus and disabled states from the definition; motion only under prefers-reduced-motion.',
}

const SEVERITY_ICON = { error: <CircleAlert size={14} className="mt-0.5 shrink-0 text-red-600" aria-label="Error" />, warning: <TriangleAlert size={14} className="mt-0.5 shrink-0 text-amber-600" aria-label="Warning" />, info: <Info size={14} className="mt-0.5 shrink-0 text-ink-3" aria-label="Note" /> }

export interface Unsupported {
  reasons: string[]
  /** A setting that does give faithful output, when there is one */
  fallback?: { label: string; onClick: () => void }
}

export function CodePanel({ files, issues, docs, docsPreview, changes, tab, onTab, root, unsupported }: {
  files: StudioFile[]
  issues: StudioIssue[]
  docs: string
  docsPreview: React.ReactNode
  /** null when nothing has been exported with these settings yet */
  changes: SnapshotChange[] | null
  tab: CodeTab
  onTab: (t: CodeTab) => void
  /** Folder prefix to hide in file names */
  root: string
  /** Set when these settings cannot reproduce the component faithfully */
  unsupported: Unsupported | null
}) {
  const shortPath = (p: string) => (p.startsWith(`${root}/`) ? p.slice(root.length + 1) : p)
  const viewable = files.filter((f) => f.role !== 'definition')
  const [chosen, setChosen] = useState<string>('')
  const file = viewable.find((f) => f.path === chosen) ?? viewable.find((f) => f.role === 'source') ?? viewable[0]
  const errors = issues.filter((i) => i.severity === 'error').length
  const warnings = issues.filter((i) => i.severity === 'warning').length
  const changed = changes?.filter((c) => c.status !== 'same') ?? []
  const [diffFile, setDiffFile] = useState('')
  const current = changed.find((c) => c.path === diffFile) ?? changed[0]

  return (
    <section aria-label="Generated code" className="flex h-full min-h-0 flex-col rounded-card border border-line bg-surface">
      <div className="px-3 pt-1">
        <Tabs ariaLabel="Output" value={tab} onChange={onTab} items={[
          { id: 'code', label: 'Code', count: viewable.length },
          { id: 'docs', label: 'Docs' },
          { id: 'checks', label: 'Checks', count: errors + warnings },
          { id: 'changes', label: 'Changes', ...(changes ? { count: changed.length } : {}) },
        ]} />
      </div>
      {unsupported && (
        <div role="note" className="mx-3 mt-2 flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
          <TriangleAlert size={15} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium">This output would not match the component, so don't ship it.</p>
            <p className="mt-0.5 break-words text-amber-800">{unsupported.reasons[0]}{unsupported.reasons.length > 1 ? ` (and ${unsupported.reasons.length - 1} more in Checks)` : ''}</p>
          </div>
          {unsupported.fallback && <Button size="sm" variant="secondary" className="shrink-0" onClick={unsupported.fallback.onClick}>{unsupported.fallback.label}</Button>}
        </div>
      )}
      <div role="tabpanel" aria-label={tab} className="scrollbar-thin min-h-0 flex-1 overflow-auto p-3">
        {tab === 'code' && (
          <>
            <div className="mb-2 flex flex-wrap gap-1" role="group" aria-label="Files">
              {viewable.map((f) => (
                <button key={f.path} type="button" aria-pressed={f === file} onClick={() => setChosen(f.path)} className={cx('rounded-full border px-2.5 py-0.5 font-mono text-[11.5px]', f === file ? 'border-accent-300 bg-accent-50 text-accent-800' : 'border-line text-ink-2 hover:bg-slate-50')}>{shortPath(f.path)}</button>
              ))}
            </div>
            {file && <CodeBlock code={file.content} language={LANG[file.language]} filename={shortPath(file.path).split('/').pop()} maxHeight={2000} />}
          </>
        )}
        {tab === 'docs' && (
          <div className="space-y-4">
            {docsPreview}
            <div className="rounded-control border border-line px-4 py-3"><Markdown source={docs} /></div>
          </div>
        )}
        {tab === 'checks' && (
          <div className="space-y-3">
            <p className="text-[12.5px] text-ink-2">{errors ? `${errors} error${errors === 1 ? '' : 's'}` : 'No errors'}{warnings ? `, ${warnings} warning${warnings === 1 ? '' : 's'}` : ''}. The files are parsed, never run.</p>
            <ul className="divide-y divide-line rounded-control border border-line">
              {CHECKS.map((c) => {
                const list = issues.filter((i) => i.check === c)
                const bad = list.some((i) => i.severity === 'error')
                return (
                  <li key={c} className="px-3 py-2">
                    <div className="flex items-start gap-2">
                      {bad ? <CircleAlert size={15} className="mt-0.5 shrink-0 text-red-600" aria-hidden /> : list.length ? <TriangleAlert size={15} className="mt-0.5 shrink-0 text-amber-600" aria-hidden /> : <CircleCheck size={15} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />}
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium text-ink">{CHECK_LABEL[c]} <span className="font-normal text-ink-3">· {list.length ? `${list.length} finding${list.length === 1 ? '' : 's'}` : 'passed'}</span></p>
                        <p className="text-[12px] text-ink-3">{CHECK_HELP[c]}</p>
                        {list.length > 0 && (
                          <ul className="mt-1.5 space-y-1">
                            {list.slice(0, 40).map((i) => <li key={i.id} className="flex items-start gap-1.5 text-[12.5px] text-ink-2">{SEVERITY_ICON[i.severity]}<span className="min-w-0 break-words">{i.message}{i.file && <span className="ml-1 font-mono text-[11px] text-ink-4">{shortPath(i.file)}</span>}</span></li>)}
                            {list.length > 40 && <li className="text-[12px] text-ink-4">and {list.length - 40} more</li>}
                          </ul>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
        {tab === 'changes' && (
          !changes ? <p className="text-[12.5px] text-ink-3">Nothing has been exported with these settings yet. After the first download, this tab shows what a new export would change, file by file.</p>
            : !changed.length ? <p className="flex items-center gap-1.5 text-[12.5px] text-ink-2"><CircleCheck size={14} className="text-emerald-600" aria-hidden />Identical to your last export with these settings.</p>
              : (
                <div className="space-y-2">
                  <p className="text-[12.5px] text-ink-2">Compared with your last export with these settings. Exports only download; nothing is written to a connected repository.</p>
                  <div className="flex flex-wrap gap-1" role="group" aria-label="Changed files">
                    {changed.map((c) => <button key={c.path} type="button" aria-pressed={c === current} onClick={() => setDiffFile(c.path)} className={cx('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11.5px]', c === current ? 'border-accent-300 bg-accent-50 text-accent-800' : 'border-line text-ink-2 hover:bg-slate-50')}>{shortPath(c.path)}<Badge tone={c.status === 'added' ? 'success' : c.status === 'removed' ? 'danger' : 'warning'}>{c.status}</Badge></button>)}
                  </div>
                  {current && <DiffView before={current.before ?? ''} after={current.after ?? ''} label={shortPath(current.path)} />}
                </div>
              )
        )}
      </div>
    </section>
  )
}

function DiffView({ before, after, label }: { before: string; after: string; label: string }) {
  const diff = useMemo(() => diffLines(before, after), [before, after])
  return (
    <div className="overflow-hidden rounded-control border border-line">
      <p className="border-b border-line bg-slate-50 px-3 py-1.5 text-[12px] text-ink-3"><span className="text-emerald-700">+{diff.added}</span> <span className="text-red-700">−{diff.removed}</span> lines</p>
      <pre className="scrollbar-thin max-h-[60vh] overflow-auto bg-navy-950 py-2 font-mono text-[11.5px] leading-[1.55]" tabIndex={0} aria-label={`Diff of ${label}`}>
        {diff.hunks.map((h, n) => (
          <div key={n}>
            <div className="px-3 text-slate-500">@@ −{h.oldStart} +{h.newStart} @@</div>
            {h.lines.map((l, k) => <div key={k} className={cx('whitespace-pre px-3', l.kind === 'add' ? 'bg-[oklch(37.8%_0.077_168.94/0.4)] text-[oklch(90.5%_0.093_164.15)]' : l.kind === 'del' ? 'bg-[oklch(41%_0.159_10.272/0.4)] text-[oklch(89.2%_0.058_10.001)]' : 'text-slate-300')}><span aria-hidden className="mr-2 select-none text-slate-500">{l.kind === 'add' ? '+' : l.kind === 'del' ? '−' : ' '}</span>{l.text || ' '}<span className="sr-only">{l.kind === 'add' ? ' (added)' : l.kind === 'del' ? ' (removed)' : ''}</span></div>)}
          </div>
        ))}
      </pre>
    </div>
  )
}
