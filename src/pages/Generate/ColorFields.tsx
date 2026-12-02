import { useId, useMemo } from 'react'
import { SHADE_KEYS } from '../../types/designSystem'
import { generateScale } from '../../engine/color'
import { ColorInput, Field, Input, Switch } from '../../components/common'
import type { GeneratorForm } from './useGeneratorForm'

/** Primary + optional secondary colour. One instance per form, wherever the mode places it. */
export function ColorFields({ form }: { form: GeneratorForm }) {
  const { input, validInput, update, primaryError, secondaryError, setDeriveSecondary } = form
  const primaryId = useId()
  const secondaryId = useId()
  const strip = useMemo(() => generateScale(validInput.primaryColor), [validInput.primaryColor])
  const autoSecondary = input.secondaryColor === undefined

  return (
    <div className="grid gap-4 @md:grid-cols-2">
      <Field label="Primary colour" htmlFor={primaryId} error={primaryError} hint={!primaryError ? 'The brand colour; every other colour is derived from it.' : undefined}>
        <div className="flex items-center gap-2">
          <ColorInput value={validInput.primaryColor} onChange={(hex) => update({ primaryColor: hex })} label="Pick primary colour" />
          <Input
            id={primaryId}
            mono
            value={input.primaryColor}
            onChange={(e) => update({ primaryColor: e.target.value })}
            aria-invalid={!!primaryError}
            spellCheck={false}
            autoComplete="off"
            maxLength={7}
            className="max-w-[140px]"
          />
        </div>
        <div className="mt-1 flex h-5 overflow-hidden rounded-[5px] border border-black/10" role="img" aria-label={`Primary scale from ${strip['50']} to ${strip['950']}`}>
          {SHADE_KEYS.map((k) => (
            <span key={k} title={`${k} · ${strip[k]}`} className="flex-1" style={{ background: strip[k] }} />
          ))}
        </div>
      </Field>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={secondaryId} className="text-[12.5px] font-medium text-ink-2">Secondary colour</label>
          <Switch
            checked={autoSecondary}
            onChange={setDeriveSecondary}
            label="Derive automatically"
            className="[&_label]:text-[12px] [&_label]:font-normal [&_label]:text-ink-3"
          />
        </div>
        <div className="flex items-center gap-2">
          <ColorInput
            value={validInput.secondaryColor ?? validInput.primaryColor}
            onChange={(hex) => update({ secondaryColor: hex })}
            label="Pick secondary colour"
            className={autoSecondary ? 'pointer-events-none opacity-50' : undefined}
          />
          <Input
            id={secondaryId}
            mono
            value={autoSecondary ? '' : input.secondaryColor ?? ''}
            placeholder={autoSecondary ? 'Derived' : '#000000'}
            disabled={autoSecondary}
            onChange={(e) => update({ secondaryColor: e.target.value })}
            aria-invalid={!!secondaryError}
            spellCheck={false}
            autoComplete="off"
            maxLength={7}
            className="max-w-[140px]"
          />
        </div>
        {secondaryError ? (
          <p role="alert" className="text-[12px] text-red-600">{secondaryError}</p>
        ) : (
          <p className="text-[12px] text-ink-3">{autoSecondary ? 'Rotated from the primary hue to suit the chosen style.' : 'Used for charts, highlights and secondary badges.'}</p>
        )}
      </div>
    </div>
  )
}
