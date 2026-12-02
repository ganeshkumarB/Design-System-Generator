import { useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useDesignSystem } from '../../../store/designSystemStore'
import { slugFilename } from '../../../engine/exporters'
import { healthReportJson, healthReportMarkdown } from '../../../intelligence/report'
import { Button, Card, CodeBlock, CopyButton, DownloadButton, Tabs } from '../../../components/common'
import { Markdown } from '../../../utils/markdown'
import type { AuditApi } from '../IntelligencePage'
import { NoAudit } from './NoAudit'

export function ReportView({ audit }: { audit: AuditApi }) {
  const r = audit.result
  const { active } = useDesignSystem()
  const [view, setView] = useState<'preview' | 'source'>('preview')
  const md = useMemo(() => (r ? healthReportMarkdown(active, r, audit.dismissed) : ''), [active, r, audit.dismissed])
  const json = useMemo(() => (r ? healthReportJson(active, r, audit.dismissed) : ''), [active, r, audit.dismissed])
  if (!r) return <NoAudit audit={audit} what="the health report" />
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs ariaLabel="Report view" variant="pills" value={view} onChange={setView} items={[{ id: 'preview', label: 'Rendered' }, { id: 'source', label: 'Markdown source' }]} />
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton value={md} label="Copy report" />
          <DownloadButton filename={slugFilename(active, 'health-report.md')} content={md} mime="text/markdown" label="Download Markdown" />
          <DownloadButton filename={slugFilename(active, 'audit.json')} content={json} mime="application/json" label="Download JSON" />
          <Button variant="primary" size="sm" icon={<RefreshCw size={13} />} onClick={audit.run} loading={audit.running}>Run audit again</Button>
        </div>
      </div>
      {view === 'preview' ? (
        <Card padded={false}><div className="scrollbar-thin max-h-[760px] overflow-auto px-6 py-5"><Markdown source={md} /></div></Card>
      ) : (
        <CodeBlock code={md} language="markdown" filename={slugFilename(active, 'health-report.md')} mime="text/markdown" maxHeight={760} />
      )}
    </div>
  )
}
