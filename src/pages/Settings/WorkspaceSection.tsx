import { useState } from 'react'
import { ArrowRight, RotateCcw, Trash2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { Button, Card, ConfirmDialog, SegmentedControl, Switch } from '../../components/common'
import { useToast } from '../../hooks/useToast'
import { MAX_EVENTS, activityLog, useActivity } from '../../workspace/activity'
import { prefsStore, usePrefs, type Prefs, type ProjectOpenView, type ProjectSort } from '../../workspace/prefs'
import { ChoiceSelect } from './controls'
import { descriptionId } from './ids'
import { SettingRow } from './SettingRow'
import { useSavePref } from './useSavePref'

const SORT_OPTIONS: { value: ProjectSort; label: string }[] = [
  { value: 'opened', label: 'Last opened' },
  { value: 'modified', label: 'Last modified' },
  { value: 'created', label: 'Date created' },
  { value: 'name', label: 'Name' },
]

const OPEN_VIEW_OPTIONS: { value: ProjectOpenView; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'colors', label: 'Colours' },
  { value: 'tokens', label: 'Token Explorer' },
  { value: 'components', label: 'Components' },
  { value: 'themes', label: 'Themes' },
]

const RECENT_OPTIONS: { value: Prefs['workspace']['recentCount']; label: string }[] = [
  { value: 3, label: '3 projects' },
  { value: 4, label: '4 projects' },
  { value: 6, label: '6 projects' },
  { value: 8, label: '8 projects' },
]

export function WorkspaceSection({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const prefs = usePrefs()
  const save = useSavePref()
  const events = useActivity()
  const { toast } = useToast()
  const [confirm, setConfirm] = useState<'activity' | 'reset' | null>(null)
  const ws = prefs.workspace
  const count = events.length

  const clearActivity = () => {
    activityLog.clear()
    setConfirm(null)
  }

  const resetSettings = () => {
    const stored = prefsStore.reset()
    setConfirm(null)
    toast(stored
      ? { title: 'Settings reset to defaults' }
      : { title: 'Settings reset, but not saved', description: 'The browser did not store the change. The defaults apply until this tab is closed.', variant: 'error', duration: 6000 })
  }

  return (
    <>
      <Card title="Projects on Home" padded={false}>
        <SettingRow id="set-ws-view" label="Layout" description="How projects are listed on Home.">
          <SegmentedControl ariaLabel="Layout of projects on Home" value={ws.view} onChange={(view) => save('workspace', { view })} options={[{ value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' }]} />
        </SettingRow>
        <SettingRow id="set-ws-sort" label="Sort by" labelFor="set-ws-sort" description="The order projects are listed in on Home.">
          <ChoiceSelect id="set-ws-sort" value={ws.sort} options={SORT_OPTIONS} onChange={(sort) => save('workspace', { sort })} describedBy={descriptionId('set-ws-sort')} />
        </SettingRow>
        <SettingRow id="set-ws-open" label="Open projects on" labelFor="set-ws-open" description="The page a project opens on.">
          <ChoiceSelect id="set-ws-open" value={ws.openView} options={OPEN_VIEW_OPTIONS} onChange={(openView) => save('workspace', { openView })} describedBy={descriptionId('set-ws-open')} />
        </SettingRow>
        <SettingRow id="set-ws-recent" label="Show recent projects" labelFor="set-ws-recent" description="Recently opened projects on Home.">
          <Switch id="set-ws-recent" checked={ws.showRecent} onChange={(showRecent) => save('workspace', { showRecent })} />
        </SettingRow>
        <SettingRow
          id="set-ws-recent-count"
          label="Number of recent projects"
          labelFor="set-ws-recent-count"
          description={ws.showRecent ? 'How many recently opened projects Home shows.' : 'Not used while recent projects are hidden. Turn on Show recent projects to change it.'}
        >
          <ChoiceSelect id="set-ws-recent-count" value={ws.recentCount} options={RECENT_OPTIONS} onChange={(recentCount) => save('workspace', { recentCount })} disabled={!ws.showRecent} describedBy={descriptionId('set-ws-recent-count')} />
        </SettingRow>
      </Card>

      <Card title="Activity" padded={false}>
        <SettingRow
          id="set-activity"
          label="Activity timeline"
          description={`A record of what was created, changed, imported and exported. The latest ${MAX_EVENTS} events are kept.`}
          note={<span className="tabular">{count === 0 ? 'No events recorded.' : `${count.toLocaleString()} event${count === 1 ? '' : 's'} recorded.`}</span>}
        >
          <Button variant="ghost" iconRight={<ArrowRight size={14} aria-hidden />} onClick={() => onNavigate('activity')}>View timeline</Button>
          <Button icon={<Trash2 size={14} aria-hidden />} onClick={() => setConfirm('activity')} disabled={count === 0}>Clear activity timeline</Button>
        </SettingRow>
      </Card>

      <Card title="Reset" padded={false}>
        <SettingRow id="set-reset" label="All settings" description="Returns every setting in General, Design system, Export and Workspace to its default. Projects, version history, components, activity, your profile and the onboarding state are kept.">
          <Button icon={<RotateCcw size={14} aria-hidden />} onClick={() => setConfirm('reset')}>Reset all settings to defaults</Button>
        </SettingRow>
      </Card>

      <ConfirmDialog
        open={confirm === 'activity'}
        onClose={() => setConfirm(null)}
        tone="danger"
        title="Clear the activity timeline?"
        description={`This removes ${count === 1 ? 'the 1 recorded event' : `all ${count.toLocaleString()} recorded events`} from this browser. Projects and their version history are not affected. This cannot be undone.`}
        confirmLabel="Clear timeline"
        onConfirm={clearActivity}
      />
      <ConfirmDialog
        open={confirm === 'reset'}
        onClose={() => setConfirm(null)}
        title="Reset all settings to defaults?"
        description="Every setting in General, Design system, Export and Workspace returns to its default. Projects, version history, components, activity, your profile and the onboarding state are kept."
        confirmLabel="Reset settings"
        onConfirm={resetSettings}
      />
    </>
  )
}
