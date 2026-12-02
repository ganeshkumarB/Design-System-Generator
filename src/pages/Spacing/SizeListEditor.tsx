import { useMemo } from 'react'
import { ArrowDownUp, Plus, Trash2 } from 'lucide-react'
import { Button, CopyButton, IconButton, Input, NumberInput } from '../../components/common'
import type { NamedSize } from '../../types/designSystem'
import { newId } from '../../utils/id'
import { duplicateNames, nameError } from './validation'

/** Editable name + px list shared by containers and breakpoints */
export function SizeListEditor({ items, onChange, label, varPrefix, idPrefix, min = 1, addLabel = 'Add', sortable }: {
  items: NamedSize[]
  onChange: (items: NamedSize[]) => void
  label: string
  varPrefix: string
  idPrefix: string
  min?: number
  addLabel?: string
  sortable?: boolean
}) {
  const dupes = useMemo(() => duplicateNames(items), [items])
  const canDelete = items.length > min

  const patch = (id: string, changes: Partial<NamedSize>) => onChange(items.map((i) => (i.id === id ? { ...i, ...changes } : i)))
  const add = () => {
    const last = items[items.length - 1]
    const value = (last?.value ?? 320) + 256
    let name = `size-${items.length + 1}`
    while (items.some((i) => i.name === name)) name += '-1'
    onChange([...items, { id: newId(idPrefix), name, value }])
  }

  return (
    <div role="group" aria-label={label}>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">{label}</p>
        <div className="flex items-center gap-1.5">
          {sortable && <Button size="xs" variant="ghost" icon={<ArrowDownUp size={13} />} onClick={() => onChange([...items].sort((a, b) => a.value - b.value))} disabled={items.length < 2}>Sort</Button>}
          <Button size="xs" variant="secondary" icon={<Plus size={13} />} onClick={add}>{addLabel}</Button>
        </div>
      </div>
      <ul className="flex flex-col gap-1.5">
        {items.map((it) => {
          const err = nameError(it.name, dupes)
          return (
            <li key={it.id} className="grid grid-cols-[minmax(64px,88px)_minmax(84px,104px)_minmax(0,1fr)_28px] items-center gap-x-2">
              <div>
                <Input mono inputSize="sm" value={it.name} aria-label={`${label} name`} aria-invalid={!!err || undefined} onChange={(e) => patch(it.id, { name: e.target.value })} />
                {err && <p role="alert" className="mt-1 text-[11.5px] text-red-600">{err}</p>}
              </div>
              <NumberInput inputSize="sm" unit="px" min={0} step={16} value={it.value} aria-label={`${it.name} size in pixels`} onChange={(v) => patch(it.id, { value: Math.max(0, Math.round(v)) })} />
              <span className="flex min-w-0 items-center gap-1">
                <code className="truncate font-mono text-[11.5px] text-ink-3">--{varPrefix}-{it.name.trim() || '…'}</code>
                <CopyButton compact size="xs" value={`var(--${varPrefix}-${it.name.trim()})`} label={`Copy var(--${varPrefix}-${it.name.trim()})`} />
              </span>
              <IconButton size="xs" label={canDelete ? `Delete ${it.name}` : `Keep at least ${min}`} disabled={!canDelete} onClick={() => onChange(items.filter((i) => i.id !== it.id))} className="hover:text-red-600">
                <Trash2 size={13} />
              </IconButton>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
