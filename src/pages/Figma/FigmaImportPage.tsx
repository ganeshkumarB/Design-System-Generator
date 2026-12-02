import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, FileUp, Upload } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, EmptyState, PageHeader, Select, SegmentedControl, Textarea } from '../../components/common'
import { TOKEN_CATEGORIES } from '../../engine/tokenModel'
import { applyImport, parseTokens, reviewImport, snapshotFromTokens, validateImport } from '../../figma'
import type { ConflictChoice, GroupTarget, ImportDecisions } from '../../figma/types/figma.types'
import { changeLog, markNextChange } from '../../store/changeTracking'

export default function FigmaImportPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active, replaceSystem, saveVersion } = useDesignSystem()
  const { toast } = useToast()
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [decisions, setDecisions] = useState<ImportDecisions>({ groupMapping: {}, conflicts: {}, themeMap: {} })
  const [applied, setApplied] = useState<{ applied: number; skipped: number; created: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const validation = useMemo(() => (text.trim() ? validateImport(text) : null), [text])
  const parsed = useMemo(() => (validation?.valid ? parseTokens(text) : null), [validation, text])
  const review = useMemo(() => (parsed ? reviewImport(parsed.tokens, active) : null), [parsed, active])
  const groups = useMemo(() => (review ? Object.keys(review.groupMapping) : []), [review])
  const sets = useMemo(() => Array.from(new Set((parsed?.tokens ?? []).map((t) => t.set).filter((s): s is string => !!s))), [parsed])
  const effective: ImportDecisions = useMemo(() => ({ groupMapping: { ...(review?.groupMapping ?? {}), ...decisions.groupMapping }, conflicts: decisions.conflicts, themeMap: decisions.themeMap }), [review, decisions])

  const onFile = (f: File | undefined) => { if (!f) return; setFileName(f.name); f.text().then((t) => { setText(t); setApplied(null); setDecisions({ groupMapping: {}, conflicts: {}, themeMap: {} }) }) }

  const apply = () => {
    if (!review || !parsed) return
    saveVersion(active.id, `Before import${fileName ? ` of ${fileName}` : ''}`)
    const { ds, result } = applyImport(active, review, effective)
    markNextChange('import', `Imported ${fileName ?? 'token JSON'}`)
    replaceSystem(ds)
    changeLog.saveSnapshot(snapshotFromTokens(parsed.tokens, fileName ?? `Import ${new Date().toLocaleString()}`, parsed.format === 'tokens-studio' ? 'tokens-studio' : parsed.format === 'w3c' ? 'w3c' : 'figma-import', active.id))
    setApplied({ applied: result.applied, skipped: result.skipped, created: result.created })
    toast({ title: `Applied ${result.applied} token value${result.applied === 1 ? '' : 's'}`, description: `${result.created} created, ${result.skipped} skipped. A version was saved first.` })
  }

  return (
    <>
      <PageHeader title="Import tokens" description="Upload or paste token JSON from Figma Variables exports, Tokens Studio, the W3C format or this app. Every import is reviewed first: nothing is written until you apply, and a version snapshot is saved before changes." />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4">
          <Card title="Source">
            <div className="flex flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line-strong bg-slate-50 px-4 py-6 text-center" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]) }}>
              <Upload size={18} className="text-ink-3" aria-hidden />
              <p className="text-[13px] text-ink-2">{fileName ? <span className="font-mono">{fileName}</span> : 'Drop a .json file here'}</p>
              <Button size="sm" icon={<FileUp size={13} />} onClick={() => fileRef.current?.click()}>Choose file</Button>
              <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Token JSON file" />
            </div>
            <Textarea aria-label="Paste token JSON" value={text} onChange={(e) => { setText(e.target.value); setApplied(null) }} placeholder='{ "color": { "primary": { "500": { "$value": "#6d28d9", "$type": "color" } } } }' className="mt-3 min-h-[160px] font-mono text-[12px]" spellCheck={false} />
            {validation && (
              <div className="mt-2 text-[12.5px]">
                {validation.valid ? <p className="inline-flex items-center gap-1 text-emerald-700"><Check size={13} aria-hidden />Valid · detected format <Badge>{validation.format}</Badge> · {parsed?.tokens.length ?? 0} tokens</p> : <p className="inline-flex items-start gap-1 text-red-700"><AlertTriangle size={13} className="mt-0.5" aria-hidden />{validation.errors.join(' ')}</p>}
                {validation.warnings.length > 0 && <ul className="mt-1 list-disc pl-4 text-[12px] text-amber-800">{validation.warnings.slice(0, 5).map((w) => <li key={w}>{w}</li>)}</ul>}
              </div>
            )}
          </Card>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          {!review ? <EmptyState title="Review appears here" description="Add JSON to see how each group maps onto the system, plus duplicates, missing values and conflicts." /> : (
            <>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
                {[['Tokens', review.tokens.length], ['Matched', review.matched], ['Unmatched', review.unmatched], ['Conflicts', review.conflicts.length], ['Duplicates', review.duplicates.length]].map(([l, n]) => <div key={String(l)} className="rounded-control border border-line bg-surface px-3 py-2"><p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">{l}</p><p className="text-[20px] font-semibold tabular text-ink">{n}</p></div>)}
              </div>
              <Card title="Group mapping" description="Where each top-level group lands. Ignore a group to leave it out." padded={false}>
                <ul>{groups.map((g) => { const n = review.tokens.filter((t) => t.path.split('.')[0] === g).length; return <li key={g} className="flex items-center gap-3 border-b border-line px-4 py-2 last:border-b-0"><span className="min-w-[160px] font-mono text-[12.5px] text-ink">{g}</span><span className="text-[12px] text-ink-3">{n} tokens</span><Select aria-label={`Map ${g}`} selectSize="sm" value={effective.groupMapping[g] ?? 'ignore'} onChange={(e) => setDecisions((d) => ({ ...d, groupMapping: { ...d.groupMapping, [g]: e.target.value as GroupTarget } }))} options={[{ value: 'ignore', label: 'Ignore' }, { value: 'semantic', label: 'Semantic colours' }, ...TOKEN_CATEGORIES.map((c) => ({ value: c, label: c }))]} className="ml-auto w-[200px]" /></li> })}</ul>
              </Card>
              {sets.length > 0 && (
                <Card title="Sets and modes" description="Map imported sets or modes onto themes.">
                  <ul className="flex flex-col gap-2">{sets.map((s) => <li key={s} className="flex items-center gap-3"><span className="min-w-[160px] font-mono text-[12.5px]">{s}</span><Select aria-label={`Theme for ${s}`} selectSize="sm" value={decisions.themeMap[s] ?? ''} onChange={(e) => setDecisions((d) => ({ ...d, themeMap: { ...d.themeMap, [s]: e.target.value } }))} options={[{ value: '', label: 'Base theme / primitives' }, ...active.themes.map((t) => ({ value: t.id, label: t.name }))]} className="w-[200px]" /></li>)}</ul>
                </Card>
              )}
              {review.conflicts.length > 0 && (
                <Card title={`${review.conflicts.length} conflicts`} description="The incoming value differs from the current one." padded={false}>
                  <ul>{review.conflicts.slice(0, 40).map((c) => <li key={c.path} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2 last:border-b-0"><span className="min-w-[200px] font-mono text-[12px] text-ink">{c.path}</span><span className="font-mono text-[11.5px] text-ink-3">{c.existing} → {c.incoming}</span><SegmentedControl ariaLabel={`Resolve ${c.path}`} size="sm" value={decisions.conflicts[c.path] ?? 'use-incoming'} onChange={(v: ConflictChoice) => setDecisions((d) => ({ ...d, conflicts: { ...d.conflicts, [c.path]: v } }))} options={[{ value: 'use-incoming', label: 'Use incoming' }, { value: 'keep-existing', label: 'Keep' }, { value: 'rename-incoming', label: 'Import as new' }]} className="ml-auto" /></li>)}</ul>
                </Card>
              )}
              {(review.duplicates.length > 0 || review.missingValues.length > 0 || review.unresolvedAliases.length > 0) && (
                <Card title="Data problems" padded>
                  <ul className="list-disc pl-4 text-[12.5px] text-ink-2">
                    {review.duplicates.map((d) => <li key={d.path}>Duplicate <span className="font-mono">{d.path}</span> with values {d.values.join(', ')} (last one wins)</li>)}
                    {review.missingValues.map((p) => <li key={p}>Missing value: <span className="font-mono">{p}</span></li>)}
                    {review.unresolvedAliases.map((p) => <li key={p}>Unresolved alias: <span className="font-mono">{p}</span></li>)}
                  </ul>
                </Card>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3">
                <p className="text-[12.5px] text-ink-2">{applied ? <span className="inline-flex items-center gap-1 text-emerald-700"><Check size={13} aria-hidden />Applied {applied.applied}, created {applied.created}, skipped {applied.skipped}. A snapshot was stored for the Sync Manager.</span> : `Apply writes ${review.matched} matched values${review.unmatched ? ` and creates custom tokens for ${review.unmatched} unmatched ones in mapped groups` : ''}. A version is saved first so you can roll back.`}</p>
                <div className="flex gap-2">{applied && <Button size="sm" onClick={() => onNavigate('figma-sync')}>Open Sync Manager</Button>}<Button size="sm" variant="primary" onClick={apply} disabled={!!applied}>Apply import</Button></div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
