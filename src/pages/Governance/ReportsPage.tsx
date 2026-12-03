import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { PageProps } from '../../App'
import { recommendations, reportCsv, reportJson, reportMarkdown } from '../../governance/report'
import { historyStore } from '../../governance/store'
import { Button, CopyButton, SegmentedControl } from '../../components/common'
import { downloadText } from '../../utils/download'
import { fileStem, plural } from '../Codebase/helpers'
import { GovernanceGate, GovernanceHeader, Note, type ReadyContext } from './governanceUi'

const HEADER = {
  title: 'Governance reports',
  description: 'Component health, drift, token adoption, duplicates and recommended improvements for the scan in view, as JSON, CSV or Markdown. Every recommendation lists the files and tokens it is based on.',
}
type Format = 'markdown' | 'json' | 'csv'
const EXT: Record<Format, { ext: string; mime: string; label: string }> = {
  markdown: { ext: 'md', mime: 'text/markdown', label: 'Markdown' },
  json: { ext: 'json', mime: 'application/json', label: 'JSON' },
  csv: { ext: 'csv', mime: 'text/csv', label: 'CSV' },
}
const PREVIEW_CHARS = 40_000

function Body({ ctx }: { ctx: ReadyContext }) {
  const [format, setFormat] = useState<Format>('markdown')
  const recs = useMemo(() => recommendations(ctx.g, ctx.scan, ctx.mappings), [ctx.g, ctx.scan, ctx.mappings])
  const text = useMemo(() => {
    const input = { g: ctx.g, scan: ctx.scan, ds: ctx.ds, mappings: ctx.mappings }
    return format === 'json' ? reportJson(input) : format === 'csv' ? reportCsv(input) : reportMarkdown(input)
  }, [format, ctx.g, ctx.scan, ctx.ds, ctx.mappings])
  const name = `${fileStem(ctx.scan.source.label)}-governance.${EXT[format].ext}`
  const download = () => {
    downloadText(name, text, EXT[format].mime)
    historyStore.append({ kind: 'report', title: `Exported the governance report as ${EXT[format].label}`, detail: `${ctx.scan.source.label} against ${ctx.ds.name}`, systemId: ctx.ds.id, source: ctx.source })
  }
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section aria-labelledby="gv-recs">
        <h2 id="gv-recs" className="mb-2 text-[14px] font-semibold text-ink">Recommended improvements <span className="tabular font-normal text-ink-3">{recs.length}</span></h2>
        {recs.length ? (
          <ol className="space-y-3">
            {recs.map((r, i) => (
              <li key={r.id} className="rounded-card border border-line bg-surface p-4 shadow-card">
                <h3 className="text-[13.5px] font-semibold text-ink"><span className="tabular mr-1.5 text-ink-3">{i + 1}.</span>{r.title}</h3>
                <p className="mt-1 text-[12.5px] leading-[1.5] text-ink-2">{r.why}</p>
                <details className="mt-2 text-[12px]">
                  <summary className="cursor-pointer font-medium text-accent-700">Evidence ({plural(r.evidence.length, 'item')})</summary>
                  <ul className="mt-1.5 space-y-0.5 pl-1 font-mono text-[11px] text-ink-2">{r.evidence.map((e, j) => <li key={j} className="[overflow-wrap:anywhere]">{e}</li>)}</ul>
                </details>
              </li>
            ))}
          </ol>
        ) : <Note>Nothing to recommend: no exact token matches for literals, no confirmed drift, unmapped duplicates, deprecated components in use, undefined variables, unused components or variant inconsistencies.</Note>}
      </section>
      <section aria-labelledby="gv-export" className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 id="gv-export" className="text-[14px] font-semibold text-ink">Report</h2>
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl ariaLabel="Format" size="sm" value={format} onChange={setFormat} options={(Object.keys(EXT) as Format[]).map((f) => ({ value: f, label: EXT[f].label }))} />
            <CopyButton value={text} label="Copy" />
            <Button size="sm" variant="primary" icon={<Download size={13} aria-hidden />} onClick={download}>Download</Button>
          </div>
        </div>
        <pre tabIndex={0} aria-label={`${EXT[format].label} report preview`} className="scrollbar-thin max-h-[640px] overflow-auto rounded-card border border-line bg-surface-2 p-4 font-mono text-[11.5px] leading-[1.55] text-ink focus-visible:outline-2 focus-visible:outline-accent-600">{text.length > PREVIEW_CHARS ? `${text.slice(0, PREVIEW_CHARS)}\n\n… preview cut at ${PREVIEW_CHARS.toLocaleString()} characters; the download has all ${text.length.toLocaleString()}.` : text}</pre>
        <p className="mt-2 text-[11.5px] text-ink-3">{name} · {(new Blob([text]).size / 1024).toFixed(1)} KB. CSV cells that start with =, +, - or @ are prefixed so spreadsheets do not run them as formulas.</p>
      </section>
    </div>
  )
}

export default function ReportsPage({ onNavigate, onGo }: PageProps) {
  return (
    <GovernanceGate header={HEADER} onNavigate={onNavigate}>
      {(ctx) => (
        <>
          <GovernanceHeader header={HEADER} ctx={ctx} onGo={onGo} summaries={ctx.summaries} />
          <Body ctx={ctx} />
        </>
      )}
    </GovernanceGate>
  )
}
