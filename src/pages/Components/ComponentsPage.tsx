import { useCallback, useState } from 'react'
import { FlaskConical, RotateCcw } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { Badge, Button, PageHeader, SegmentedControl } from '../../components/common'
import { categoryName, findComponent, type ComponentDef, type PlayProps, type PropValue } from '../../components/ui-library'
import { useComponentHash } from './useComponentHash'
import { ComponentRail } from './ComponentRail'
import { PlaygroundCard, type CanvasBg } from './PlaygroundCard'
import { SizesCard, StatesCard, VariantsCard } from './ShowcaseCards'
import { TokenUsageCard } from './TokenUsageCard'
import { CodePanel } from './CodePanel'
import { isDirty } from './OptionControls'
import { useDesignSystem } from '../../store/designSystemStore'
import { useQueryParam } from '../../hooks/useQueryParam'
import { ImportedGrid } from './imported/ImportedGrid'
import { ComponentReview } from './imported/ComponentReview'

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

const VIEWS = ['imported', 'library'] as const
type View = (typeof VIEWS)[number]

export default function ComponentsPage(props: { onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const [importedId] = useQueryParam<string>('components', 'imported', '')
  const hasImported = !!active.components?.length
  const [view, setView] = useQueryParam<View>('components', 'view', hasImported ? 'imported' : 'library', VIEWS)
  const imported = importedId ? active.components?.find((c) => c.id === importedId) : undefined

  if (importedId && imported) return <ComponentReview key={imported.id} c={imported} />
  if (importedId) {
    return (
      <>
        <PageHeader title="Component not found" description={`${active.name} has no imported component "${importedId}". It may belong to another system.`} />
        <a href="#/components" className="text-[13px] font-medium text-accent-700 hover:underline">Open the component library</a>
      </>
    )
  }
  if (hasImported && view === 'imported') {
    const review = active.components!.filter((c) => c.status === 'review').length
    return (
      <>
        <PageHeader
          title="Components"
          description={`${active.components!.length} imported from ${active.origin?.source ?? 'the codebase'}${review ? `, ${review} to review` : ''}. Previews are approximations from detected styles.`}
          actions={<SegmentedControl ariaLabel="Component source" value={view} onChange={setView} options={[{ value: 'imported', label: 'Imported' }, { value: 'library', label: 'Library' }]} />}
        />
        <ImportedGrid ds={active} route="components" />
      </>
    )
  }
  return <LibraryView {...props} switcher={hasImported ? <SegmentedControl ariaLabel="Component source" value={view} onChange={setView} options={[{ value: 'imported', label: 'Imported' }, { value: 'library', label: 'Library' }]} /> : undefined} />
}

function LibraryView({ switcher }: { onNavigate: (id: RouteId) => void; switcher?: React.ReactNode }) {
  const { selected, select } = useComponentHash('components')
  const [query, setQuery] = useState('')
  const def = findComponent(selected)

  return (
    <>
      <PageHeader title="Component Studio" description="Style the built-in components with your tokens." actions={switcher} />
      <div className="flex flex-col items-stretch gap-6 lg:flex-row lg:items-start">
        <ComponentRail selected={selected} onSelect={select} query={query} onQuery={setQuery} />
        <div className="min-w-0 flex-1">{def && <ComponentDetail key={def.id} def={def} />}</div>
      </div>
    </>
  )
}
