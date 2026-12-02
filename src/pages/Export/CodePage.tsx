import { useMemo, useState } from 'react'
import { Download, ExternalLink } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem } from '../../types/designSystem'
import { COMPONENT_SOURCE_FILES, artifact, slugFilename } from '../../engine/exporters'
import { useToast } from '../../hooks/useToast'
import { Button, CodeBlock } from '../../components/common'
import { downloadText } from '../../utils/download'
import { cx } from '../../utils/format'
import { ExportLayout } from './ExportLayout'

export default function CodePage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  return (
    <ExportLayout route="code" title="Component code" hint="Reusable React + TypeScript components that read only the exported tokens: variants, sizes, accessible states and keyboard behaviour included. Pair them with components.css." onNavigate={onNavigate}>
      {(ds) => <CodeContent ds={ds} />}
    </ExportLayout>
  )
}

const ALL_FILES = [...COMPONENT_SOURCE_FILES]

function CodeContent({ ds }: { ds: DesignSystem }) {
  const { toast } = useToast()
  const [fileId, setFileId] = useState('button')
  const css = artifact('components-css')
  const files = useMemo(() => [...ALL_FILES, { id: 'components-css', filename: css.filename, title: 'Component stylesheet', description: 'The rules every component reads, on the exported variable names. Load after tokens.css.', language: 'css' as const, covers: [], build: css.build }], [css])
  const file = files.find((f) => f.id === fileId) ?? files[0]
  const code = useMemo(() => file.build(ds), [file, ds])

  const downloadAll = () => {
    for (const f of files) downloadText(f.filename, f.build(ds), f.language === 'css' ? 'text/css' : f.language === 'markdown' ? 'text/markdown' : 'text/plain')
    toast({ title: `Downloaded ${files.length} files`, description: 'Put them in one folder, for example src/ds/.' })
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Files" className="flex flex-col gap-2">
        <ul className="flex flex-col gap-px rounded-card border border-line bg-surface p-1.5">
          {files.map((f) => (
            <li key={f.id}>
              <button type="button" aria-current={f.id === file.id ? 'true' : undefined} onClick={() => setFileId(f.id)} className={cx('flex w-full flex-col items-start rounded-[8px] px-2.5 py-1.5 text-left transition-colors', f.id === file.id ? 'bg-ink text-white' : 'text-ink-2 hover:bg-slate-100 hover:text-ink')}>
                <span className="font-mono text-[12px]">{f.filename}</span>
                <span className={cx('text-[11px]', f.id === file.id ? 'text-white/70' : 'text-ink-4')}>{f.title}</span>
              </button>
            </li>
          ))}
        </ul>
        <Button variant="primary" size="sm" icon={<Download size={13} />} onClick={downloadAll}>Download all ({files.length})</Button>
      </nav>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-[12.5px] leading-[1.5] text-ink-2">{file.description}</p>
          {file.covers.length > 0 && (
            <ul className="flex flex-wrap gap-1" aria-label="Studio components covered">
              {file.covers.map((id) => <li key={id}><a href={`#/components?c=${id}`} className="inline-flex items-center gap-1 rounded-full border border-line bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-ink-2 hover:bg-slate-100">{id}<ExternalLink size={10} aria-hidden /></a></li>)}
            </ul>
          )}
        </div>
        <CodeBlock code={code} filename={file.id === 'components-css' ? slugFilename(ds, file.filename) : file.filename} language={file.language} mime={file.language === 'css' ? 'text/css' : 'text/plain'} maxHeight={680} />
      </div>
    </div>
  )
}
