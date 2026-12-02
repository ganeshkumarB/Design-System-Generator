import { useMemo } from 'react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem } from '../../types/designSystem'
import { EXPORTS, slugFilename } from '../../engine/exporters'
import { CodeBlock } from '../../components/common'
import { ExportLayout } from './ExportLayout'

const art = EXPORTS.find((a) => a.id === 'css')!

export default function CssPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  return (
    <ExportLayout route="css" title="CSS variables" hint="Drop this file into your app's global stylesheet; themes switch by setting data-theme on <html>." onNavigate={onNavigate}>
      {(ds) => <CssContent ds={ds} />}
    </ExportLayout>
  )
}

function CssContent({ ds }: { ds: DesignSystem }) {
  const code = useMemo(() => art.build(ds), [ds])
  const filename = slugFilename(ds, art.filename)
  return (
    <div className="flex flex-col gap-3">
      <CodeBlock code={code} filename={filename} language={art.language} mime={art.mime} maxHeight={640} />
      <p className="text-[12.5px] leading-[1.5] text-ink-3">
        Primitive scales and shared tokens sit on <span className="font-mono">:root</span>; each extra theme only overrides the semantic colours. Typography utility classes (<span className="font-mono">.text-h1</span> …) are appended so headings can be applied without a framework.
      </p>
    </div>
  )
}
