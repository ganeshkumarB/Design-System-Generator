import { useId, useMemo } from 'react'
import { SHADE_KEYS } from '../../types/designSystem'
import { generateScale } from '../../engine/color'
import { ColorInput, Input, Switch } from '../../components/common'
import type { GeneratorForm } from './useGeneratorForm'

/** Primary and secondary colour, sized for the inspector column. Errors show in place; the scale shows what the primary becomes. */
export function ColorFields({ form }: { form: GeneratorForm }) {
  const { input, validInput, update, primaryError, secondaryError, setDeriveSecondary } = form
  const primaryId = useId()
  const secondaryId = useId()
  const strip = useMemo(() => generateScale(validInput.primaryColor), [validInput.primaryColor])
  const autoSecondary = input.secondaryColor === undefined

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={primaryId} className="text-[12.5px] font-medium text-ink-2">Primary</label>
        <div className="flex items-center gap-2">
          <ColorInput size="sm" value={validInput.primaryColor} onChange={(hex) => update({ primaryColor: hex })} label="Pick primary colour" />
          <Input id={primaryId} inputSize="sm" mono value={input.primaryColor} onChange={(e) => update({ primaryColor: e.target.value })} aria-invalid={!!primaryError} aria-describedby={primaryError ? `${primaryId}-err` : undefined} spellCheck={false} autoComplete="off" maxLength={7} />
        </div>
        {primaryError && <p id={`${primaryId}-err`} role="alert" className="text-[12px] text-red-600">{primaryError}</p>}
        <div className="flex h-3 overflow-hidden rounded-[4px] ring-1 ring-black/10" role="img" aria-label={`Primary scale from ${strip['50']} to ${strip['950']}`}>
          {SHADE_KEYS.map((k) => <span key={k} title={`${k} · ${strip[k]}`} className="flex-1" style={{ background: strip[k] }} />)}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={secondaryId} className="text-[12.5px] font-medium text-ink-2">Secondary</label>
          <Switch checked={autoSecondary} onChange={setDeriveSecondary} label="Auto" className="[&_label]:text-[12px] [&_label]:font-normal [&_label]:text-ink-3" />
        </div>
        <div className="flex items-center gap-2">
          <ColorInput
            size="sm"
            value={validInput.secondaryColor ?? validInput.primaryColor}
            onChange={(hex) => update({ secondaryColor: hex })}
            label="Pick secondary colour"
            className={autoSecondary ? 'pointer-events-none opacity-50' : undefined}
          />
          <Input
            id={secondaryId}
            inputSize="sm"
            mono
            value={autoSecondary ? '' : input.secondaryColor ?? ''}
            placeholder={autoSecondary ? 'From the primary' : '#000000'}
            disabled={autoSecondary}
            onChange={(e) => update({ secondaryColor: e.target.value })}
            aria-invalid={!!secondaryError}
            spellCheck={false}
            autoComplete="off"
            maxLength={7}
          />
        </div>
        {secondaryError && <p role="alert" className="text-[12px] text-red-600">{secondaryError}</p>}
      </div>
    </div>
  )
}
