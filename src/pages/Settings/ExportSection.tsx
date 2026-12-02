import { Card, Input, SegmentedControl, Switch } from '../../components/common'
import { sanitizeClassPrefix, usePrefs, type DefaultExportFormat, type Prefs } from '../../workspace/prefs'
import { CONTROL_WIDTH, ChoiceSelect } from './controls'
import { descriptionId } from './ids'
import { Sample, SettingRow } from './SettingRow'
import { useCommitField } from './useCommitField'
import { useSavePref, type SavePref } from './useSavePref'

const FORMAT_OPTIONS: { value: DefaultExportFormat; label: string }[] = [
  { value: 'bundle', label: 'Everything (all files)' },
  { value: 'css', label: 'CSS variables' },
  { value: 'json', label: 'Design tokens JSON' },
  { value: 'tailwind', label: 'Tailwind theme' },
  { value: 'markdown', label: 'Documentation' },
]

type Indent = Prefs['export']['jsonIndent']
const INDENT_OPTIONS: { value: `${Indent}`; label: string }[] = [
  { value: '2', label: '2 spaces' },
  { value: '4', label: '4 spaces' },
  { value: 'tab', label: 'Tabs' },
]
const toIndent = (value: `${Indent}`): Indent => (value === 'tab' ? 'tab' : value === '4' ? 4 : 2)
const fromIndent = (value: Indent): `${Indent}` => (value === 'tab' ? 'tab' : value === 4 ? '4' : '2')

/** The prefix is stored when the field loses focus; the example follows what is typed, already cleaned */
function UtilityPrefixRow({ stored, save }: { stored: string; save: SavePref }) {
  const field = useCommitField(stored, (typed) => {
    const next = sanitizeClassPrefix(typed)
    if (next !== stored) save('export', { utilityPrefix: next })
    return next
  })
  const cleaned = sanitizeClassPrefix(field.draft)
  return (
    <SettingRow
      id="set-utility-prefix"
      label="Utility class prefix"
      labelFor="set-utility-prefix"
      description="Prefix for the typography utility classes in tokens.css. Useful when the class names collide with a CSS framework. It is added exactly as written, so end it with a hyphen."
      note={
        <>
          {cleaned
            ? <><Sample>.text-h1</Sample> becomes <Sample>{`.${cleaned}text-h1`}</Sample></>
            : <>No prefix: <Sample>.text-h1</Sample></>}
          {cleaned !== field.draft && <span className="mt-1 block">Only lowercase letters, digits and hyphens are kept, starting with a letter, up to 16 characters.</span>}
        </>
      }
    >
      <Input
        id="set-utility-prefix"
        {...field.inputProps}
        className={CONTROL_WIDTH}
        mono
        placeholder="ds-"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-describedby={descriptionId('set-utility-prefix')}
      />
    </SettingRow>
  )
}

export function ExportSection() {
  const prefs = usePrefs()
  const save = useSavePref()
  const ex = prefs.export

  return (
    <>
      <Card title="Default export" padded={false}>
        <SettingRow id="set-export-format" label="Default format" labelFor="set-export-format" description="Used by the first action in the Export menu and by Export on project cards.">
          <ChoiceSelect id="set-export-format" value={ex.defaultFormat} options={FORMAT_OPTIONS} onChange={(defaultFormat) => save('export', { defaultFormat })} describedBy={descriptionId('set-export-format')} />
        </SettingRow>
      </Card>

      <Card title="CSS" padded={false}>
        <SettingRow id="set-utilities" label="Typography utility classes" labelFor="set-utilities" description="Include typography utility classes in tokens.css by default.">
          <Switch id="set-utilities" checked={ex.utilities} onChange={(utilities) => save('export', { utilities })} />
        </SettingRow>
        <UtilityPrefixRow stored={ex.utilityPrefix} save={save} />
      </Card>

      <Card title="JSON" padded={false}>
        <SettingRow id="set-json-format" label="JSON format" description="The JSON format the JSON Export page opens on and the default format downloads.">
          <SegmentedControl ariaLabel="JSON format" value={ex.jsonFormat} onChange={(jsonFormat) => save('export', { jsonFormat })} options={[{ value: 'w3c', label: 'W3C design tokens' }, { value: 'app', label: 'App format' }]} />
        </SettingRow>
        <SettingRow id="set-json-indent" label="Indentation" description="Indentation of the exported JSON files.">
          <SegmentedControl ariaLabel="Indentation" value={fromIndent(ex.jsonIndent)} onChange={(value) => save('export', { jsonIndent: toIndent(value) })} options={INDENT_OPTIONS} />
        </SettingRow>
      </Card>

      <Card title="Downloads" padded={false}>
        <SettingRow id="set-file-prefix" label="System name in file names" labelFor="set-file-prefix" description="Prefix downloaded files with the system name, e.g. acme-tokens.css.">
          <Switch id="set-file-prefix" checked={ex.filePrefix} onChange={(filePrefix) => save('export', { filePrefix })} />
        </SettingRow>
        <SettingRow id="set-log-exports" label="Log exports" labelFor="set-log-exports" description="Record downloads in the activity timeline.">
          <Switch id="set-log-exports" checked={ex.logExports} onChange={(logExports) => save('export', { logExports })} />
        </SettingRow>
      </Card>
    </>
  )
}
