import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Button, CodeBlock, EmptyState, PageHeader, Select, Tabs } from '../../components/common'
import { useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import { generateCode, generateLibraryIndex } from '../../component-generator/engine'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { Markdown } from '../../utils/markdown'
import { downloadText } from '../../utils/download'

type Tab = 'react' | 'css' | 'html' | 'docs' | 'json'

export default function CodeExportPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const lib = useComponentLibrary()
  const { active } = useDesignSystem()
  const { toast } = useToast()
  const [id, setId] = useState<string>(() => readQueryParamOnce('id') ?? lib.components[0]?.id ?? '')
  const [tab, setTab] = useState<Tab>('react')
  const def = lib.components.find((c) => c.id === id) ?? lib.components[0]
  const code = useMemo(() => (def ? generateCode(def, active, lib.byId) : null), [def, active, lib.byId])

  if (!def || !code) return <><PageHeader title="Code export" description="React, CSS, HTML and documentation for your saved components." /><EmptyState title="No saved components" description="Save a component in the builder first." action={<Button variant="primary" onClick={() => onNavigate('cg-builder')}>Open builder</Button>} /></>

  const file = code.files.find((f) => (tab === 'react' ? f.language === 'tsx' : tab === 'css' ? f.language === 'css' : tab === 'html' ? f.language === 'html' : tab === 'docs' ? f.language === 'markdown' : f.language === 'json'))!
  const downloadAll = () => { for (const f of code.files) downloadText(f.filename, f.content, f.language === 'css' ? 'text/css' : f.language === 'html' ? 'text/html' : f.language === 'json' ? 'application/json' : 'text/plain'); toast({ title: `Downloaded ${code.files.length} files` }) }
  const downloadLibrary = () => { for (const c of lib.components) for (const f of generateCode(c, active, lib.byId).files) downloadText(f.filename, f.content, 'text/plain'); downloadText('index.ts', generateLibraryIndex(lib.components), 'text/plain'); toast({ title: 'Downloaded the whole library' }) }

  return (
    <>
      <PageHeader title="Code export" description="Generated from the saved definition: typed React with variants and accessible attributes, CSS that references the exported token variables, semantic HTML and documentation." actions={<><Button icon={<Download size={14} />} onClick={downloadAll}>Download {code.files.length} files</Button><Button variant="secondary" icon={<Download size={14} />} onClick={downloadLibrary}>Download library</Button></>} />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Select aria-label="Component" selectSize="sm" value={def.id} onChange={(e) => setId(e.target.value)} options={lib.components.map((c) => ({ value: c.id, label: c.name }))} className="w-[260px]" />
        <Tabs ariaLabel="Format" variant="pills" value={tab} onChange={setTab} items={[{ id: 'react', label: 'React' }, { id: 'css', label: 'CSS' }, { id: 'html', label: 'HTML' }, { id: 'docs', label: 'Docs' }, { id: 'json', label: 'Definition' }]} />
      </div>
      {tab === 'docs' ? <div className="rounded-card border border-line bg-surface px-6 py-5"><Markdown source={file.content} /></div> : <CodeBlock code={file.content} language={file.language === 'tsx' ? 'tsx' : file.language} filename={file.filename} mime="text/plain" maxHeight={680} />}
      <p className="mt-3 text-[12.5px] text-ink-3">Pair the CSS with <span className="font-mono">tokens.css</span> from the export centre. Interactions compile to local React state for the predefined behaviours; no user code is embedded.</p>
    </>
  )
}
