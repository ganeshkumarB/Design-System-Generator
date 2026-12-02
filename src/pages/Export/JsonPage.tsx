import { useMemo, useState } from 'react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem } from '../../types/designSystem'
import { EXPORTS, slugFilename, tokensJson } from '../../engine/exporters'
import { CodeBlock, Switch, Tabs } from '../../components/common'
import { ExportLayout } from './ExportLayout'

const jsonArt = EXPORTS.find((a) => a.id === 'json')!
const twArt = EXPORTS.find((a) => a.id === 'tailwind')!

type Inner = 'tokens' | 'tailwind'

export default function JsonPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  return (
    <ExportLayout route="json" title="Design tokens JSON" hint="W3C Design Tokens format for Style Dictionary, Tokens Studio or your own pipeline; the Tailwind config maps the same tokens onto utilities." onNavigate={onNavigate}>
      {(ds) => <JsonContent ds={ds} />}
    </ExportLayout>
  )
}

function JsonContent({ ds }: { ds: DesignSystem }) {
  const [inner, setInner] = useState<Inner>('tokens')
  const [minified, setMinified] = useState(false)

  const json = useMemo(() => (minified ? JSON.stringify(tokensJson(ds)) + '\n' : jsonArt.build(ds)), [ds, minified])
  const tailwind = useMemo(() => twArt.build(ds), [ds])
  const jsonBytes = useMemo(() => new Blob([json]).size, [json])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={inner} onChange={setInner} ariaLabel="Artefact" variant="pills" items={[{ id: 'tokens', label: 'Tokens JSON' }, { id: 'tailwind', label: 'Tailwind config' }]} />
        {inner === 'tokens' && (
          <div className="flex items-center gap-3">
            <span className="text-[12px] tabular text-ink-3">{(jsonBytes / 1024).toFixed(1)} KB</span>
            <Switch checked={minified} onChange={setMinified} label="Minified" />
          </div>
        )}
      </div>

      {inner === 'tokens' ? (
        <>
          <CodeBlock key={minified ? 'min' : 'pretty'} code={json} filename={slugFilename(ds, jsonArt.filename)} language={jsonArt.language} mime={jsonArt.mime} maxHeight={640} />
          <p className="text-[12.5px] leading-[1.5] text-ink-3">
            Semantic colours reference primitives as <span className="font-mono">{'{color.primary.600}'}</span> and carry the resolved hex under <span className="font-mono">$extensions</span>, so tools without alias support still get a value.
            {minified && ' Minified output keeps every key; only whitespace is removed.'}
          </p>
        </>
      ) : (
        <>
          <CodeBlock code={tailwind} filename={slugFilename(ds, twArt.filename)} language={twArt.language} mime={twArt.mime} maxHeight={640} />
          <p className="text-[12.5px] leading-[1.5] text-ink-3">
            Colours point at the CSS variables from the CSS export, so pair the two files: <span className="font-mono">bg-primary-600</span> and <span className="font-mono">text-text-primary</span> follow <span className="font-mono">data-theme</span> automatically.
          </p>
        </>
      )}
    </div>
  )
}
