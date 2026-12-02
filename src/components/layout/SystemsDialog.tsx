import { useState } from 'react'
import { isArchived } from '../../workspace/projects'
import { Copy, Pencil, Plus, Trash2, Check, X, History } from 'lucide-react'
import { useDesignSystem } from '../../store/designSystemStore'
import { Button, Dialog, IconButton, Input, Badge } from '../common'
import { formatRelative, cx } from '../../utils/format'
import { useToast } from '../../hooks/useToast'
import type { RouteId } from '../../hooks/useHashRoute'

export function SystemsDialog({ open, onClose, onNavigate }: { open: boolean; onClose: () => void; onNavigate: (id: RouteId) => void }) {
  const { systems, active, setActive, renameSystem, duplicateSystem, deleteSystem, createBlank } = useDesignSystem()
  const { toast } = useToast()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const commitRename = () => {
    if (editingId) { renameSystem(editingId, draft); toast({ title: 'Renamed' }) }
    setEditingId(null)
  }
  const target = systems.find((s) => s.id === confirmDelete)

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title="My systems"
        description="Systems are saved in this browser. Switch, rename, duplicate or delete. Versions, import and export live on the Systems page."
        width="lg"
        footer={
          <>
            <Button variant="ghost" icon={<History size={14} />} onClick={() => { onClose(); onNavigate('systems') }} className="mr-auto">Versions & import</Button>
            <Button variant="secondary" onClick={() => { createBlank(); toast({ title: 'Created a blank system' }); onClose(); onNavigate('overview') }} icon={<Plus size={14} />}>Start from scratch</Button>
            <Button variant="primary" onClick={() => { onClose(); onNavigate('generate') }}>Generate new</Button>
          </>
        }
      >
        <ul className="-mx-1 flex flex-col gap-1 py-1">
          {systems.filter((s) => !isArchived(s) || s.id === active.id).map((s) => {
            const isActive = s.id === active.id
            const primary = s.colors.find((c) => c.role === 'primary')
            return (
              <li key={s.id} className={cx('flex items-center gap-3 rounded-[10px] border px-3 py-2.5', isActive ? 'border-accent-200 bg-accent-50/60' : 'border-transparent hover:bg-slate-50')}>
                <div className="flex shrink-0 -space-x-1">
                  {s.colors.slice(0, 4).map((c) => <span key={c.id} className="h-6 w-6 rounded-full border-2 border-surface" style={{ background: c.scale['500'] }} aria-hidden />)}
                </div>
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
                        <button type="button" onClick={() => { setActive(s.id); onClose() }} className="truncate text-left text-[13.5px] font-medium text-ink hover:underline">{s.name}</button>
                        {isActive && <Badge tone="accent">Active</Badge>}
                      </div>
                      <p className="truncate text-[12px] text-ink-3">
                        {s.colors.length} colour families · {s.themes.length} themes · {primary ? primary.base : ''} · updated {formatRelative(s.updatedAt)}
                      </p>
                    </>
                  )}
                </div>
                {editingId !== s.id && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    {!isActive && <Button size="xs" variant="secondary" onClick={() => { setActive(s.id); onClose() }}>Open</Button>}
                    <IconButton label={`Rename ${s.name}`} onClick={() => { setEditingId(s.id); setDraft(s.name) }}><Pencil size={14} /></IconButton>
                    <IconButton label={`Duplicate ${s.name}`} onClick={() => { duplicateSystem(s.id); toast({ title: `Duplicated ${s.name}` }) }}><Copy size={14} /></IconButton>
                    <IconButton label={`Delete ${s.name}`} onClick={() => setConfirmDelete(s.id)} className="hover:text-red-600"><Trash2 size={14} /></IconButton>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </Dialog>

      <Dialog
        open={!!target}
        onClose={() => setConfirmDelete(null)}
        title={`Delete “${target?.name}”?`}
        description={systems.length === 1 ? 'This is your only system. Deleting it restores the example system so the workspace is never empty.' : 'This removes the system and all of its tokens from this browser. This cannot be undone.'}
        width="sm"
        tone="danger"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => { if (target) { deleteSystem(target.id); toast({ title: `Deleted ${target.name}` }) } setConfirmDelete(null) }}>Delete system</Button>
          </>
        }
      />
    </>
  )
}
