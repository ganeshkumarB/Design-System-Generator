import { useId } from 'react'
import { EXAMPLE_PROMPTS } from '../../engine/generator'
import { Field, Textarea } from '../../components/common'
import { PromptHints } from './PromptHints'
import type { GeneratorForm } from './useGeneratorForm'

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
            className="block h-7 min-w-0 max-w-full truncate rounded-full border border-line bg-surface px-2.5 text-[12px] leading-[26px] text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
          >
            {p.split('.')[0]}
          </button>
        ))}
      </div>
      <PromptHints input={input} onApply={reset} />
    </div>
  )
}
