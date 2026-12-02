import { useId } from 'react'
import { Info } from 'lucide-react'
import { EXAMPLE_PROMPTS } from '../../engine/generator'
import { Field, Input, Textarea } from '../../components/common'
import { ColorFields } from './ColorFields'
import { ImageDrop } from './ImageDrop'
import { PromptHints } from './PromptHints'
import type { GeneratorForm } from './useGeneratorForm'

/* ---------------------------------------------------------------- shared */

export function BrandNameField({ form, required }: { form: GeneratorForm; required?: boolean }) {
  const id = useId()
  return (
    <Field label={required ? 'Brand name' : 'Brand name (optional)'} htmlFor={id} hint="Becomes the system name. Left blank, the name is built from style and category.">
      <Input id={id} value={form.input.brandName} onChange={(e) => form.update({ brandName: e.target.value })} placeholder="Northstar" autoComplete="off" className="max-w-[320px]" />
    </Field>
  )
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5 rounded-control border border-line bg-slate-50 px-3 py-2.5 text-[12.5px] leading-[1.5] text-ink-2">
      <Info size={15} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />
      <p>{children}</p>
    </div>
  )
}

/* ---------------------------------------------------------------- prompt */

export function PromptBlock({ form }: { form: GeneratorForm }) {
  const id = useId()
  const { input, update, reset } = form
  return (
    <div className="flex flex-col gap-3">
      <Field label="Describe the product" htmlFor={id} hint="Mention the audience, a colour, a mood and how dense the UI should be.">
        <Textarea
          id={id}
          rows={4}
          value={input.prompt}
          onChange={(e) => update({ prompt: e.target.value })}
          placeholder="A fintech dashboard for small business accounting. Trustworthy navy primary, compact data tables, dark mode support."
        />
      </Field>
      <div role="group" aria-label="Example prompts" className="flex flex-wrap gap-1.5">
        <span className="self-center text-[12px] text-ink-3">Try:</span>
        {EXAMPLE_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => update({ prompt: p })}
            title={p}
            className="inline-flex h-7 max-w-[260px] items-center truncate rounded-full border border-line bg-surface px-2.5 text-[12px] text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
          >
            {p.split('.')[0]}
          </button>
        ))}
      </div>
      <PromptHints input={input} onApply={reset} />
    </div>
  )
}

/* ---------------------------------------------------------------- url */

export function UrlBlock({ form }: { form: GeneratorForm }) {
  const id = useId()
  const { input, update, urlError } = form
  return (
    <div className="flex flex-col gap-4">
      <Field label="Website URL" htmlFor={id} error={urlError} hint={!urlError ? 'Kept as the reference on the generated system.' : undefined}>
        <Input
          id={id}
          type="url"
          inputMode="url"
          value={input.reference ?? ''}
          onChange={(e) => update({ reference: e.target.value })}
          placeholder="https://example.com"
          aria-invalid={!!urlError}
          autoComplete="off"
          spellCheck={false}
          className="max-w-[420px]"
        />
      </Field>
      <Notice>
        This app runs entirely in your browser and cannot fetch or analyse a website. Open the site, note the brand colour and name you see, and enter them here.
      </Notice>
      <BrandNameField form={form} />
      <ColorFields form={form} />
    </div>
  )
}

/* ---------------------------------------------------------------- screenshot */

export function ScreenshotBlock({ form }: { form: GeneratorForm }) {
  const { input, update } = form
  return (
    <ImageDrop
      label="Screenshot"
      hint="Dominant colours below are counted from a downscaled copy of this image."
      onFile={(name) => update({ reference: name })}
      onPick={(hex, target) => update(target === 'primary' ? { primaryColor: hex } : { secondaryColor: hex })}
      currentPrimary={input.primaryColor}
      currentSecondary={input.secondaryColor}
    />
  )
}

/* ---------------------------------------------------------------- brand */

export function BrandBlock({ form }: { form: GeneratorForm }) {
  const { input, update } = form
  return (
    <div className="flex flex-col gap-4">
      <BrandNameField form={form} required />
      <ColorFields form={form} />
      <ImageDrop
        label="Logo (optional)"
        hint="Colours below are suggestions read from the logo's pixels."
        onFile={(name) => update({ reference: name })}
        onPick={(hex, target) => update(target === 'primary' ? { primaryColor: hex } : { secondaryColor: hex })}
        currentPrimary={input.primaryColor}
        currentSecondary={input.secondaryColor}
      />
    </div>
  )
}

/* ---------------------------------------------------------------- scratch */

export function ScratchBlock({ form }: { form: GeneratorForm }) {
  return (
    <div className="flex flex-col gap-4">
      <Notice>
        Neutral defaults are loaded: a blue primary (#2563eb) and the Minimal style. Adjust anything below, then generate; every colour, type style and token can be edited afterwards in the studios.
      </Notice>
      <BrandNameField form={form} />
    </div>
  )
}
