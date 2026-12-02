import { useState } from 'react'
import { Trash2, TriangleAlert } from 'lucide-react'
import { Button, Card } from '../../components/common'
import { storageHealth, storageUsage, useStorageProblem, type StorageProblem } from '../../workspace/storage'
import { BackupCard } from './BackupCard'
import { formatDateTime } from './backupActions'
import { ClearDataDialog } from './ClearDataDialog'
import { SafetyCopiesCard } from './SafetyCopiesCard'
import { SettingRow } from './SettingRow'
import { StorageCard } from './StorageCard'

const PROBLEM_TITLES: Record<StorageProblem['reason'], string> = {
  quota: 'Browser storage is full',
  unavailable: 'Browser storage is not available',
  unknown: 'A save did not go through',
  corrupt: 'Some saved data could not be read',
  'newer-schema': 'This data comes from a newer version of the app',
}

function StorageProblemNotice({ problem }: { problem: StorageProblem }) {
  const at = formatDateTime(problem.at)
  return (
    <div role="status" className="flex flex-wrap items-start gap-3 rounded-card border border-amber-200 bg-amber-50 px-4 py-3">
      <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0 text-amber-800" />
      <div className="min-w-0 flex-1 basis-[240px]">
        <p className="text-[13px] font-semibold leading-5 text-amber-900">{PROBLEM_TITLES[problem.reason]}</p>
        <p className="mt-0.5 text-[12.5px] leading-[1.5] text-amber-900">{problem.message}</p>
        {at && <p className="mt-0.5 text-[12px] text-amber-900">Reported {at}.</p>}
      </div>
      <Button size="sm" onClick={() => storageHealth.dismiss()}>Dismiss</Button>
    </div>
  )
}

export function DataSection() {
  const problem = useStorageProblem()
  const [usage, setUsage] = useState(storageUsage)
  const [clearing, setClearing] = useState(false)
  const refresh = () => setUsage(storageUsage())

  return (
    <>
      {problem && <StorageProblemNotice problem={problem} />}

      <StorageCard rows={usage} onRefresh={refresh} />
      <BackupCard />
      <SafetyCopiesCard onChange={refresh} />

      <Card title="Clear local data" padded={false}>
        <SettingRow
          id="set-clear-data"
          label="Remove everything from this browser"
          description="Deletes all projects, version history, custom components, templates, settings, activity and reference analyses this app has stored here. You are asked to confirm, and can download a backup first."
        >
          <Button variant="danger" icon={<Trash2 size={14} aria-hidden />} onClick={() => setClearing(true)}>Clear local data</Button>
        </SettingRow>
      </Card>

      <ClearDataDialog open={clearing} onClose={() => setClearing(false)} />
    </>
  )
}
