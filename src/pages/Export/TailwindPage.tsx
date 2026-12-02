import { useMemo, useState } from 'react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem } from '../../types/designSystem'
import { artifact, slugFilename } from '../../engine/exporters'
import { Badge, CodeBlock, Tabs } from '../../components/common'
import { ExportLayout } from './ExportLayout'

type Version = 'v4' | 'v3'

export default function TailwindPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  return (
    <ExportLayout route="tailwind" title="Tailwind" hint="A Tailwind v4 @theme stylesheet that maps utilities onto the exported CSS variables, so bg-primary-600 and text-text-primary follow the active theme. The v3 config is kept for older projects." onNavigate={onNavigate}>
      {(ds) => <TailwindContent ds={ds} />}
    </ExportLayout>
  )
}

function TailwindContent({ ds }: { ds: DesignSystem }) {
  const [version, setVersion] = useState<Version>('v4')
  const art = artifact(version === 'v4' ? 'tailwind' : 'tailwind-v3')
  const code = useMemo(() => art.build(ds), [art, ds])
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={version} onChange={setVersion} ariaLabel="Tailwind version" variant="pills" items={[{ id: 'v4', label: 'Tailwind v4 (@theme)' }, { id: 'v3', label: 'Tailwind v3 config' }]} />
        {version === 'v4' ? <Badge tone="success">Matches this project's Tailwind 4</Badge> : <Badge tone="warning">Legacy syntax for Tailwind 3 projects</Badge>}
      </div>
      <CodeBlock code={code} filename={slugFilename(ds, art.filename)} language={art.language} mime={art.mime} maxHeight={640} />
      <p className="text-[12.5px] leading-[1.5] text-ink-3">
        {version === 'v4'
          ? <>Import <span className="font-mono">tokens.css</span> first, then this file. <span className="font-mono">@theme inline reference</span> registers the namespaces without duplicating values; breakpoints and containers are literal because media queries cannot read custom properties. <span className="font-mono">--color-*: initial</span> removes Tailwind's default palette so only system colours exist; delete that line to keep both.</>
          : <>Colours point at the CSS variables from the CSS export, so pair the two files. This is the <span className="font-mono">tailwind.config.js</span> shape Tailwind 3 expects; Tailwind 4 projects should use the @theme stylesheet instead.</>}
      </p>
    </div>
  )
}
