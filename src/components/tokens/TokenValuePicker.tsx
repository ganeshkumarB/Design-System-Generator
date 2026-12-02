import { useEffect, useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { SHADE_KEYS, type ColorFamily, type ShadeKey } from '../../types/designSystem'
import { isValidHex, normalizeHex, readableOn } from '../../engine/color'
import { parseReference, resolveTokenValue } from '../../engine/resolve'
import { Badge, Button, ColorInput, ColorSwatch, Dialog, Field, Input, Tabs } from '../common'
import { cx } from '../../utils/format'
import { formatRatio, ratioLabel, ratioTone, safeRatio } from './contrast'

export interface PickerCounterpart {
  token: string
  hex: string
  min: number
}

export interface TokenValuePickerProps {
  open: boolean
  onClose: () => void
  tokenName: string
  description?: string
  /** Current raw value: `primary.600`, `#ffffff` or a keyword */
  value: string
  colors: ColorFamily[]
  counterpart: PickerCounterpart | null
  /** Called on every selection so the preview updates live */
  onChange: (value: string) => void
}

/**
 * Picks a semantic token value from a colour family shade or a custom hex.
 * Selections apply immediately; Cancel restores the value the dialog opened with.
 */
export function TokenValuePicker({ open, onClose, tokenName, description, value, colors, counterpart, onChange }: TokenValuePickerProps) {
  const ref = parseReference(value)
  const [familyId, setFamilyId] = useState<string>(ref?.family ?? colors[0]?.id ?? '')
  const [initial, setInitial] = useState(value)
  const [hexDraft, setHexDraft] = useState('')

  // Capture the opening value so Cancel can restore it, and land on the family the token already uses
  useEffect(() => {
    if (!open) return
    setInitial(value)
    const r = parseReference(value)
    setFamilyId(r?.family ?? colors[0]?.id ?? '')
    setHexDraft(r ? '' : value)
  }, [open, tokenName])

  const family = colors.find((c) => c.id === familyId) ?? colors[0]
  const resolved = resolveTokenValue(value, colors)
  const ratio = counterpart ? safeRatio(resolved, counterpart.hex) : null
  const isCustom = !ref

  const familyTabs = useMemo(() => colors.map((c) => ({ id: c.id, label: c.name, icon: <ColorSwatch color={c.scale['500']} size={10} rounded={3} /> })), [colors])

  const cancel = () => { if (value !== initial) onChange(initial); onClose() }

  const applyHex = (raw: string) => {
    setHexDraft(raw)
    if (isValidHex(raw)) onChange(normalizeHex(raw))
  }

  return (
    <Dialog
      open={open}
      onClose={cancel}
      width="sm"
      title={<span className="font-mono text-[14px]">{tokenName}</span>}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={cancel}>Cancel</Button>
          <Button variant="primary" onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 py-2">
        <div className="flex items-center gap-3 rounded-control border border-line bg-slate-50 px-3 py-2">
          <ColorSwatch color={resolved} size={28} rounded={6} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-[12.5px] text-ink">{value}</p>
            {ref && <p className="font-mono text-[11.5px] text-ink-3">{resolved}</p>}
          </div>
          {counterpart && ratio !== null && (
            <div className="flex flex-col items-end gap-0.5">
              <Badge tone={ratioTone(ratio, counterpart.min)}>{ratioLabel(ratio, counterpart.min)} · {formatRatio(ratio)}</Badge>
              <span className="text-[11px] text-ink-3">vs <span className="font-mono">{counterpart.token}</span>{counterpart.min > 0 ? ` · needs ${counterpart.min}:1` : ' · no WCAG minimum for disabled states'}</span>
            </div>
          )}
        </div>

        {family && (
          <div>
            <Tabs value={family.id} onChange={setFamilyId} items={familyTabs} ariaLabel="Colour family" variant="pills" className="scrollbar-thin -mx-1 flex-wrap px-1" />
            <div role="group" aria-label={`${family.name} shades`} className="mt-3 grid grid-cols-11 gap-1">
              {SHADE_KEYS.map((shade: ShadeKey) => {
                const hex = family.scale[shade]
                const token = `${family.id}.${shade}`
                const selected = value === token
                const meets = counterpart && counterpart.min > 0 ? safeRatio(hex, counterpart.hex) >= counterpart.min : false
                const fg = readableOn(hex)
                return (
                  <button
                    key={shade}
                    type="button"
                    onClick={() => onChange(token)}
                    aria-pressed={selected}
                    aria-label={`${family.name} ${shade}, ${hex}${counterpart ? meets ? ', meets contrast' : ', below contrast' : ''}`}
                    title={`${token} · ${hex}`}
                    className={cx(
                      'relative flex h-11 flex-col items-center justify-end rounded-[6px] border pb-1 text-[10px] font-medium tabular transition-shadow',
                      selected ? 'border-ink ring-2 ring-accent-500 ring-offset-1' : 'border-black/10 hover:ring-2 hover:ring-line-strong hover:ring-offset-1',
                    )}
                    style={{ background: hex, color: fg }}
                  >
                    {counterpart && meets && <Check size={11} aria-hidden className="absolute left-1/2 top-1.5 -translate-x-1/2" />}
                    {shade}
                  </button>
                )
              })}
            </div>
            {counterpart && counterpart.min > 0 && <p className="mt-1.5 text-[11.5px] text-ink-3">Ticked shades meet {counterpart.min}:1 against <span className="font-mono">{counterpart.token}</span>.</p>}
          </div>
        )}

        <Field label="Custom hex" htmlFor={`picker-hex-${tokenName}`} hint={isCustom ? 'Literal values do not follow the palette when colours change.' : undefined}>
          <div className="flex items-center gap-2">
            <ColorInput value={isValidHex(resolved) ? normalizeHex(resolved) : '#000000'} onChange={(hex) => applyHex(hex)} label="Pick a custom colour" />
            <Input
              id={`picker-hex-${tokenName}`}
              mono
              value={hexDraft}
              placeholder="#1f2937"
              onChange={(e) => applyHex(e.target.value)}
              aria-invalid={hexDraft !== '' && !isValidHex(hexDraft) ? true : undefined}
              spellCheck={false}
              autoComplete="off"
              className="max-w-[160px]"
            />
            {hexDraft !== '' && !isValidHex(hexDraft) && <span role="alert" className="text-[12px] text-red-600">Not a valid hex</span>}
          </div>
        </Field>
      </div>
    </Dialog>
  )
}
