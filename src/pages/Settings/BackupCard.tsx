import { useRef, useState } from 'react'
import { Download, FileUp, TriangleAlert } from 'lucide-react'
import { Button, Card } from '../../components/common'
import { useToast } from '../../hooks/useToast'
import { parseBackup } from '../../workspace/backup'
import { plural, useBackupDownload } from './backupActions'
import { RestoreDialog, type ParsedBackup } from './RestoreDialog'
import { SettingRow } from './SettingRow'

export function BackupCard() {
  const { toast } = useToast()
  const downloadBackup = useBackupDownload()
  const fileRef = useRef<HTMLInputElement>(null)
  const [parsed, setParsed] = useState<ParsedBackup | null>(null)
  const [importError, setImportError] = useState<string | null>(null)

  const download = () => {
    const result = downloadBackup(false)
    if (!result.ok) {
      toast({ title: 'The backup was not downloaded', description: result.message, variant: 'error', duration: 6000 })
      return
    }
    toast(result.saved
      ? { title: 'Backup downloaded', description: `${result.filename} · ${plural(result.projects, 'project')}` }
      : { title: 'Backup downloaded without the latest changes', description: 'Recent edits could not be saved to browser storage, so they are not in the file.', variant: 'error', duration: 7000 })
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setImportError(null)
    let text: string
    try {
      text = await file.text()
    } catch {
      setImportError(`${file.name} could not be read.`)
      return
    }
    const result = parseBackup(text)
    if (!result.ok) { setImportError(result.error); return }
    setParsed({ fileName: file.name, file: result.file, summary: result.summary, warnings: result.warnings })
  }

  return (
    <>
      <Card title="Backup and restore" padded={false}>
        <SettingRow
          id="set-backup-download"
          label="Download backup"
          description="One JSON file with your projects, version history, custom components, templates, settings, profile and activity. Reference analyses are not included."
        >
          <Button variant="primary" icon={<Download size={14} aria-hidden />} onClick={download}>Download backup</Button>
        </SettingRow>
        <SettingRow
          id="set-backup-import"
          label="Import backup"
          description="Choose a backup file to see what it contains. Nothing changes until you decide what to do with it."
        >
          <div className="flex min-w-0 flex-col items-start gap-1.5 @xl:max-w-[300px] @xl:items-end">
            <Button icon={<FileUp size={14} aria-hidden />} onClick={() => fileRef.current?.click()}>Choose backup file</Button>
            {/* The button above is the control; the native input stays out of the tab order and the accessibility tree */}
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              tabIndex={-1}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                void onFile(file)
              }}
            />
            {importError && (
              <p role="alert" className="flex items-start gap-1.5 text-[12.5px] leading-[1.45] text-red-700 @xl:text-right">
                <TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />
                <span className="min-w-0 break-words">{importError}</span>
              </p>
            )}
          </div>
        </SettingRow>
      </Card>

      <RestoreDialog parsed={parsed} onClose={() => setParsed(null)} />
    </>
  )
}
