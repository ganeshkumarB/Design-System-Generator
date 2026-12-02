import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Badge, Button, Dialog, KeyValue } from '../../components/common'
import { migrateSystem } from '../../engine/generator'
import { useToast } from '../../hooks/useToast'
import { useDesignSystem } from '../../store/designSystemStore'
import type { DesignSystem } from '../../types/designSystem'
import { restoreBackup, systemsInBackup, type BackupFile, type BackupSummary } from '../../workspace/backup'
import { formatBytes } from '../../workspace/storage'
import { downloadSettled, formatDateTime, plural, useBackupDownload } from './backupActions'
import { rememberRestore } from './restoreNotice'

export interface ParsedBackup { fileName: string; file: BackupFile; summary: BackupSummary; warnings: string[] }

type Step = 'summary' | 'confirm'

/**
 * Review a backup file, then either add the projects that are missing here
 * (nothing else changes) or replace everything, which asks a second time and
 * offers a backup of the current data first.
 */
export function RestoreDialog({ parsed, onClose }: { parsed: ParsedBackup | null; onClose: () => void }) {
  const { systems, addSystem } = useDesignSystem()
  const { toast } = useToast()
  const downloadBackup = useBackupDownload()
  const [step, setStep] = useState<Step>('summary')
  const [backupFirst, setBackupFirst] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const warningRef = useRef<HTMLParagraphElement>(null)
  const replaceRef = useRef<HTMLButtonElement>(null)
  const lastStep = useRef<Step>('summary')

  const existingIds = useMemo(() => new Set(systems.map((s) => s.id)), [systems])
  const missing = useMemo(() => {
    if (!parsed) return []
    const seen = new Set<string>()
    const out: DesignSystem[] = []
    for (const system of systemsInBackup(parsed.file)) {
      if (existingIds.has(system.id) || seen.has(system.id)) continue
      seen.add(system.id)
      out.push(system)
    }
    return out
  }, [parsed, existingIds])

  // The footer buttons are swapped between steps, so focus is placed by hand: on the warning when it appears, back on its trigger when it goes
  useEffect(() => {
    if (step === lastStep.current) return
    lastStep.current = step
    if (step === 'confirm') warningRef.current?.focus()
    else replaceRef.current?.focus()
  }, [step])

  const close = () => {
    if (busy) return
    setStep('summary')
    setBackupFirst(true)
    setError(null)
    onClose()
  }

  const addMissing = () => {
    if (!parsed) return
    let added = 0
    let unreadable = 0
    for (const system of missing) {
      try { addSystem(migrateSystem(system), false, 'Restored from a backup'); added++ } catch { unreadable++ }
    }
    const skipped = parsed.summary.projects.length - missing.length
    toast({
      title: added ? `Added ${plural(added, 'project')} from the backup` : 'No projects were added',
      description: [
        skipped ? `${plural(skipped, 'project')} already ${skipped === 1 ? 'exists' : 'exist'} here and ${skipped === 1 ? 'was' : 'were'} skipped.` : null,
        unreadable ? `${plural(unreadable, 'project')} could not be read.` : null,
        'Nothing else was changed.',
      ].filter(Boolean).join(' '),
      variant: added ? 'success' : 'error',
      duration: 7000,
    })
    close()
  }

  const replaceEverything = async () => {
    if (!parsed || busy) return
    setError(null)
    let downloaded = false
    if (backupFirst) {
      const backup = downloadBackup(true)
      if (!backup.ok) { setError(`${backup.message} Nothing was replaced. Clear the checkbox to continue without a backup.`); return }
      downloaded = true
    }
    setBusy(true)
    if (downloaded) await downloadSettled()
    const result = restoreBackup(parsed.file)
    if (!result.ok) {
      setBusy(false)
      setError(`The backup was not restored. ${result.message} Your previous data was put back.`)
      return
    }
    rememberRestore(parsed.summary.projects.length)
    window.location.reload()
  }

  const confirming = step === 'confirm'

  return (
    <Dialog
      open={parsed !== null}
      onClose={close}
      width="md"
      tone={confirming ? 'danger' : 'default'}
      title={confirming ? 'Replace everything in this browser?' : 'Import backup'}
      description={confirming ? undefined : parsed ? <>Review <span className="break-all font-mono text-[12px]">{parsed.fileName}</span>, then choose what to do with it. Nothing has changed yet.</> : undefined}
      footer={parsed && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {confirming ? (
            <>
              <Button variant="secondary" onClick={() => { setError(null); setStep('summary') }} disabled={busy}>Back</Button>
              <Button variant="danger" onClick={() => { void replaceEverything() }} loading={busy}>Replace everything</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={close}>Cancel</Button>
              <Button ref={replaceRef} variant="secondary" onClick={() => setStep('confirm')}>Replace everything…</Button>
              <Button variant="primary" onClick={addMissing} disabled={missing.length === 0}>{missing.length === 0 ? 'Add missing projects' : `Add ${plural(missing.length, 'missing project')}`}</Button>
            </>
          )}
        </div>
      )}
    >
      {parsed && (confirming
        ? <ReplaceConfirm parsed={parsed} currentProjects={systems.length} backupFirst={backupFirst} onBackupFirst={setBackupFirst} busy={busy} error={error} warningRef={warningRef} />
        : <BackupReview parsed={parsed} existingIds={existingIds} missingCount={missing.length} />)}
    </Dialog>
  )
}

function BackupReview({ parsed, existingIds, missingCount }: { parsed: ParsedBackup; existingIds: Set<string>; missingCount: number }) {
  const { summary, warnings } = parsed
  const total = summary.projects.length
  return (
    <div className="flex flex-col gap-4 pb-3 pt-1">
      <dl className="divide-y divide-line border-y border-line">
        <KeyValue label="Exported" value={formatDateTime(summary.exportedAt) ?? 'Date not recorded'} />
        <KeyValue label="Projects" value={total.toLocaleString()} mono />
        <KeyValue label="Saved versions" value={summary.versions.toLocaleString()} mono />
        <KeyValue label="Custom components" value={summary.components.toLocaleString()} mono />
        <KeyValue label="Size" value={formatBytes(summary.bytes)} mono />
      </dl>

      <section aria-labelledby="restore-projects-heading">
        <h3 id="restore-projects-heading" className="mb-1.5 text-[12.5px] font-semibold text-ink">Projects in this backup</h3>
        <ul className="scrollbar-thin max-h-[168px] divide-y divide-line overflow-y-auto rounded-control border border-line" tabIndex={total > 5 ? 0 : undefined} aria-label={total > 5 ? 'Projects in this backup' : undefined}>
          {summary.projects.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-1.5 text-[12.5px]">
              <span className="min-w-0 truncate text-ink">{p.name}{p.archived && <span className="text-ink-3"> (archived)</span>}</span>
              {existingIds.has(p.id) ? <Badge>Already here</Badge> : <Badge tone="info">Not in this browser</Badge>}
            </li>
          ))}
        </ul>
      </section>

      {warnings.length > 0 && (
        <section aria-labelledby="restore-warnings-heading" className="rounded-control border border-amber-200 bg-amber-50 px-3 py-2.5">
          <h3 id="restore-warnings-heading" className="flex items-center gap-1.5 text-[12.5px] font-semibold text-amber-900">
            <TriangleAlert size={14} aria-hidden className="shrink-0" />
            {warnings.length === 1 ? '1 warning' : `${warnings.length} warnings`}
          </h3>
          <ul className="mt-1 list-disc pl-5 text-[12.5px] leading-[1.5] text-amber-900">
            {warnings.map((w, i) => <li key={i} className="break-words">{w}</li>)}
          </ul>
        </section>
      )}

      <section aria-labelledby="restore-options-heading">
        <h3 id="restore-options-heading" className="mb-1.5 text-[12.5px] font-semibold text-ink">What you can do</h3>
        <dl className="flex flex-col gap-2 text-[12.5px] leading-[1.5]">
          <div>
            <dt className="font-medium text-ink">Add missing projects</dt>
            <dd className="text-ink-2">
              {missingCount === 0
                ? 'Every project in this backup is already in this browser, so there is nothing to add.'
                : `Adds the ${plural(missingCount, 'project')} that ${missingCount === 1 ? 'is' : 'are'} not in this browser. Projects you already have, and everything else, stay as they are.`}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-ink">Replace everything</dt>
            <dd className="text-ink-2">Replaces all data in this browser with the contents of this file. You are asked to confirm first.</dd>
          </div>
        </dl>
      </section>
    </div>
  )
}

function ReplaceConfirm({ parsed, currentProjects, backupFirst, onBackupFirst, busy, error, warningRef }: {
  parsed: ParsedBackup
  currentProjects: number
  backupFirst: boolean
  onBackupFirst: (v: boolean) => void
  busy: boolean
  error: string | null
  warningRef: RefObject<HTMLParagraphElement | null>
}) {
  const exported = formatDateTime(parsed.summary.exportedAt)
  return (
    <div className="flex flex-col gap-3 pb-3 pt-1 text-[13px] leading-[1.5] text-ink-2">
      <p ref={warningRef} tabIndex={-1} className="text-ink">
        All current projects, version history, custom components, templates, settings, your profile and the activity timeline in this browser will be replaced with the contents of this backup ({plural(parsed.summary.projects.length, 'project')}{exported ? `, exported ${exported}` : ''}).
      </p>
      <p>
        This browser currently holds {plural(currentProjects, 'project')}. Anything that is not in the backup will be gone, and this cannot be undone. The app reloads when the restore is finished.
      </p>
      <div className="flex items-start gap-2.5 rounded-control border border-line bg-slate-50 px-3 py-2.5">
        <input id="restore-backup-first" type="checkbox" checked={backupFirst} disabled={busy} onChange={(e) => onBackupFirst(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 rounded border-line-strong accent-accent-600 disabled:opacity-60" />
        <label htmlFor="restore-backup-first" className="text-[13px] text-ink">Download a backup of the current data first</label>
      </div>
      {error && (
        <p role="alert" className="flex items-start gap-1.5 text-[12.5px] text-red-700">
          <TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  )
}
