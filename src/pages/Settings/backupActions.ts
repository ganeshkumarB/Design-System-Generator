import { useCallback } from 'react'
import { useDesignSystem } from '../../store/designSystemStore'
import { downloadText } from '../../utils/download'
import { logActivity } from '../../workspace/activity'
import { backupFilename, createBackup, systemsInBackup } from '../../workspace/backup'

export const DATA_HREF = '#/settings?s=data'

export const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

export type BackupDownload =
  | { ok: true; filename: string; projects: number; saved: boolean }
  | { ok: false; message: string }

/**
 * Download a backup of the workspace as it is now. Pending changes are flushed
 * to storage first, because the backup is read from storage. With `strict`, a
 * failed flush stops the download: a backup taken before a destructive action
 * must not silently miss the latest edits.
 */
export function useBackupDownload() {
  const { saveNow } = useDesignSystem()
  return useCallback((strict: boolean): BackupDownload => {
    const saved = saveNow()
    if (!saved && strict) return { ok: false, message: 'The latest changes could not be saved to browser storage, so a backup would be incomplete.' }
    try {
      const file = createBackup()
      const filename = backupFilename()
      downloadText(filename, JSON.stringify(file, null, 2), 'application/json', { log: false })
      const projects = systemsInBackup(file).length
      logActivity({ kind: 'backup', title: 'Downloaded a workspace backup', detail: plural(projects, 'project'), href: DATA_HREF })
      return { ok: true, filename, projects, saved }
    } catch {
      return { ok: false, message: 'The backup file could not be created.' }
    }
  }, [saveNow])
}

/** A page reload right after starting a download can cancel it, so destructive flows wait briefly first */
export const downloadSettled = () => new Promise<void>((resolve) => { setTimeout(resolve, 800) })

export function formatDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}
