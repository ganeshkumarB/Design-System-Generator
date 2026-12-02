import { useCallback, useEffect, useMemo } from 'react'
import { Moon, RotateCcw, Sun } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { Button, Card, DsPreview, PageHeader, SegmentedControl, Select, Switch } from '../../components/common'
import { CATEGORIES, COMPONENTS, ThemeToggle, findComponent, type ComponentDef, type PlayProps, type PropValue } from '../../components/ui-library'
import { useDesignSystem } from '../../store/designSystemStore'
import { useComponentHash } from '../Components/useComponentHash'
import { OptionsPanel, isDirty } from '../Components/OptionControls'
import { CodePanel } from '../Components/CodePanel'
import { ColorTokensPanel } from './ColorTokensPanel'
import { usePlaygroundState } from './usePlaygroundState'
import { cx } from '../../utils/format'

const PICKER_OPTIONS = CATEGORIES.flatMap((cat) => COMPONENTS.filter((c) => c.category === cat.id).map((c) => ({ value: c.id, label: `${cat.name} · ${c.name}` })))

function Canvas({ def, props, setProp, canvas, compare }: { def: ComponentDef; props: PlayProps; setProp: (k: string, v: PropValue) => void; canvas: 'canvas' | 'surface'; compare: boolean }) {
  const { active, activeTheme } = useDesignSystem()
  const Preview = def.Preview
  const themes = useMemo(() => {
    if (!compare) return [activeTheme]
    const light = active.themes.find((t) => t.mode === 'light'), dark = active.themes.find((t) => t.mode === 'dark')
    const pair = [light, dark].filter((t): t is NonNullable<typeof t> => !!t)
    return pair.length === 2 ? pair : active.themes.slice(0, 2)
  }, [compare, active.themes, activeTheme])

  return (
    <div className={cx('grid grid-cols-1', themes.length > 1 && 'xl:grid-cols-2')}>
      {themes.map((theme, i) => (
        <div key={theme.id} className={cx('flex min-w-0 flex-col', i > 0 && 'border-t border-line xl:border-l xl:border-t-0')}>
          {themes.length > 1 && (
            <p className="flex items-center gap-1.5 border-b border-line px-5 py-2 text-[11.5px] font-medium text-ink-3">
              {theme.mode === 'dark' ? <Moon size={12} aria-hidden /> : <Sun size={12} aria-hidden />}{theme.name}
              {theme.id === activeTheme.id && <span className="text-ink-4">· active</span>}
            </p>
          )}
          <DsPreview
            ds={active}
            theme={theme}
            className={cx('scrollbar-thin flex min-h-[360px] flex-1 overflow-auto p-10', i === 0 && 'rounded-bl-card', i === themes.length - 1 && 'rounded-br-card')}
            style={canvas === 'surface' ? { background: 'var(--ds-color-surface-default)' } : undefined}
          >
            <div className="m-auto max-w-full">
              <Preview props={props} set={setProp} ds={active} />
            </div>
          </DsPreview>
        </div>
      ))}
    </div>
  )
}

export default function PlaygroundPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const pg = usePlaygroundState()
  const { selected, select } = useComponentHash('playground', pg.rememberedId)
  const def = findComponent(selected) ?? COMPONENTS[0]

  const remember = pg.rememberComponent
  useEffect(() => { remember(def.id) }, [def.id, remember])

  const props = pg.propsFor(def)
  const setProp = useCallback((key: string, value: PropValue) => pg.setProp(def, key, value), [pg, def])
  const dirty = isDirty(def, props)

  return (
    <>
      <PageHeader
        title="Playground"
        description="Configure one component, edit the colour tokens it reads and take the HTML, CSS or React with you. Property changes stay here; colour changes update the theme for every component."
        actions={
          <>
            <ThemeToggle size="md" />
            <SegmentedControl ariaLabel="Preview background" value={pg.canvas} onChange={pg.setCanvas} options={[{ value: 'canvas', label: 'Canvas' }, { value: 'surface', label: 'Surface' }]} />
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card
            title={<label htmlFor="pg-component" className="cursor-pointer">Component</label>}
            description={def.description}
            actions={
              <>
                <Switch checked={pg.compare} onChange={pg.setCompare} label="Light and dark" />
                <Select id="pg-component" selectSize="sm" aria-label="Component" value={def.id} onChange={(e) => select(e.target.value)} options={PICKER_OPTIONS} className="w-[260px]" />
              </>
            }
            padded={false}
          >
            <Canvas def={def} props={props} setProp={setProp} canvas={pg.canvas} compare={pg.compare} />
          </Card>
          <CodePanel def={def} props={props} defaultTab="react" />
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <Card
            title="Properties"
            description="Saved locally for this component."
            actions={<Button size="xs" variant="ghost" icon={<RotateCcw size={12} />} disabled={!dirty} onClick={() => pg.reset(def)}>Reset</Button>}
          >
            <OptionsPanel def={def} props={props} setProp={setProp} className="flex flex-col gap-3.5" />
          </Card>
          <ColorTokensPanel def={def} onNavigate={onNavigate} />
        </aside>
      </div>
    </>
  )
}
