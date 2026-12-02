import { useMemo, useState } from 'react'
import { prefsStore } from '../../workspace/prefs'
import { CircleAlert, CircleCheck } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem } from '../../types/designSystem'
import { artifact, slugFilename, validateTokensJson, tokensJsonCased, appJsonCased, jsonIndent } from '../../engine/exporters'
import { Badge, CodeBlock, Switch, Tabs } from '../../components/common'
import { ExportLayout } from './ExportLayout'

type Format = 'w3c' | 'app'

export default function JsonPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  return (
    <ExportLayout route="json" title="Design tokens JSON" hint="Two shapes of the same tokens: the W3C Design Tokens format for Style Dictionary and Tokens Studio, and a flat application format with relationships and per-theme values." onNavigate={onNavigate}>
      {(ds) => <JsonContent ds={ds} />}
    </ExportLayout>
  )
}

function JsonContent({ ds }: { ds: DesignSystem }) {
  // Opens on the format chosen in Settings, Export
  const [format, setFormat] = useState<Format>(() => prefsStore.get().export.jsonFormat)
  const [minified, setMinified] = useState(false)
  const art = artifact(format === 'w3c' ? 'json' : 'json-app')

  const json = useMemo(() => {
    // Same naming and indentation as the downloads, so what is shown is what is exported
    const tree = format === 'w3c' ? tokensJsonCased(ds) : appJsonCased(ds)
    return (minified ? JSON.stringify(tree) : JSON.stringify(tree, null, jsonIndent())) + '\n'
  }, [ds, format, minified])
  const validation = useMemo(() => validateTokensJson(json), [json])
  const bytes = useMemo(() => new Blob([json]).size, [json])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={format} onChange={setFormat} ariaLabel="JSON format" variant="pills" items={[{ id: 'w3c', label: 'W3C Design Tokens' }, { id: 'app', label: 'Application format' }]} />
        <div className="flex items-center gap-3">
          <span className="text-[12px] tabular text-ink-3">{(bytes / 1024).toFixed(1)} KB</span>
          <Switch checked={minified} onChange={setMinified} label="Minified" />
        </div>
      </div>
      <CodeBlock
        key={`${format}-${minified}`}
        code={json}
        filename={slugFilename(ds, art.filename)}
        language="json"
        mime="application/json"
        maxHeight={640}
        actions={validation.valid ? <Badge tone="success"><CircleCheck size={11} className="mr-1" aria-hidden />Valid · {validation.tokenCount.toLocaleString()} tokens</Badge> : <Badge tone="danger"><CircleAlert size={11} className="mr-1" aria-hidden />{validation.problems.length} problem{validation.problems.length === 1 ? '' : 's'}</Badge>}
      />
      {!validation.valid && <ul className="text-[12px] text-red-700">{validation.problems.slice(0, 10).map((p) => <li key={p}>{p}</li>)}</ul>}
      <p className="text-[12.5px] leading-[1.5] text-ink-3">
        {format === 'w3c'
          ? <>Semantic colours reference primitives as <span className="font-mono">{'{color.primary.600}'}</span> and carry the resolved hex under <span className="font-mono">$extensions</span>, so tools without alias support still get a value. Validation parses the output and checks every <span className="font-mono">$value</span> has a <span className="font-mono">$type</span> and no group is empty.</>
          : <>One flat record per token with <span className="font-mono">name, value, type, description, category, tier, references</span> and <span className="font-mono">referencedBy</span>; theme-dependent tokens carry a resolved value per theme. Validation checks the parse and that every record has the required fields.</>}
      </p>
    </div>
  )
}
