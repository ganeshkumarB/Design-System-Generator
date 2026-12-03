import { useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, Download, FolderSearch, Loader2, TriangleAlert } from 'lucide-react'
import type { PageProps } from '../../App'
import { codebaseStore, useScans } from '../../codebase/store'
import type { ScanDiff, ScanResult, ScanSummary } from '../../codebase/types'
import { Button, EmptyState, PageHeader, Select, Tabs } from '../../components/common'
import { downloadText } from '../../utils/download'
import { useToast } from '../../hooks/useToast'
import { cx } from '../../utils/format'
import { Fact, FilePath, GoLink, Pager } from './codebaseUi'
import { diffScans } from './deps'
import { cbHref, defaultComparePair, scanOptionLabel, diffMarkdown, fileStem, formatDateTime, pageSlice, plural, signed } from './helpers'
import { CB_ROUTE } from './routes'

const HEADER = {
  title: 'Compare scans',
  description: 'What changed between two scans: components added, removed or changed, and where usage counts moved.',
}
type Tab = 'added' | 'removed' | 'changed' | 'usage'
const PER_PAGE = 100
type Loaded = { key: string; before: ScanResult; after: ScanResult; diff: ScanDiff } | { key: string; error: string }

function DiffView({ diff, before, after, onGo }: { diff: ScanDiff; before: ScanResult; after: ScanResult; onGo: PageProps['onGo'] }) {
  const { toast } = useToast()
  const [tab, setTab] = useState<Tab>(() => (diff.added.length ? 'added' : diff.removed.length ? 'removed' : diff.changed.length ? 'changed' : 'usage'))
  const [page, setPage] = useState(1)
  const usage = useMemo(() => [...diff.usageChanges].sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || a.name.localeCompare(b.name)), [diff])
  const afterActive = useScans().activeId === after.id
  const nothing = diff.added.length + diff.removed.length + diff.changed.length + diff.usageChanges.length + diff.filesAdded + diff.filesRemoved + diff.filesChanged === 0
  const exportMd = () => {
    const filename = `${fileStem(after.source.label)}-scan-comparison.md`
    downloadText(filename, diffMarkdown(diff, before, after), 'text/markdown')
    toast({ title: `Downloaded ${filename}` })
  }
  const lists = { added: diff.added, removed: diff.removed, changed: diff.changed, usage }
  const slice = pageSlice<unknown>(lists[tab], page, PER_PAGE)
  // Added and changed components exist in the newer scan, so they can only be opened when that scan is the one in view
  const link = (id: string, name: string) => (afterActive ? <GoLink href={cbHref.inventory({ c: id })} onGo={onGo} className="font-medium">{name}</GoLink> : <span className="font-medium text-ink">{name}</span>)
  const cell = 'border-b border-line px-3 py-1.5 align-top'
  const head = 'sticky top-0 z-10 border-b border-line bg-surface-2 px-3 py-2 text-[11.5px] font-semibold text-ink-2'

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink">Changes from before to after</h2>
        <Button icon={<Download size={14} aria-hidden />} onClick={exportMd}>Export as Markdown</Button>
      </div>
      <dl className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Fact label="Components added" value={diff.added.length.toLocaleString()} />
        <Fact label="Components removed" value={diff.removed.length.toLocaleString()} />
        <Fact label="Components changed" value={diff.changed.length.toLocaleString()} />
        <Fact label="Files" value={(diff.filesAdded + diff.filesRemoved + diff.filesChanged).toLocaleString()} note={`${diff.filesAdded.toLocaleString()} added, ${diff.filesRemoved.toLocaleString()} removed, ${diff.filesChanged.toLocaleString()} changed`} />
      </dl>

      {nothing ? <EmptyState title="No differences" description="The two scans list the same components, usages and files." /> : (
        <>
          <Tabs<Tab>
            ariaLabel="Kinds of change"
            value={tab}
            onChange={(t) => { setTab(t); setPage(1) }}
            className="mb-3"
            items={[{ id: 'added', label: 'Added', count: diff.added.length }, { id: 'removed', label: 'Removed', count: diff.removed.length }, { id: 'changed', label: 'Changed', count: diff.changed.length }, { id: 'usage', label: 'Usage counts', count: diff.usageChanges.length }]}
          />
          {!afterActive && tab !== 'removed' && <p className="mb-3 text-[12.5px] text-ink-2">Component names become links when the "after" scan is the scan in view. <button type="button" onClick={() => codebaseStore.setActive(after.id)} className="rounded-[4px] font-medium text-accent-700 underline decoration-accent-300 underline-offset-2">Put the "after" scan in view</button></p>}
          {slice.items.length === 0 ? <p className="rounded-card border border-line bg-surface px-5 py-8 text-center text-[13px] text-ink-2">{{ added: 'No components were added.', removed: 'No components were removed.', changed: 'No components changed.', usage: 'No usage count changed.' }[tab]}</p> : (
            <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
              <div className="scrollbar-thin max-h-[calc(100vh-220px)] min-h-[160px] overflow-auto" tabIndex={0} role="region" aria-label="Changes table">
                <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-[12.5px]">
                  {(tab === 'added' || tab === 'removed') && (
                    <>
                      <caption className="sr-only">{tab === 'added' ? 'Components in the after scan that are not in the before scan' : 'Components in the before scan that are not in the after scan'}</caption>
                      <thead><tr><th scope="col" className={head}>Component</th><th scope="col" className={head}>Source file</th><th scope="col" className={cx(head, 'text-right')}>{tab === 'added' ? 'Usages after' : 'Usages before'}</th></tr></thead>
                      <tbody>
                        {(slice.items as ScanDiff['added']).map((c) => (
                          <tr key={c.id} className="hover:bg-surface-2">
                            <th scope="row" className={cell}>{tab === 'added' ? link(c.id, c.name) : <span className="font-medium text-ink">{c.name}</span>}</th>
                            <td className={cell}><FilePath path={c.file} line={c.line} max={56} /></td>
                            <td className={cx(cell, 'tabular text-right text-ink')}>{c.usageCount.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  )}
                  {tab === 'changed' && (
                    <>
                      <caption className="sr-only">Components in both scans whose definition changed, with what changed</caption>
                      <thead><tr><th scope="col" className={head}>Component</th><th scope="col" className={head}>Source file</th><th scope="col" className={head}>What changed</th></tr></thead>
                      <tbody>
                        {(slice.items as ScanDiff['changed']).map((c) => (
                          <tr key={c.id} className="hover:bg-surface-2">
                            <th scope="row" className={cell}>{link(c.id, c.name)}</th>
                            <td className={cell}><FilePath path={c.file} max={44} /></td>
                            <td className={cx(cell, 'text-ink-2')}>{c.changes.length ? <ul className="list-disc space-y-0.5 pl-4">{c.changes.map((x, i) => <li key={i}>{x}</li>)}</ul> : 'The scan did not record what changed.'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  )}
                  {tab === 'usage' && (
                    <>
                      <caption className="sr-only">Components whose usage count differs between the scans, largest change first</caption>
                      <thead><tr><th scope="col" className={head}>Component</th><th scope="col" className={cx(head, 'text-right')}>Before</th><th scope="col" className={cx(head, 'text-right')}>After</th><th scope="col" className={cx(head, 'text-right')}>Change</th></tr></thead>
                      <tbody>
                        {(slice.items as ScanDiff['usageChanges']).map((u) => {
                          const delta = u.after - u.before
                          return (
                            <tr key={u.id} className="hover:bg-surface-2">
                              <th scope="row" className={cell}>{link(u.id, u.name)}</th>
                              <td className={cx(cell, 'tabular text-right text-ink-2')}>{u.before.toLocaleString()}</td>
                              <td className={cx(cell, 'tabular text-right text-ink')}>{u.after.toLocaleString()}</td>
                              <td className={cx(cell, 'tabular text-right font-semibold text-ink')}>{signed(delta)}<span className="sr-only">{delta > 0 ? ' more' : delta < 0 ? ' fewer' : ''}</span></td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </>
                  )}
                </table>
              </div>
              <Pager {...slice} total={lists[tab].length} noun="Changes" onPage={setPage} />
            </div>
          )}
        </>
      )}
    </>
  )
}

export default function ComparePage({ onNavigate, onGo }: PageProps) {
  const { summaries, activeId, loaded } = useScans()
  const [choice, setChoice] = useState<{ before: string; after: string } | null>(null)
  const fallback = useMemo(() => defaultComparePair(summaries, activeId), [summaries, activeId])
  // A scan deleted elsewhere drops out of the choice instead of leaving a dead id selected
  const valid = choice && summaries.some((s) => s.id === choice.before) && summaries.some((s) => s.id === choice.after) ? choice : null
  const pair = valid ?? fallback
  const key = pair ? `${pair.before}>${pair.after}` : ''
  const [result, setResult] = useState<Loaded | null>(null)

  useEffect(() => {
    if (!pair || pair.before === pair.after) return
    let cancelled = false
    Promise.all([codebaseStore.get(pair.before), codebaseStore.get(pair.after)])
      .then(([before, after]) => {
        if (cancelled) return
        if (!before || !after) { setResult({ key, error: 'One of the two scans is no longer saved in this browser.' }); return }
        setResult({ key, before, after, diff: diffScans(before, after) })
      })
      .catch((err: unknown) => { if (!cancelled) setResult({ key, error: err instanceof Error && err.message ? err.message : 'The scans could not be read from this browser.' }) })
    return () => { cancelled = true }
    // `key` stands for the pair, so the scans are not reloaded when the summaries list is rebuilt
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  const current = result && result.key === key ? result : null
  const byId = useMemo(() => new Map(summaries.map((s) => [s.id, s])), [summaries])
  const options = summaries.map((s) => ({ value: s.id, label: scanOptionLabel(s) }))
  const before = pair ? byId.get(pair.before) : undefined
  const after = pair ? byId.get(pair.after) : undefined
  const sameScan = !!pair && pair.before === pair.after
  const reversed = !!before && !!after && before.createdAt.localeCompare(after.createdAt) > 0
  const differentSource = !!before && !!after && (before.source.kind !== after.source.kind || before.source.label !== after.source.label)
  const summaryLine = (s: ScanSummary | undefined) => (s ? `${plural(s.stats.components, 'component')}, ${plural(s.stats.files, 'file')}, scanned ${formatDateTime(s.createdAt)}` : '')

  return (
    <>
      <PageHeader {...HEADER} />
      {!loaded ? (
        <div role="status" className="flex items-center justify-center gap-2.5 rounded-card border border-line bg-surface px-6 py-14 text-[13px] text-ink-2"><Loader2 size={16} aria-hidden className="motion-safe:animate-spin" />Loading saved scans</div>
      ) : summaries.length === 0 ? (
        <EmptyState icon={<FolderSearch size={18} aria-hidden />} title="No codebase scanned yet" description="Comparing needs two scans. Connect a project and scan it, then scan it again after the code changes." action={<Button variant="primary" onClick={() => onNavigate(CB_ROUTE.sources)}>Connect a codebase</Button>} />
      ) : summaries.length === 1 || !pair ? (
        <EmptyState icon={<ArrowLeftRight size={18} aria-hidden />} title="Two scans are needed to compare" description={`There is one scan so far: ${summaries[0].source.label}, ${formatDateTime(summaries[0].createdAt)}. Scan the same project again after it changes, and the difference will show here.`} action={<Button variant="primary" onClick={() => onNavigate(CB_ROUTE.sources)}>Scan again</Button>} />
      ) : (
        <>
          <section aria-label="Scans to compare" className="mb-5 rounded-card border border-line bg-surface p-4">
            <div className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
              <div className="min-w-0">
                <label htmlFor="cb-compare-before" className="mb-1.5 block text-[12.5px] font-medium text-ink-2">Before</label>
                <Select id="cb-compare-before" value={pair.before} onChange={(e) => setChoice({ before: e.target.value, after: pair.after })} options={options} />
                <p className="tabular mt-1 text-[12px] text-ink-3">{summaryLine(before)}</p>
              </div>
              <Button icon={<ArrowLeftRight size={14} aria-hidden />} onClick={() => setChoice({ before: pair.after, after: pair.before })} className="md:mb-[22px]">Swap</Button>
              <div className="min-w-0">
                <label htmlFor="cb-compare-after" className="mb-1.5 block text-[12.5px] font-medium text-ink-2">After</label>
                <Select id="cb-compare-after" value={pair.after} onChange={(e) => setChoice({ before: pair.before, after: e.target.value })} options={options} />
                <p className="tabular mt-1 text-[12px] text-ink-3">{summaryLine(after)}</p>
              </div>
            </div>
            {(reversed || differentSource) && !sameScan && (
              <ul className="mt-3 space-y-1 border-t border-line pt-3 text-[12.5px] text-amber-800">
                {reversed && <li className="flex items-start gap-1.5"><TriangleAlert size={13} aria-hidden className="mt-0.5 shrink-0" />"Before" is the newer scan, so additions and removals read backwards. Swap the two to read them in time order.</li>}
                {differentSource && <li className="flex items-start gap-1.5"><TriangleAlert size={13} aria-hidden className="mt-0.5 shrink-0" />These scans come from different sources. Components are matched by file path and name, so most will show as added or removed.</li>}
              </ul>
            )}
          </section>

          {sameScan ? (
            <EmptyState title="Choose two different scans" description="Before and after are the same scan, so there is nothing to compare." />
          ) : !current ? (
            <div role="status" className="flex items-center justify-center gap-2.5 rounded-card border border-line bg-surface px-6 py-14 text-[13px] text-ink-2"><Loader2 size={16} aria-hidden className="motion-safe:animate-spin" />Loading both scans and comparing them</div>
          ) : 'error' in current ? (
            <div role="alert" className="rounded-card border border-red-200 bg-red-50 px-5 py-4 text-[12.5px] text-red-800">
              <p className="flex items-center gap-2 text-[13.5px] font-semibold"><TriangleAlert size={15} aria-hidden />The comparison could not be made</p>
              <p className="mt-1">{current.error} Choose another pair of scans, or scan the project again.</p>
            </div>
          ) : (
            <DiffView key={current.key} diff={current.diff} before={current.before} after={current.after} onGo={onGo} />
          )}
        </>
      )}
    </>
  )
}
