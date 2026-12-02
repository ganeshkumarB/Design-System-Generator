import { useMemo } from 'react'
import { ArrowDownUp, Plus, Trash2 } from 'lucide-react'
import { Button, Card, CopyButton, DsPreview, IconButton, Input, NumberInput } from '../../components/common'
import { useDesignSystem } from '../../store/designSystemStore'
import { newId } from '../../utils/id'
import { duplicateNames, nameError } from './validation'

const MIN_TOKENS = 4

export function SpacingScaleCard() {
  const { active, updateActive } = useDesignSystem()
  const spacing = active.spacing
  const dupes = useMemo(() => duplicateNames(spacing), [spacing])
  const maxValue = useMemo(() => Math.max(1, ...spacing.map((s) => s.value)), [spacing])

  const patch = (id: string, changes: Partial<{ name: string; value: number }>) =>
    updateActive((ds) => ({ ...ds, spacing: ds.spacing.map((s) => (s.id === id ? { ...s, ...changes } : s)) }))
  const remove = (id: string) => updateActive((ds) => ({ ...ds, spacing: ds.spacing.filter((s) => s.id !== id) }))
  const add = () =>
    updateActive((ds) => {
      const last = ds.spacing[ds.spacing.length - 1]
      const nextValue = (last?.value ?? 0) + 16
      return { ...ds, spacing: [...ds.spacing, { id: newId('space'), name: String(nextValue / 4), value: nextValue }] }
    })
  const sort = () => updateActive((ds) => ({ ...ds, spacing: [...ds.spacing].sort((a, b) => a.value - b.value) }))

  const canDelete = spacing.length > MIN_TOKENS

  return (
    <Card
      title="Spacing scale"
      description={`${spacing.length} tokens. Values are px; the bar shows each step at true size.`}
      actions={
        <>
          <Button size="sm" variant="ghost" icon={<ArrowDownUp size={14} />} onClick={sort} disabled={spacing.length < 2}>Sort by value</Button>
          <Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={add}>Add spacing</Button>
        </>
      }
      padded={false}
    >
      <div role="group" aria-label="Spacing tokens">
        <div className="grid grid-cols-[minmax(52px,96px)_minmax(80px,112px)_minmax(0,1fr)_auto_32px] items-center gap-x-3 border-b border-line px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">
          <span>Name</span><span>Value</span><span>Size</span><span>CSS variable</span><span className="sr-only">Actions</span>
        </div>
        <ul className="divide-y divide-line">
          {spacing.map((s) => {
            const err = nameError(s.name, dupes)
            return (
              <li key={s.id} className="grid grid-cols-[minmax(52px,96px)_minmax(80px,112px)_minmax(0,1fr)_auto_32px] items-center gap-x-3 px-5 py-2">
                <div>
                  <Input mono inputSize="sm" value={s.name} aria-label={`Name of spacing token ${s.name}`} aria-invalid={!!err || undefined} onChange={(e) => patch(s.id, { name: e.target.value })} />
                  {err && <p role="alert" className="mt-1 text-[11.5px] text-red-600">{err}</p>}
                </div>
                <NumberInput inputSize="sm" unit="px" min={0} step={4} value={s.value} aria-label={`Value of spacing token ${s.name} in pixels`} onChange={(v) => patch(s.id, { value: Math.max(0, v) })} />
                <DsPreview ds={active} bare className="flex h-6 min-w-0 items-center overflow-hidden">
                  <div className="h-4 shrink-0 rounded-[2px]" style={{ width: s.value, maxWidth: '100%', background: 'var(--ds-color-interactive-primary)', opacity: s.value === 0 ? 0 : 1 }} aria-hidden />
                  {s.value > 0 && s.value >= maxValue * 0.98 && <span className="sr-only">largest</span>}
                </DsPreview>
                <span className="flex items-center gap-1">
                  <code className="font-mono text-[12px] text-ink-2">--spacing-{s.name.trim() || '…'}</code>
                  <CopyButton compact size="xs" value={`var(--spacing-${s.name.trim()})`} label={`Copy var(--spacing-${s.name.trim()})`} />
                </span>
                <IconButton label={canDelete ? `Delete spacing ${s.name}` : `Keep at least ${MIN_TOKENS} spacing tokens`} disabled={!canDelete} onClick={() => remove(s.id)} className="justify-self-end hover:text-red-600">
                  <Trash2 size={14} />
                </IconButton>
              </li>
            )
          })}
        </ul>
      </div>
    </Card>
  )
}
