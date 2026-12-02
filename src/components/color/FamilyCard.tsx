import { useState, type KeyboardEvent } from 'react'
import { MoreHorizontal, Pencil } from 'lucide-react'
import type { ColorFamily, DesignSystem, ShadeKey } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, ColorSwatch, CopyButton, Dialog, IconButton, Input, Menu } from '../../components/common'
import { ShadeRow } from './ShadeRow'
import { UsageFooter } from './UsageFooter'
import { VariationDialog } from './VariationDialog'
import { countReferences, deleteFamily, rampFor, ROLE_LABEL, updateFamily } from './familyActions'
import type { ValueFormat } from './colorFormat'

interface Props {
  ds: DesignSystem
  family: ColorFamily
  format: ValueFormat
  highlight?: Set<ShadeKey> | null
  onSelectShade: (shade: ShadeKey) => void
}

export function FamilyCard({ ds, family, format, highlight, onSelectShade }: Props) {
  const { updateActive } = useDesignSystem()
  const { toast } = useToast()
  const [variationOpen, setVariationOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const references = countReferences(ds, family.id)

  const regenerate = () => {
    updateActive((d) => updateFamily(d, family.id, (f) => ({ ...f, scale: rampFor(d, f) })))
    toast({ title: `${family.name} shades regenerated`, description: family.role === 'neutral' ? 'Neutral ramp tinted with the primary hue.' : `Ramp rebuilt around ${family.base}.` })
  }
  const confirmDelete = () => {
    let repointed = 0
    updateActive((d) => { const r = deleteFamily(d, family.id); repointed = r.repointed; return r.ds })
    setDeleteOpen(false)
    toast({ title: `Deleted ${family.name}`, description: repointed === 0 ? 'No semantic tokens referenced it.' : `${repointed} semantic token${repointed === 1 ? '' : 's'} repointed to neutral.500.` })
  }

  return (
    <Card padded={false} aria-label={`${family.name} colour family`}>
      <header className="flex items-center gap-3 border-b border-line px-5 py-3">
        <FamilyName family={family} />
        <Badge tone={family.role === 'custom' ? 'accent' : 'neutral'}>{ROLE_LABEL[family.role]}</Badge>
        <span className="ml-1 flex items-center gap-1.5 text-[12px] text-ink-3">
          <ColorSwatch color={family.base} size={14} />
          <span className="font-mono text-ink-2">{family.base}</span>
          <CopyButton value={family.base} compact size="xs" label="Copy base hex" />
        </span>
        <div className="ml-auto">
          <Menu
            label={`${family.name} actions`}
            width={240}
            trigger={(p) => <IconButton {...p} label={`${family.name} actions`}><MoreHorizontal size={16} /></IconButton>}
            items={[
              { id: 'regen', label: 'Regenerate shades from base', onSelect: regenerate },
              { id: 'variation', label: 'Generate variation…', onSelect: () => setVariationOpen(true) },
              { id: 'delete', label: 'Delete family', danger: true, separatorBefore: true, disabled: !family.removable, onSelect: () => setDeleteOpen(true) },
            ]}
          />
        </div>
      </header>
      <div className="px-5 pb-4 pt-4">
        <ShadeRow family={family} format={format} highlight={highlight} onSelect={onSelectShade} />
      </div>
      <UsageFooter ds={ds} family={family} />

      <VariationDialog
        ds={ds}
        family={family}
        open={variationOpen}
        onClose={() => setVariationOpen(false)}
        onApply={(v, base) => {
          updateActive((d) => updateFamily(d, family.id, (f) => ({ ...f, base, scale: rampFor(d, f, base) })))
          setVariationOpen(false)
          toast({ title: `${family.name} is now ${v.label.toLowerCase()}`, description: `Base ${base}; all shades regenerated.` })
        }}
      />
      <Dialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        width="sm"
        tone="danger"
        title={`Delete ${family.name}?`}
        description={references === 0
          ? 'No semantic token references this family. The eleven shades and their CSS variables are removed from every export.'
          : `${references} semantic token${references === 1 ? '' : 's'} across ${ds.themes.length} theme${ds.themes.length === 1 ? '' : 's'} reference this family. They will be repointed to neutral.500 so nothing breaks, but the result will look wrong until you reassign them.`}
        footer={<><Button onClick={() => setDeleteOpen(false)}>Cancel</Button><Button variant="danger" onClick={confirmDelete}>Delete family</Button></>}
      />
    </Card>
  )
}

/** Family name: plain text for core roles, click-to-edit for custom families */
function FamilyName({ family }: { family: ColorFamily }) {
  const { updateActive } = useDesignSystem()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(family.name)
  if (family.role !== 'custom') return <h2 className="text-[14px] font-semibold leading-5 text-ink">{family.name}</h2>

  const commit = () => {
    const name = draft.trim()
    if (name && name !== family.name) updateActive((d) => updateFamily(d, family.id, (f) => ({ ...f, name })))
    else setDraft(family.name)
    setEditing(false)
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commit()
    if (e.key === 'Escape') { setDraft(family.name); setEditing(false) }
  }
  if (editing) {
    return <Input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={onKey} inputSize="sm" aria-label="Family name" className="w-48 font-semibold" />
  }
  return (
    <button
      type="button"
      onClick={() => { setDraft(family.name); setEditing(true) }}
      className="group -ml-1.5 inline-flex h-7 items-center gap-1.5 rounded-[6px] px-1.5 text-[14px] font-semibold leading-5 text-ink hover:bg-slate-100"
      aria-label={`Rename ${family.name}`}
    >
      {family.name}
      <Pencil size={12} aria-hidden className="text-ink-4 group-hover:text-ink-2" />
    </button>
  )
}
