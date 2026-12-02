import { useCallback, useState } from 'react'
import { FlaskConical, RotateCcw } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { Badge, Button, PageHeader } from '../../components/common'
import { categoryName, findComponent, type ComponentDef, type PlayProps, type PropValue } from '../../components/ui-library'
import { useComponentHash } from './useComponentHash'
import { ComponentRail } from './ComponentRail'
import { PlaygroundCard, type CanvasBg } from './PlaygroundCard'
import { SizesCard, StatesCard, VariantsCard } from './ShowcaseCards'
import { TokenUsageCard } from './TokenUsageCard'
import { CodePanel } from './CodePanel'
import { isDirty } from './OptionControls'

function ComponentDetail({ def }: { def: ComponentDef }) {
  const [props, setProps] = useState<PlayProps>(def.defaults)
  const [canvas, setCanvas] = useState<CanvasBg>('canvas')
  const setProp = useCallback((key: string, value: PropValue) => setProps((p) => ({ ...p, [key]: value })), [])
  const dirty = isDirty(def, props)

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[18px] font-semibold leading-6 tracking-[-0.01em] text-ink">{def.name}</h2>
            <Badge tone="accent">{categoryName(def.category)}</Badge>
          </div>
          <p className="mt-1 text-[13.5px] leading-[1.5] text-ink-2">{def.description}</p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} disabled={!dirty} onClick={() => setProps(def.defaults)} title={dirty ? 'Back to the default configuration' : 'Already at defaults'}>Reset to defaults</Button>
          <Button size="sm" variant="secondary" icon={<FlaskConical size={13} />} onClick={() => { window.location.hash = `#/playground?c=${encodeURIComponent(def.id)}` }}>Open in playground</Button>
        </div>
      </header>
      <PlaygroundCard def={def} props={props} setProp={setProp} canvas={canvas} onCanvas={setCanvas} />
      <VariantsCard def={def} props={props} />
      <SizesCard def={def} props={props} />
      <StatesCard def={def} props={props} />
      <TokenUsageCard def={def} />
      <CodePanel def={def} props={props} />
    </div>
  )
}

export default function ComponentsPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { selected, select } = useComponentHash('components')
  const [query, setQuery] = useState('')
  const def = findComponent(selected)

  return (
    <>
      <PageHeader title="Component Studio" description="A living library rendered from your tokens. Change a colour, radius or density anywhere and every component here follows." />
      <div className="flex flex-col items-stretch gap-6 lg:flex-row lg:items-start">
        <ComponentRail selected={selected} onSelect={select} query={query} onQuery={setQuery} />
        <div className="min-w-0 flex-1">{def && <ComponentDetail key={def.id} def={def} />}</div>
      </div>
    </>
  )
}
