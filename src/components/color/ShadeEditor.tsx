import { useState } from 'react'
import type { ColorFamily, ShadeKey } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { contrastLevel, contrastRatio, formatHsl, formatOklch, formatRgb, isValidHex, normalizeHex, type ContrastLevel } from '../../engine/color'
import { semanticColor, usagesOfShade } from '../../engine/resolve'
import { Badge, Button, ColorInput, ColorSwatch, CopyButton, Dialog, Field, Input } from '../../components/common'
import { rampFor, updateFamily } from './familyActions'

export interface ShadeTarget { familyId: string; shade: ShadeKey }

/** Right-hand panel for one shade: value, contrast, usage and the three ways to write it back */
export function ShadeEditor({ family, shade, onClose }: { family: ColorFamily | null; shade: ShadeKey | null; onClose: () => void }) {
  const open = !!family && !!shade
  return (
    <Dialog open={open} onClose={onClose} width="sm" title={family && shade ? `${family.name} ${shade}` : 'Shade'} description="Changes apply to every theme, preview and export that references this shade.">
      {family && shade && <ShadeEditorBody key={`${family.id}.${shade}`} family={family} shade={shade} onClose={onClose} />}
    </Dialog>
  )
}

const levelTone: Record<ContrastLevel, 'success' | 'warning' | 'danger'> = { AAA: 'success', AA: 'success', 'AA Large': 'warning', Fail: 'danger' }

function ShadeEditorBody({ family, shade, onClose }: { family: ColorFamily; shade: ShadeKey; onClose: () => void }) {
  const { active, activeTheme, updateActive } = useDesignSystem()
  const { toast } = useToast()
  const current = family.scale[shade]
  const [draft, setDraft] = useState(current)
  const valid = isValidHex(draft)
  const hex = valid ? normalizeHex(draft) : current
  const unchanged = hex === current.toLowerCase()
  const generated = rampFor(active, family)[shade]
  const canvas = semanticColor(active, 'background.canvas')
  const usages = usagesOfShade(active, family.id, shade)

  const write = (patch: (f: ColorFamily) => ColorFamily, title: string, description?: string) => {
    updateActive((d) => updateFamily(d, family.id, patch))
    toast({ title, description })
  }
  const save = () => { write((f) => ({ ...f, scale: { ...f.scale, [shade]: hex } }), `${family.name} ${shade} saved`, hex); onClose() }
  const setBase = () => { write((f) => ({ ...f, base: hex, scale: rampFor(active, f, hex) }), `${family.name} ramp regenerated`, `Base is now ${hex}.`); onClose() }
  const reset = () => { write((f) => ({ ...f, scale: { ...f.scale, [shade]: generated } }), `${family.name} ${shade} reset`, `Generated value ${generated}.`); setDraft(generated) }

  return (
    <div className="flex flex-col gap-4 pb-2">
      <div className="overflow-hidden rounded-card border border-black/10" style={{ background: hex }}>
        <div className="flex h-28 flex-col justify-between p-4 text-[15px] font-medium leading-5">
          <span style={{ color: '#ffffff' }}>The quick brown fox</span>
          <span style={{ color: '#000000' }}>The quick brown fox</span>
        </div>
      </div>

      <Field label="Hex" htmlFor={`shade-hex-${family.id}-${shade}`} error={valid ? undefined : 'Enter a 3- or 6-digit hex colour, e.g. #4f46e5'}>
        <div className="flex items-center gap-2">
          <Input id={`shade-hex-${family.id}-${shade}`} mono value={draft} onChange={(e) => setDraft(e.target.value)} aria-invalid={!valid} spellCheck={false} />
          <ColorInput value={hex} onChange={setDraft} label="Pick shade colour" />
        </div>
      </Field>

      <dl className="divide-y divide-line rounded-control border border-line">
        {[['RGB', formatRgb(hex)], ['HSL', formatHsl(hex)], ['OKLCH', formatOklch(hex)]].map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 px-3 py-1.5 text-[12.5px]">
            <dt className="w-14 shrink-0 text-ink-3">{label}</dt>
            <dd className="flex min-w-0 flex-1 items-center justify-end gap-1 font-mono text-[12px] text-ink">
              <span className="truncate">{value}</span>
              <CopyButton value={value} compact size="xs" label={`Copy ${label}`} />
            </dd>
          </div>
        ))}
      </dl>

      <div>
        <h3 className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">Contrast</h3>
        <ul className="flex flex-col gap-1">
          {[['White', '#ffffff'], ['Black', '#000000'], [`Canvas (${activeTheme.name})`, canvas]].map(([label, against]) => {
            const ratio = contrastRatio(hex, against)
            const level = contrastLevel(ratio)
            return (
              <li key={label} className="flex items-center gap-2 text-[12.5px]">
                <ColorSwatch color={against} size={14} />
                <span className="flex-1 text-ink-2">{label}</span>
                <span className="tabular font-mono text-[12px] text-ink">{ratio.toFixed(2)}:1</span>
                <Badge tone={levelTone[level]}>{level}</Badge>
              </li>
            )
          })}
        </ul>
      </div>

      <div>
        <h3 className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">Used by {activeTheme.name} theme</h3>
        {usages.length === 0 ? (
          <p className="text-[12.5px] text-ink-3">Not referenced by semantic tokens.</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {usages.map((u) => <li key={u} className="inline-flex h-6 items-center rounded-full border border-line bg-slate-50 px-2 font-mono text-[11.5px] text-ink-2">{u}</li>)}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Button variant="ghost" size="sm" onClick={reset} disabled={current.toLowerCase() === generated} title="Replace this shade with the value the ramp generator produces">Reset to generated</Button>
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" onClick={setBase} disabled={!valid} title="Make this value the family base and rebuild all eleven shades">Set as base &amp; regenerate</Button>
          <Button size="sm" variant="primary" onClick={save} disabled={!valid || unchanged}>Save shade</Button>
        </div>
      </div>
    </div>
  )
}
