import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Clock, Copy, Download, FileUp, History, Pencil, Plus, RotateCcw, Save, Trash2, Upload, X } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem } from '../../types/designSystem'
import { useDesignSystem, type Snapshot } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { exportSystemJson, parseSystemJson } from '../../engine/systemIO'
import { slugFilename } from '../../engine/exporters'
import { countTokens } from '../Export/exportHelpers'
import { Badge, Button, Card, ConfirmDialog, Dialog, EmptyState, Field, IconButton, Input, PageHeader, Textarea } from '../../components/common'
import { downloadText } from '../../utils/download'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { isArchived } from '../../workspace/projects'
import { cx, formatRelative } from '../../utils/format'

export default function SystemsPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { systems, active, setActive, unarchiveSystem, renameSystem, duplicateSystem, deleteSystem, createBlank, saveNow, saveState, lastSavedAt, versionsOf, saveVersion, restoreVersion, deleteVersion, importSystem } = useDesignSystem()
  const { toast } = useToast()
  const [selectedId, setSelectedId] = useState(active.id)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<DesignSystem | null>(null)
  const [restoring, setRestoring] = useState<Snapshot | null>(null)
  const [deletingSnap, setDeletingSnap] = useState<Snapshot | null>(null)
  const [saving, setSaving] = useState(false)
  // Home links here with ?import=1 to go straight to the import dialog
  const [importing, setImporting] = useState(() => readQueryParamOnce('import') === '1')

  const selected = systems.find((s) => s.id === selectedId) ?? active
  useEffect(() => { if (!systems.some((s) => s.id === selectedId)) setSelectedId(active.id) }, [systems, selectedId, active.id])
  const versions = useMemo(() => versionsOf(selected.id), [versionsOf, selected.id])

  const commitRename = () => { if (editingId) { renameSystem(editingId, draft); toast({ title: 'Renamed' }) } setEditingId(null) }
  const exportSystem = (s: DesignSystem) => { downloadText(slugFilename(s, 'system.json'), exportSystemJson(s), 'application/json'); toast({ title: `Downloaded ${slugFilename(s, 'system.json')}` }) }

  return (
    <>
      <PageHeader
        title="Systems"
        description="Every design system saved in this browser. Create, rename, duplicate, export or import systems, and keep timestamped versions you can roll back to."
        actions={
          <>
            <Button icon={<FileUp size={14} />} onClick={() => setImporting(true)}>Import JSON</Button>
            <Button icon={<Plus size={14} />} onClick={() => { createBlank(); toast({ title: 'Created a blank system' }) }}>Start from scratch</Button>
            <Button variant="primary" onClick={() => onNavigate('generate')}>Generate new</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card title={`${systems.length} system${systems.length === 1 ? '' : 's'}`} description={saveState === 'saved' && lastSavedAt ? `All changes saved locally ${formatRelative(lastSavedAt)}.` : saveState === 'dirty' ? 'Unsaved changes are written automatically within a second.' : 'Saved locally in this browser.'} actions={<Button size="sm" icon={<Save size={13} />} onClick={() => { saveNow(); toast({ title: 'Saved' }) }} disabled={saveState === 'saved'}>Save now</Button>} padded={false}>
          <ul>
            {systems.map((s) => {
              const isActive = s.id === active.id
              const isSel = s.id === selected.id
              const primary = s.colors.find((c) => c.role === 'primary')
              const n = versionsOf(s.id).length
              return (
                <li key={s.id} className={cx('flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0', isSel ? 'bg-accent-50/60' : 'hover:bg-slate-50/70')}>
                  <button type="button" onClick={() => setSelectedId(s.id)} className="flex shrink-0 -space-x-1 outline-none focus-visible:ring-2 focus-visible:ring-accent-500" aria-label={`Select ${s.name}`}>
                    {s.colors.slice(0, 4).map((c) => <span key={c.id} className="h-6 w-6 rounded-full border-2 border-surface" style={{ background: c.scale['500'] }} aria-hidden />)}
                  </button>
                  <div className="min-w-0 flex-1">
                    {editingId === s.id ? (
                      <form onSubmit={(e) => { e.preventDefault(); commitRename() }} className="flex items-center gap-1.5">
                        <Input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} inputSize="sm" aria-label="System name" onKeyDown={(e) => { if (e.key === 'Escape') setEditingId(null) }} />
                        <IconButton label="Save name" type="submit"><Check size={14} /></IconButton>
                        <IconButton label="Cancel" onClick={() => setEditingId(null)}><X size={14} /></IconButton>
                      </form>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setSelectedId(s.id)} className="truncate text-left text-[13.5px] font-medium text-ink hover:underline">{s.name}</button>
                          {isActive && <Badge tone="accent">Active</Badge>}
                          {isArchived(s) && <Badge tone="warning">Archived</Badge>}
                        </div>
                        <p className="truncate text-[12px] text-ink-3">{s.colors.length} families · {s.themes.length} themes · {countTokens(s).toLocaleString()} tokens · {primary?.base} · v{s.version} · updated {formatRelative(s.updatedAt)}{n ? ` · ${n} version${n === 1 ? '' : 's'}` : ''}</p>
                      </>
                    )}
                  </div>
                  {editingId !== s.id && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      {!isActive && !isArchived(s) && <Button size="xs" variant="secondary" onClick={() => { setActive(s.id); toast({ title: `Opened ${s.name}` }) }}>Open</Button>}
                      {isArchived(s) && <Button size="xs" variant="secondary" onClick={() => { unarchiveSystem(s.id); toast({ title: `Restored ${s.name} from the archive` }) }}>Restore</Button>}
                      <IconButton label={`Rename ${s.name}`} onClick={() => { setEditingId(s.id); setDraft(s.name) }}><Pencil size={14} /></IconButton>
                      <IconButton label={`Duplicate ${s.name}`} onClick={() => { duplicateSystem(s.id); toast({ title: `Duplicated ${s.name}` }) }}><Copy size={14} /></IconButton>
                      <IconButton label={`Export ${s.name} as JSON`} onClick={() => exportSystem(s)}><Download size={14} /></IconButton>
                      <IconButton label={`Delete ${s.name}`} onClick={() => setConfirmDelete(s)} className="hover:text-red-600"><Trash2 size={14} /></IconButton>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>

        <Card
          title={<span className="inline-flex items-center gap-1.5"><History size={14} aria-hidden />Versions · {selected.name}</span>}
          description={versions.length ? `${versions.length} snapshot${versions.length === 1 ? '' : 's'} stored locally (newest first, 25 kept per system).` : 'Snapshots are full copies you can roll back to.'}
          actions={<Button size="sm" variant="primary" icon={<Save size={13} />} onClick={() => setSaving(true)}>Save version</Button>}
          padded={false}
        >
          {versions.length === 0 ? (
            <div className="p-4"><EmptyState icon={<Clock size={16} />} title="No versions yet" description="Save a version before a big palette or typography change so you can compare and roll back." action={<Button size="sm" onClick={() => setSaving(true)}>Save version</Button>} /></div>
          ) : (
            <ul>
              {versions.map((v) => (
                <li key={v.id} className="flex items-start gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-[13px] font-medium text-ink"><span className="truncate">{v.label}</span>{v.auto && <Badge>auto</Badge>}</p>
                    <p className="text-[12px] text-ink-3"><time dateTime={v.at} title={new Date(v.at).toLocaleString()}>{formatRelative(v.at)}</time> · {countTokens(v.system).toLocaleString()} tokens · {v.system.themes.length} themes · v{v.system.version}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button size="xs" variant="secondary" icon={<RotateCcw size={12} />} onClick={() => setRestoring(v)}>Restore</Button>
                    <IconButton label="Download this version" onClick={() => { downloadText(slugFilename(v.system, `system-${v.at.slice(0, 19).replace(/[:T]/g, '-')}.json`), exportSystemJson(v.system), 'application/json'); toast({ title: 'Downloaded version' }) }}><Download size={13} /></IconButton>
                    <IconButton label="Delete this version" onClick={() => setDeletingSnap(v)} className="hover:text-red-600"><Trash2 size={13} /></IconButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <SaveVersionDialog open={saving} onClose={() => setSaving(false)} systemName={selected.name} onSave={(label) => { saveVersion(selected.id, label); setSaving(false); toast({ title: 'Version saved', description: label || undefined }) }} />
      <ImportDialog open={importing} onClose={() => setImporting(false)} existingIds={systems.map((s) => s.id)} onImport={(ds, warnings) => { importSystem(ds); setImporting(false); setSelectedId(ds.id); toast({ title: `Imported ${ds.name}`, description: warnings[0] }) }} />
      <ConfirmDialog open={!!confirmDelete} onClose={() => setConfirmDelete(null)} tone="danger" title={`Delete “${confirmDelete?.name}”?`} description={systems.length === 1 ? 'This is your only system. Deleting it restores the example system so the workspace is never empty. Its versions are removed too.' : 'This removes the system, its tokens and its version history from this browser. Export it first if you may need it again.'} confirmLabel="Delete system" onConfirm={() => { if (confirmDelete) { deleteSystem(confirmDelete.id); toast({ title: `Deleted ${confirmDelete.name}` }) } setConfirmDelete(null) }} />
      <ConfirmDialog open={!!restoring} onClose={() => setRestoring(null)} title={`Restore “${restoring?.label}”?`} description={<>The current state of <strong>{selected.name}</strong> is saved automatically as a new version first, so this can be undone. The restored version becomes the active system.</>} confirmLabel="Restore version" onConfirm={() => { if (restoring) { restoreVersion(restoring.id); toast({ title: `Restored ${restoring.label}`, description: 'The previous state was saved as “Before rollback”.' }) } setRestoring(null) }} />
      <ConfirmDialog open={!!deletingSnap} onClose={() => setDeletingSnap(null)} tone="danger" title={`Delete version “${deletingSnap?.label}”?`} description="Only this snapshot is removed; the system itself is not affected." confirmLabel="Delete version" onConfirm={() => { if (deletingSnap) deleteVersion(deletingSnap.id); setDeletingSnap(null) }} />
    </>
  )
}

function SaveVersionDialog({ open, onClose, systemName, onSave }: { open: boolean; onClose: () => void; systemName: string; onSave: (label: string) => void }) {
  const [label, setLabel] = useState('')
  useEffect(() => { if (open) setLabel('') }, [open])
  return (
    <Dialog open={open} onClose={onClose} width="sm" title="Save a version" description={`A full copy of ${systemName} as it is now, with a timestamp.`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => onSave(label.trim())}>Save version</Button></>}>
      <form className="py-2" onSubmit={(e) => { e.preventDefault(); onSave(label.trim()) }}>
        <Field label="Label" htmlFor="version-label" hint="Optional. Say what you are about to change, e.g. “Before dark-theme rework”.">
          <Input id="version-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Before palette change" autoFocus />
        </Field>
      </form>
    </Dialog>
  )
}

function ImportDialog({ open, onClose, existingIds, onImport }: { open: boolean; onClose: () => void; existingIds: string[]; onImport: (ds: DesignSystem, warnings: string[]) => void }) {
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (open) { setText(''); setFileName(null) } }, [open])
  const result = useMemo(() => (text.trim() ? parseSystemJson(text, { existingIds }) : null), [text, existingIds])

  const onFile = (f: File | undefined) => {
    if (!f) return
    setFileName(f.name)
    f.text().then(setText)
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="md"
      title="Import a system"
      description="Choose a system JSON file exported from this app, or paste its contents. The import is validated and never replaces an existing system."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!result || !result.ok} onClick={() => { if (result?.ok) onImport(result.system, result.warnings) }}>Import</Button></>}
    >
      <div className="flex flex-col gap-4 py-2">
        <div
          className="flex flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line-strong bg-slate-50 px-4 py-6 text-center"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]) }}
        >
          <Upload size={18} className="text-ink-3" aria-hidden />
          <p className="text-[13px] text-ink-2">{fileName ? <span className="font-mono">{fileName}</span> : 'Drop a .json file here'}</p>
          <Button size="sm" onClick={() => fileRef.current?.click()}>Choose file</Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} aria-label="System JSON file" />
        </div>
        <Field label="Or paste JSON" htmlFor="import-json" error={result && !result.ok ? result.error : undefined} hint={result?.ok ? `Valid: ${result.system.name} · ${result.system.colors.length} colour families · ${result.system.themes.length} themes${result.warnings.length ? ` · ${result.warnings.join(' ')}` : ''}` : undefined}>
          <Textarea id="import-json" value={text} onChange={(e) => setText(e.target.value)} placeholder='{ "$format": "dsg-system", … }' className="min-h-[140px] font-mono text-[12px]" spellCheck={false} aria-invalid={result && !result.ok ? true : undefined} />
        </Field>
      </div>
    </Dialog>
  )
}
