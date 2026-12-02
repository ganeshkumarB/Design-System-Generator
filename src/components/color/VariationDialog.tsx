import { SHADE_KEYS, type ColorFamily, type DesignSystem } from '../../types/designSystem'
import { Button, Dialog } from '../../components/common'
import { rampFor, VARIATIONS, type Variation } from './familyActions'

/**
 * Shows each variation of the family's base as a full ramp before it is applied,
 * because applying one replaces every shade of the family.
 */
export function VariationDialog({ ds, family, open, onClose, onApply }: {
  ds: DesignSystem
  family: ColorFamily
  open: boolean
  onClose: () => void
  onApply: (variation: Variation, base: string) => void
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="md"
      title={`Generate a variation of ${family.name}`}
      description="Each option shifts the base colour and rebuilds all eleven shades. Hand-edited shades in this family are replaced."
      footer={<Button onClick={onClose}>Cancel</Button>}
    >
      <ul className="flex flex-col gap-2 py-2">
        <li className="flex items-center gap-3 rounded-control px-2 py-1.5">
          <span className="w-40 shrink-0 text-[12.5px] text-ink-3">Current</span>
          <Ramp scale={family.scale} />
          <span className="w-16 shrink-0 text-right font-mono text-[11.5px] text-ink-3">{family.base}</span>
        </li>
        {VARIATIONS.map((v) => {
          const base = v.apply(family.base)
          const scale = rampFor(ds, family, base)
          return (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => onApply(v, base)}
                className="flex w-full items-center gap-3 rounded-control border border-transparent px-2 py-1.5 text-left transition-colors hover:border-line hover:bg-slate-50 focus-visible:border-line"
              >
                <span className="w-40 shrink-0">
                  <span className="block text-[13px] font-medium text-ink">{v.label}</span>
                  <span className="block text-[11.5px] text-ink-3">{v.description}</span>
                </span>
                <Ramp scale={scale} />
                <span className="w-16 shrink-0 text-right font-mono text-[11.5px] text-ink-3">{base}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </Dialog>
  )
}

function Ramp({ scale }: { scale: ColorFamily['scale'] }) {
  return (
    <span aria-hidden className="flex h-7 flex-1 overflow-hidden rounded-[5px] border border-black/10">
      {SHADE_KEYS.map((k) => <span key={k} className="flex-1" style={{ background: scale[k] }} />)}
    </span>
  )
}
