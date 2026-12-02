import { useEffect, useRef, useState } from 'react'
import { SHADE_KEYS, type ColorFamily } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { generateScale, isValidHex, normalizeHex, readableOn } from '../../engine/color'
import { Button, ColorInput, Dialog, Field, Input } from '../../components/common'
import { uniqueFamilyId } from './familyActions'

export function AddColorDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} width="md" title="Add custom colour" description="A new family with eleven generated shades. Reference it from themes as {id}.{shade}.">
      {open && <AddColorBody onClose={onClose} />}
    </Dialog>
  )
}

function AddColorBody({ onClose }: { onClose: () => void }) {
  const { active, updateActive } = useDesignSystem()
  const { toast } = useToast()
  const [name, setName] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)
  // The native dialog's showModal() runs after this mounts and moves focus; defer ours one frame
  useEffect(() => { const id = requestAnimationFrame(() => nameRef.current?.focus()); return () => cancelAnimationFrame(id) }, [])
  const [draft, setDraft] = useState('#0ea5e9')
  const valid = isValidHex(draft)
  const base = valid ? normalizeHex(draft) : '#0ea5e9'
  const scale = generateScale(base)
  const trimmed = name.trim()
  const id = trimmed ? uniqueFamilyId(active, trimmed) : ''
  const canAdd = !!trimmed && valid

  const add = () => {
    if (!canAdd) return
    const family: ColorFamily = { id, name: trimmed, role: 'custom', base, scale, removable: true }
    updateActive((d) => ({ ...d, colors: [...d.colors, family] }))
    toast({ title: `Added ${trimmed}`, description: `Reference it as ${id}.500 in themes.` })
    onClose()
  }

  return (
    <form className="flex flex-col gap-4 pb-2" onSubmit={(e) => { e.preventDefault(); add() }}>
      <Field label="Name" htmlFor="add-colour-name" hint={id ? `Token id: ${id}` : 'Used to build the token id, e.g. "Brand teal" → brand-teal'}>
        <Input ref={nameRef} id="add-colour-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
      </Field>
      <Field label="Base colour" htmlFor="add-colour-hex" error={valid ? undefined : 'Enter a 3- or 6-digit hex colour'} hint={valid ? 'The base is kept exactly at the shade whose lightness it is nearest to.' : undefined}>
        <div className="flex items-center gap-2">
          <ColorInput value={base} onChange={setDraft} label="Pick base colour" />
          <Input id="add-colour-hex" mono value={draft} onChange={(e) => setDraft(e.target.value)} aria-invalid={!valid} spellCheck={false} className="w-40" />
        </div>
      </Field>
      <div>
        <p className="mb-1.5 text-[12.5px] font-medium text-ink-2">Preview</p>
        <div className="flex gap-1" aria-label="Generated shades">
          {SHADE_KEYS.map((k) => (
            <span key={k} className="flex h-12 flex-1 items-end rounded-[5px] border border-black/10 px-1.5 pb-1 font-mono text-[10px]" style={{ background: scale[k], color: readableOn(scale[k]) }}>{k}</span>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!canAdd}>Add colour</Button>
      </div>
    </form>
  )
}
