import { Card, DsPreview, SegmentedControl } from '../../components/common'
import { ThemeToggle, type ComponentDef, type PlayProps, type PropValue } from '../../components/ui-library'
import { useDesignSystem } from '../../store/designSystemStore'
import { OptionsPanel } from './OptionControls'

export type CanvasBg = 'canvas' | 'surface'

export function PlaygroundCard({ def, props, setProp, canvas, onCanvas }: {
  def: ComponentDef
  props: PlayProps
  setProp: (key: string, value: PropValue) => void
  canvas: CanvasBg
  onCanvas: (c: CanvasBg) => void
}) {
  const { active } = useDesignSystem()
  const Preview = def.Preview
  return (
    <Card
      title="Playground"
      description="Live preview rendered from the system tokens. Controls are local to this view."
      actions={
        <>
          <ThemeToggle />
          <SegmentedControl ariaLabel="Preview background" size="sm" value={canvas} onChange={onCanvas} options={[{ value: 'canvas', label: 'Canvas' }, { value: 'surface', label: 'Surface' }]} />
        </>
      }
      padded={false}
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px]">
        <DsPreview
          ds={active}
          className="scrollbar-thin flex min-h-[280px] overflow-auto rounded-bl-card p-8"
          style={canvas === 'surface' ? { background: 'var(--ds-color-surface-default)' } : undefined}
        >
          {/* auto margins centre the preview but never clip it when it is wider than the canvas */}
          <div className="m-auto max-w-full">
            <Preview props={props} set={setProp} ds={active} />
          </div>
        </DsPreview>
        <OptionsPanel def={def} props={props} setProp={setProp} className="flex flex-col gap-3.5 border-t border-line p-4 lg:border-l lg:border-t-0" />
      </div>
    </Card>
  )
}
