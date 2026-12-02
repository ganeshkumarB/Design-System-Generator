import { Card, SegmentedControl } from '../../components/common'
import { camelPath } from '../../engine/exportConfig'
import { DENSITIES, STYLES, TYPOGRAPHY_PREFS } from '../../engine/options'
import { generateRadius } from '../../engine/tokens'
import { usePrefs, type Prefs } from '../../workspace/prefs'
import { ChoiceSelect } from './controls'
import { descriptionId } from './ids'
import { Sample, SettingRow } from './SettingRow'
import { useSavePref } from './useSavePref'

const TYPOGRAPHY_OPTIONS = TYPOGRAPHY_PREFS.map((t) => ({ value: t.id, label: t.name }))
const DENSITY_OPTIONS = DENSITIES.map((d) => ({ value: d.id, label: d.name }))

/** The steps between "none" and "full" are what differ from style to style */
const radiusSteps = (style: (typeof STYLES)[number]['id']) =>
  `${generateRadius(style).filter((r) => r.value > 0 && r.value < 9999).map((r) => r.value).join(' / ')} px`

const RADIUS_OPTIONS: { value: Prefs['designSystem']['radius']; label: string }[] = [
  { value: 'style', label: 'Follow the chosen style' },
  ...STYLES.map((s) => ({ value: s.id, label: `${s.name} · ${radiusSteps(s.id)}` })),
]

const TOKEN_EXAMPLE = 'text.on-primary'

export function DesignSystemSection() {
  const prefs = usePrefs()
  const save = useSavePref()
  const ds = prefs.designSystem
  const typography = TYPOGRAPHY_PREFS.find((t) => t.id === ds.typography)
  const density = DENSITIES.find((d) => d.id === ds.density)

  return (
    <>
      <Card title="Defaults for new systems" description="Used when a system is generated. Changing a default does not alter the systems you already have." padded={false}>
        <SettingRow id="set-ds-typography" label="Typography" labelFor="set-ds-typography" description="Default font pairing when a system is generated." note={typography?.description}>
          <ChoiceSelect id="set-ds-typography" value={ds.typography} options={TYPOGRAPHY_OPTIONS} onChange={(value) => save('designSystem', { typography: value })} describedBy={descriptionId('set-ds-typography')} />
        </SettingRow>
        <SettingRow id="set-ds-density" label="Density" labelFor="set-ds-density" description="Default spacing and control sizes when a system is generated." note={density?.description}>
          <ChoiceSelect id="set-ds-density" value={ds.density} options={DENSITY_OPTIONS} onChange={(value) => save('designSystem', { density: value })} describedBy={descriptionId('set-ds-density')} />
        </SettingRow>
        <SettingRow id="set-ds-radius" label="Corner radius" labelFor="set-ds-radius" description="Overrides the radius scale when a system is generated or regenerated. Templates keep their own radius." note="Values are the small, medium, large and extra large steps.">
          <ChoiceSelect id="set-ds-radius" value={ds.radius} options={RADIUS_OPTIONS} onChange={(radius) => save('designSystem', { radius })} describedBy={descriptionId('set-ds-radius')} />
        </SettingRow>
      </Card>

      <Card title="Naming in exports" description="Applies to every export from now on, for all systems." padded={false}>
        <SettingRow
          id="set-token-case"
          label="Token key case"
          description="Naming of token keys and references in the developer JSON exports. CSS custom properties and the Figma token files always use kebab-case, so imports and sync keep matching."
          note={ds.tokenCase === 'camel'
            ? <><Sample>{TOKEN_EXAMPLE}</Sample> is exported as <Sample>{camelPath(TOKEN_EXAMPLE)}</Sample></>
            : <>Example: <Sample>{TOKEN_EXAMPLE}</Sample></>}
        >
          <SegmentedControl ariaLabel="Token key case" value={ds.tokenCase} onChange={(tokenCase) => save('designSystem', { tokenCase })} options={[{ value: 'kebab', label: 'kebab-case' }, { value: 'camel', label: 'camelCase' }]} />
        </SettingRow>
        <SettingRow
          id="set-component-file-case"
          label="Component file names"
          description="File names of React components exported from the Component Generator."
          note={<>Example: <Sample>{ds.componentFileCase === 'kebab' ? 'profile-card.tsx' : 'ProfileCard.tsx'}</Sample></>}
        >
          <SegmentedControl ariaLabel="Component file names" value={ds.componentFileCase} onChange={(componentFileCase) => save('designSystem', { componentFileCase })} options={[{ value: 'pascal', label: 'PascalCase' }, { value: 'kebab', label: 'kebab-case' }]} />
        </SettingRow>
      </Card>
    </>
  )
}
