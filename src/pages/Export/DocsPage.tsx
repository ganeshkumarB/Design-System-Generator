import { useMemo, useState } from 'react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem } from '../../types/designSystem'
import { artifact, slugFilename } from '../../engine/exporters'
import { effectiveGuidelines } from '../../engine/guidelines'
import { Card, CodeBlock, CopyButton, DownloadButton, Tabs } from '../../components/common'
import { Markdown } from '../../utils/markdown'
import { ExportLayout } from './ExportLayout'

const art = artifact('markdown')

type View = 'preview' | 'source'

export default function DocsPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  return (
    <ExportLayout route="docs" title="Documentation" hint="A Markdown handbook of the guidelines plus a full token reference; commit it next to the tokens or paste it into your wiki." onNavigate={onNavigate}>
      {(ds) => <DocsContent ds={ds} />}
    </ExportLayout>
  )
}

function DocsContent({ ds }: { ds: DesignSystem }) {
  const [view, setView] = useState<View>('preview')
  const md = useMemo(() => art.build(ds), [ds])
  const filename = slugFilename(ds, art.filename)
  const words = useMemo(() => md.split(/\s+/).filter(Boolean).length, [md])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={view} onChange={setView} ariaLabel="Documentation view" variant="pills" items={[{ id: 'preview', label: 'Rendered preview' }, { id: 'source', label: 'Markdown source' }]} />
        <span className="text-[12px] tabular text-ink-3">{words.toLocaleString()} words · {effectiveGuidelines(ds).length} sections</span>
      </div>

      {view === 'preview' ? (
        <Card
          padded={false}
          title={<span className="font-mono text-[12.5px] font-medium text-ink-2">{filename}</span>}
          actions={<><CopyButton value={md} size="xs" /><DownloadButton filename={filename} content={md} mime={art.mime} size="xs" /></>}
        >
          <div className="scrollbar-thin max-h-[720px] overflow-auto px-6 py-5">
            <Markdown source={md} />
          </div>
        </Card>
      ) : (
        <CodeBlock code={md} filename={filename} language={art.language} mime={art.mime} maxHeight={720} />
      )}
      <p className="text-[12.5px] leading-[1.5] text-ink-3">
        The preview is this app's own rendering; GitHub and most wikis display the same structure. Edit the narrative on the Guidelines page; the token tables are always regenerated from the current values.
      </p>
    </div>
  )
}
