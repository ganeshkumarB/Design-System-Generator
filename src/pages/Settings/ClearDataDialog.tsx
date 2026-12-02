import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Button, Dialog, Field, Input } from '../../components/common'
import { clearLocalData } from '../../workspace/backup'
import { downloadSettled, useBackupDownload } from './backupActions'

const CONFIRM_WORD = 'DELETE'

const REMOVED = [
  'All projects and their version history',
  'Custom components and your templates',
  'Settings, your profile and the activity timeline',
  'Reference analyses',
  'Everything else this app keeps in this browser, including safety copies',
]

export function ClearDataDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const downloadBackup = useBackupDownload()
  const [typed, setTyped] = useState('')
  const [backupFirst, setBackupFirst] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ready = typed.trim() === CONFIRM_WORD

  const close = () => {
    if (busy) return
    setTyped('')
    setBackupFirst(true)
    setError(null)
    onClose()
  }

  const clear = async () => {
    if (!ready || busy) return
    setError(null)
    let downloaded = false
    if (backupFirst) {
      const backup = downloadBackup(true)
      if (!backup.ok) { setError(`${backup.message} Nothing was removed. Clear the checkbox to continue without a backup.`); return }
      downloaded = true
    }
    setBusy(true)
    if (downloaded) await downloadSettled()
    await clearLocalData()
    window.location.hash = '#/home'
    window.location.reload()
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      width="md"
      tone="danger"
      title="Clear all local data?"
      description="This permanently removes everything the app has stored in this browser. It cannot be undone."
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
          <Button variant="danger" type="submit" form="clear-data-form" disabled={!ready} loading={busy}>Clear local data</Button>
        </>
      }
    >
      <form id="clear-data-form" className="flex flex-col gap-4 pb-3 pt-1" onSubmit={(e) => { e.preventDefault(); void clear() }}>
        <div>
          <p id="clear-data-list" className="text-[13px] font-medium text-ink">What is removed</p>
          <ul aria-labelledby="clear-data-list" className="mt-1 list-disc pl-5 text-[13px] leading-[1.55] text-ink-2">
            {REMOVED.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <p className="mt-2 text-[12.5px] leading-[1.5] text-ink-3">The app then reloads and starts again as on first use.</p>
        </div>

        <div className="flex items-start gap-2.5 rounded-control border border-line bg-slate-50 px-3 py-2.5">
          <input id="clear-backup-first" type="checkbox" checked={backupFirst} disabled={busy} onChange={(e) => setBackupFirst(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 rounded border-line-strong accent-accent-600 disabled:opacity-60" />
          <label htmlFor="clear-backup-first" className="text-[13px] text-ink">
            Download a backup first
            <span className="block text-[12px] text-ink-3">Reference analyses are not part of backups and cannot be recovered.</span>
          </label>
        </div>

        <Field label={<>Type {CONFIRM_WORD} to confirm</>} htmlFor="clear-confirm-word">
          <Input id="clear-confirm-word" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy} mono autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
        </Field>

        {error && (
          <p role="alert" className="flex items-start gap-1.5 text-[12.5px] leading-[1.45] text-red-700">
            <TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />
            {error}
          </p>
        )}
      </form>
    </Dialog>
  )
}
