import { useState } from 'react'
import { Download, Trash2 } from 'lucide-react'
import { Button, Card, ConfirmDialog } from '../../components/common'
import { useToast } from '../../hooks/useToast'
import { downloadText } from '../../utils/download'
import { logActivity } from '../../workspace/activity'
import { PRE_UPGRADE_KEY, RECOVERY_KEY, formatBytes, readText, removeKey } from '../../workspace/storage'
import { DATA_HREF, formatDateTime } from './backupActions'
import { SettingRow } from './SettingRow'

interface CopyInfo { savedAt: string | null; bytes: number }

interface CopyKind {
  key: string
  id: string
  label: string
  about: string
  filename: string
  activity: string
  removeLabel: string
  confirmTitle: string
  confirmBody: string
}

const KINDS: CopyKind[] = [
  {
    key: PRE_UPGRADE_KEY,
    id: 'set-copy-pre-upgrade',
    label: 'Copy of your projects from before the last upgrade',
    about: 'Raw data kept in case the upgrade went wrong. It is not a backup file and cannot be imported here.',
    filename: 'design-system-generator-pre-upgrade-copy',
    activity: 'Downloaded the pre-upgrade copy',
    removeLabel: 'Delete',
    confirmTitle: 'Delete the pre-upgrade copy?',
    confirmBody: 'The copy of your projects from before the last upgrade is removed from this browser. Your current projects are not affected. Download it first if you may still need it.',
  },
  {
    key: RECOVERY_KEY,
    id: 'set-copy-recovery',
    label: 'Data that could not be read was set aside',
    about: 'The original text of saved data the app could not read. It is not a backup file and cannot be imported here.',
    filename: 'design-system-generator-unreadable-data',
    activity: 'Downloaded the data that was set aside',
    removeLabel: 'Discard',
    confirmTitle: 'Discard the data that was set aside?',
    confirmBody: 'The unreadable data is removed from this browser for good. Your current projects are not affected. Download it first if you want to try to recover something from it.',
  },
]

function inspect(key: string): CopyInfo | null {
  const raw = readText(key)
  if (raw === null) return null
  let savedAt: string | null = null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object') {
      const at = (parsed as { savedAt?: unknown }).savedAt
      if (typeof at === 'string') savedAt = at
    }
  } catch { /* the copy is still downloadable as text */ }
  return { savedAt, bytes: (key.length + raw.length) * 2 }
}

const inspectAll = () => KINDS.map((kind) => ({ kind, info: inspect(kind.key) }))

/** Copies the app set aside on its own. The card is not rendered when there are none. */
export function SafetyCopiesCard({ onChange }: { onChange: () => void }) {
  const { toast } = useToast()
  const [copies, setCopies] = useState(inspectAll)
  const [removing, setRemoving] = useState<CopyKind | null>(null)
  const present = copies.filter((c) => c.info !== null)

  const refresh = () => { setCopies(inspectAll()); onChange() }

  const download = (kind: CopyKind) => {
    const raw = readText(kind.key)
    if (raw === null) {
      refresh()
      toast({ title: 'This copy is no longer stored', variant: 'error' })
      return
    }
    const filename = `${kind.filename}-${new Date().toISOString().slice(0, 10)}.json`
    downloadText(filename, raw, 'application/json', { log: false })
    logActivity({ kind: 'backup', title: kind.activity, href: DATA_HREF })
    toast({ title: `Downloaded ${filename}` })
  }

  const remove = () => {
    if (removing) removeKey(removing.key)
    setRemoving(null)
    refresh()
  }

  return (
    <>
      {present.length > 0 && (
        <Card title="Safety copies" description="Kept by the app in this browser. They are not included in backups." padded={false}>
          {present.map(({ kind, info }) => {
            const saved = formatDateTime(info?.savedAt)
            return (
              <SettingRow
                key={kind.key}
                id={kind.id}
                label={kind.label}
                description={kind.about}
                note={<span className="tabular">{saved ? `Saved ${saved} · ` : ''}{formatBytes(info?.bytes ?? 0)}</span>}
              >
                <Button icon={<Download size={14} aria-hidden />} onClick={() => download(kind)} aria-describedby={`${kind.id}-label`}>Download</Button>
                <Button icon={<Trash2 size={14} aria-hidden />} onClick={() => setRemoving(kind)} aria-describedby={`${kind.id}-label`}>{kind.removeLabel}</Button>
              </SettingRow>
            )
          })}
        </Card>
      )}

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        tone="danger"
        title={removing?.confirmTitle ?? ''}
        description={removing?.confirmBody ?? ''}
        confirmLabel={removing?.removeLabel ?? 'Delete'}
        onConfirm={remove}
      />
    </>
  )
}
