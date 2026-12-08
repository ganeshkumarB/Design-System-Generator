import { RotateCcw } from 'lucide-react'
import { Button, Card, SegmentedControl } from '../../components/common'
import { useProfile, type Profile } from '../../hooks/useProfile'
import { useToast } from '../../hooks/useToast'
import { requestOnboarding } from '../../workspace/onboardingControl'
import { usePrefs, type LandingPage, type Prefs } from '../../workspace/prefs'
import { ChoiceSelect, CommitInput } from './controls'
import { descriptionId } from './ids'
import { SettingRow } from './SettingRow'
import { useSavePref } from './useSavePref'

/** Same fallbacks as the profile dialog in the sidebar */
const PROFILE_FALLBACK: Profile = { name: 'Designer', role: 'Product design' }

const LANDING_OPTIONS: { value: LandingPage; label: string }[] = [
  { value: 'home', label: 'Home' },
  { value: 'generate', label: 'Generate' },
  { value: 'overview', label: 'Overview of the active project' },
  { value: 'last', label: 'Last page visited' },
]

function formatDate(iso: string): string | null {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(undefined, { dateStyle: 'medium' })
}

function onboardingStatus(onboarding: Prefs['onboarding']): string | null {
  const on = onboarding.completedAt ? formatDate(onboarding.completedAt) : null
  if (onboarding.skipped) return on ? `Skipped on ${on}.` : 'Skipped.'
  if (onboarding.completedAt) return on ? `Completed on ${on}.` : 'Completed.'
  return null
}

export function GeneralSection() {
  const prefs = usePrefs()
  const save = useSavePref()
  const { profile, setProfile } = useProfile()
  const { toast } = useToast()

  const commitProfile = (field: keyof Profile, typed: string): string => {
    const next = typed.trim() || PROFILE_FALLBACK[field]
    if (next === profile[field]) return next
    try {
      setProfile({ ...profile, [field]: next })
    } catch {
      toast({ title: 'The profile could not be saved', description: 'Browser storage is full or unavailable. Check storage under Settings, Data.', variant: 'error', duration: 6000 })
    }
    return next
  }

  const status = onboardingStatus(prefs.onboarding)

  return (
    <>
      <Card title="Profile" description="Shown in the sidebar. Stored only in this browser. An empty field goes back to its default." padded={false}>
        <SettingRow id="set-profile-name" label="Name" labelFor="set-profile-name">
          <CommitInput id="set-profile-name" value={profile.name} onCommit={(v) => commitProfile('name', v)} autoComplete="name" maxLength={60} />
        </SettingRow>
        <SettingRow id="set-profile-role" label="Role" labelFor="set-profile-role">
          <CommitInput id="set-profile-role" value={profile.role} onCommit={(v) => commitProfile('role', v)} autoComplete="organization-title" maxLength={60} />
        </SettingRow>
      </Card>

      <Card title="Startup and interface" padded={false}>
        <SettingRow id="set-landing" label="Start page" labelFor="set-landing" description="The page the app opens on.">
          <ChoiceSelect id="set-landing" value={prefs.general.landing} options={LANDING_OPTIONS} onChange={(landing) => save('general', { landing })} describedBy={descriptionId('set-landing')} />
        </SettingRow>
        <SettingRow id="set-appearance" label="Appearance" description="Light or dark for this app. System follows your device. Previews of your design systems keep their own theme.">
          <SegmentedControl ariaLabel="Appearance" value={prefs.general.appearance} onChange={(appearance) => save('general', { appearance })} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </SettingRow>
        <SettingRow id="set-default-theme" label="Theme for new systems" description="The theme newly created systems open in when both are generated.">
          <SegmentedControl ariaLabel="Theme for new systems" value={prefs.general.defaultTheme} onChange={(defaultTheme) => save('general', { defaultTheme })} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </SettingRow>
        <SettingRow id="set-app-density" label="Interface density" description="Tightens spacing across the app's own interface. Previews of your design systems are not affected.">
          <SegmentedControl ariaLabel="Interface density" value={prefs.general.density} onChange={(density) => save('general', { density })} options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }]} />
        </SettingRow>
        <SettingRow id="set-motion" label="Motion" description="Reduce turns off the app's transitions and animations even when the operating system allows them.">
          <SegmentedControl ariaLabel="Motion" value={prefs.general.motion} onChange={(motion) => save('general', { motion })} options={[{ value: 'system', label: 'Follow system' }, { value: 'reduce', label: 'Reduce' }]} />
        </SettingRow>
      </Card>

      <Card title="Onboarding" padded={false}>
        <SettingRow id="set-onboarding" label="Onboarding" description="Opens the onboarding flow again." note={status}>
          <Button icon={<RotateCcw size={14} aria-hidden />} onClick={requestOnboarding}>Restart onboarding</Button>
        </SettingRow>
      </Card>
    </>
  )
}
