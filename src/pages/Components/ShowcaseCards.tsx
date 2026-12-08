import { useMemo } from 'react'
import { Card, DsPreview } from '../../components/common'
import { STATE_LABELS, type ComponentDef, type PlayProps } from '../../components/ui-library/types'
import { DENSITY_SCALE } from '../../engine/tokens'
import { useDesignSystem } from '../../store/designSystemStore'
import { cx } from '../../utils/format'

function useVariantList(def: ComponentDef) {
  return useMemo(() => {
    const opt = def.variantKey ? def.options.find((o) => o.key === def.variantKey) : undefined
    if (opt && (opt.type === 'select' || opt.type === 'segmented')) return opt.options
    return [{ value: '', label: 'Default' }]
  }, [def])
}

function withVariant(def: ComponentDef, props: PlayProps, value: string, extra: PlayProps = {}): PlayProps {
  const next: PlayProps = { ...props, state: 'default', ...extra }
  if (def.variantKey && value) next[def.variantKey] = value
  return next
}

const noop = () => {}

function Caption({ children, muted }: { children: React.ReactNode; muted?: boolean }) {
  return <p className={cx('text-[11.5px] font-medium', muted ? 'text-ink-4' : 'text-ink-3')}>{children}</p>
}

export function VariantsCard({ def, props }: { def: ComponentDef; props: PlayProps }) {
  const { active } = useDesignSystem()
  const variants = useVariantList(def)
  const Preview = def.Preview
  const themes = useMemo(() => {
    const light = active.themes.find((t) => t.mode === 'light'), dark = active.themes.find((t) => t.mode === 'dark')
    return [light, dark].filter((t): t is NonNullable<typeof t> => !!t)
  }, [active.themes])

  return (
    <Card title="Variants" description={variants.length > 1 ? `${variants.length} variants in every theme the system defines.` : 'Default rendering in every theme the system defines.'} padded={false}>
      <div className={cx('grid grid-cols-1', themes.length > 1 && 'xl:grid-cols-2')}>
        {themes.map((theme, i) => (
          <div key={theme.id} className={cx('min-w-0', i > 0 && 'border-t border-line xl:border-l xl:border-t-0')}>
            <div className="border-b border-line px-5 py-2"><Caption>{theme.name}</Caption></div>
            <DsPreview ds={active} theme={theme} pinned className="scrollbar-thin flex flex-wrap items-end gap-x-6 gap-y-5 overflow-x-auto p-5">
              {variants.map((v) => (
                <div key={v.value} className="flex min-w-0 max-w-full flex-col gap-2">
                  <Preview props={withVariant(def, props, v.value)} set={noop} ds={active} />
                  <span className="text-[11px] font-medium" style={{ color: 'var(--ds-color-text-tertiary)' }}>{v.label}</span>
                </div>
              ))}
            </DsPreview>
          </div>
        ))}
      </div>
    </Card>
  )
}

export function SizesCard({ def, props }: { def: ComponentDef; props: PlayProps }) {
  const { active } = useDesignSystem()
  const Preview = def.Preview
  if (!def.sizes) return null
  return (
    <Card title="Sizes" description={`Heights follow the ${active.input.density} density scale (${DENSITY_SCALE[active.input.density].controlHeight.md}px at MD).`} padded={false}>
      <DsPreview ds={active} className="flex flex-wrap items-end gap-8 p-5">
        {def.sizes.map((s) => (
          <div key={s.value} className="flex flex-col gap-2">
            <Preview props={{ ...props, state: 'default', size: s.value }} set={noop} ds={active} />
            <span className="text-[11px] font-medium" style={{ color: 'var(--ds-color-text-tertiary)' }}>{s.label} · {s.metric(active.input.density)}</span>
          </div>
        ))}
      </DsPreview>
    </Card>
  )
}

export function StatesCard({ def, props }: { def: ComponentDef; props: PlayProps }) {
  const { active } = useDesignSystem()
  const variants = useVariantList(def)
  const Preview = def.Preview
  if (def.states.length === 0) return null
  return (
    <Card title="States" description="Each state forced with its is-* class so hover, focus and active can be reviewed without interacting." padded={false}>
      <div className="scrollbar-thin overflow-x-auto">
        <DsPreview ds={active} className="min-w-max p-5">
          <table className="border-separate border-spacing-0">
            <thead>
              <tr>
                <th scope="col" className="pb-3 pr-6 text-left"><Caption muted>Variant</Caption></th>
                {def.states.map((s) => <th key={s} scope="col" className="pb-3 pr-8 text-left"><Caption>{STATE_LABELS[s]}</Caption></th>)}
              </tr>
            </thead>
            <tbody>
              {variants.map((v) => (
                <tr key={v.value}>
                  <th scope="row" className="py-3 pr-6 text-left align-middle"><Caption>{v.label}</Caption></th>
                  {def.states.map((s) => (
                    <td key={s} className="py-3 pr-8 align-middle">
                      <Preview props={withVariant(def, props, v.value, { state: s })} set={noop} ds={active} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </DsPreview>
      </div>
    </Card>
  )
}
