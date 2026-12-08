import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import type { ColorFamily, ShadeKey } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { contrastLevel, contrastRatio, formatHsl, formatOklch, formatRgb, isValidHex, normalizeHex, readableOn, type ContrastLevel } from '../../engine/color'
import { semanticColor, usagesOfShade } from '../../engine/resolve'
import { Badge, Button, Card, ColorInput, CopyButton, Field, Input } from '../../components/common'
import { baseShade, rampFor, updateFamily } from './familyActions'

/** A shade that can't carry text reads as plain information here, not as an alarm: it was never meant for text */
const levelTone: Record<ContrastLevel, 'success' | 'warning' | 'neutral'> = { AAA: 'success', AA: 'success', 'AA Large': 'warning', Fail: 'neutral' }

const Heading = ({ children }: { children: React.ReactNode }) => <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">{children}</h3>

/**
 * The selected shade beside the palette: its values, its contrast against the backgrounds this system really has,
 * the tokens that use it in each theme, and the three ways to write it back. Keyed by shade so drafts never leak.
 */
export function ShadeInspector({ family, shade }: { family: ColorFamily; shade: ShadeKey }) {
  return <InspectorBody key={`${family.id}.${shade}`} family={family} shade={shade} />
}

function InspectorBody({ family, shade }: { family: ColorFamily; shade: ShadeKey }) {
  const { active, updateActive } = useDesignSystem()
  const { toast } = useToast()
  const current = family.scale[shade]
  const [draft, setDraft] = useState(current)
  const valid = isValidHex(draft)
  const hex = valid ? normalizeHex(draft) : current
  const dirty = valid && hex !== current.toLowerCase()
  const generated = rampFor(active, family)[shade]
  const isBase = baseShade(family) === shade
  const fg = readableOn(hex)
  const fieldId = `shade-hex-${family.id}-${shade}`

  const write = (patch: (f: ColorFamily) => ColorFamily, title: string, description?: string) => {
    updateActive((d) => updateFamily(d, family.id, patch))
    toast({ title, description })
  }
  const save = () => write((f) => ({ ...f, scale: { ...f.scale, [shade]: hex } }), `${family.name} ${shade} saved`, hex)
  const setBase = () => write((f) => ({ ...f, base: hex, scale: rampFor(active, f, hex) }), `${family.name} ramp regenerated`, `Base is now ${hex}.`)
  const reset = () => { write((f) => ({ ...f, scale: { ...f.scale, [shade]: generated } }), `${family.name} ${shade} reset`, `Generated value ${generated}.`); setDraft(generated) }

  // Text pairs this system actually has: white, and each theme's canvas
  const asText = [
    { label: 'On white', bg: '#ffffff' },
    ...active.themes.map((t) => ({ label: `On ${t.name.toLowerCase()} canvas`, bg: semanticColor(active, 'background.canvas', t.id) })),
  ]

  return (
    <Card padded={false} aria-label={`${family.name} ${shade}`} className="flex flex-col">
      <header className="flex items-center gap-2 px-4 pb-3 pt-3.5">
        <h2 className="text-[14px] font-semibold text-ink">{family.name} {shade}</h2>
        {isBase && <Badge>Base</Badge>}
      </header>

      <div className="px-4">
        {/* The sample uses the text colour that reads best on this shade */}
        <div className="flex h-20 flex-col justify-between rounded-[10px] px-3.5 py-3 shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08)]" style={{ background: hex, color: fg }}>
          <span className="font-mono text-[11.5px] opacity-85">{hex}</span>
          <span aria-hidden className="text-[24px] font-semibold leading-none tracking-[-0.02em]">Aa</span>
        </div>
      </div>

      <div className="flex flex-col gap-3.5 p-4">
        <Field label="Value" htmlFor={fieldId} error={valid ? undefined : 'Enter a 3- or 6-digit hex colour, e.g. #4f46e5'}>
          <div className="flex items-center gap-2">
            <Input
              id={fieldId}
              mono
              inputSize="sm"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && dirty) save(); if (e.key === 'Escape') setDraft(current) }}
              aria-invalid={!valid}
              spellCheck={false}
            />
            <ColorInput value={hex} onChange={setDraft} label="Pick shade colour" />
          </div>
        </Field>

        <dl className="-my-1">
          {[['RGB', formatRgb(hex)], ['HSL', formatHsl(hex)], ['OKLCH', formatOklch(hex)]].map(([label, value]) => (
            <div key={label} className="flex items-center gap-3 py-0.5 text-[12.5px]">
              <dt className="w-12 shrink-0 text-ink-3">{label}</dt>
              <dd className="flex min-w-0 flex-1 items-center justify-between gap-1 font-mono text-[11.5px] text-ink">
                <span className="truncate">{value}</span>
                <CopyButton value={value} compact size="xs" label={`Copy ${label}`} />
              </dd>
            </div>
          ))}
        </dl>

        <section aria-label="Contrast">
          <Heading>As text</Heading>
          <ul className="divide-y divide-line">
            {asText.map(({ label, bg }) => <ContrastRow key={label} label={label} bg={bg} fg={hex} />)}
          </ul>
          <div className="mt-3"><Heading>As a fill</Heading></div>
          <ul>
            <ContrastRow label={`${fg === '#ffffff' ? 'White' : 'Black'} text on it`} bg={hex} fg={fg} />
          </ul>
        </section>

        <section aria-label="Used by">
          <Heading>Used by</Heading>
          <div className="flex flex-col gap-2">
            {active.themes.map((t) => {
              const tokens = usagesOfShade(active, family.id, shade, t.id)
              return (
                <div key={t.id} className="flex items-start gap-2 text-[12px]">
                  <span className="w-11 shrink-0 pt-0.5 text-ink-3">{t.name}</span>
                  {tokens.length === 0 ? (
                    <span className="pt-0.5 text-ink-4">No tokens</span>
                  ) : (
                    <ul className="flex min-w-0 flex-wrap gap-1">
                      {tokens.map((u) => <li key={u} className="inline-flex h-5 items-center rounded-[5px] border border-line bg-slate-50 px-1.5 font-mono text-[10.5px] text-ink-2">{u}</li>)}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      </div>

      <footer className="mt-auto flex flex-wrap items-center gap-2 border-t border-line bg-surface-2 px-4 py-3">
        <Button variant="ghost" size="sm" icon={<RotateCcw size={13} aria-hidden />} onClick={reset} disabled={current.toLowerCase() === generated.toLowerCase()} title="Replace this shade with the value the ramp generator produces">Reset</Button>
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" onClick={setBase} disabled={!valid || (isBase && !dirty)} title="Make this value the family base and rebuild all eleven shades">Set as base</Button>
          <Button size="sm" variant="primary" onClick={save} disabled={!dirty}>Save shade</Button>
        </div>
      </footer>
    </Card>
  )
}

function ContrastRow({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  const ratio = contrastRatio(fg, bg)
  const level = contrastLevel(ratio)
  return (
    <li className="flex items-center gap-2.5 py-1.5 text-[12.5px]">
      <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-[5px] text-[10.5px] font-bold shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08)]" style={{ background: bg, color: fg }}>Aa</span>
      <span className="min-w-0 flex-1 truncate text-ink-2">{label}</span>
      <span className="tabular font-mono text-[11.5px] text-ink">{ratio.toFixed(2)}</span>
      <Badge tone={levelTone[level]}>{level}</Badge>
    </li>
  )
}
