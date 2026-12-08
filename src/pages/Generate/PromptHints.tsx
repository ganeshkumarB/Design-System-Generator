import { useMemo } from 'react'
import { Check } from 'lucide-react'
import type { GeneratorInput } from '../../types/designSystem'
import { CATEGORIES, DENSITIES, STYLES, TYPOGRAPHY_PREFS } from '../../engine/generator'
import { applyHints, extractPromptHints, type PromptHint } from '../../engine/promptHints'
import { normalizeHex } from '../../engine/color'
import { Button, ColorSwatch } from '../../components/common'
import { useDebounced } from './useGeneratorForm'

function hintValueLabel(h: PromptHint): string {
  switch (h.field) {
    case 'primaryColor': return h.value
    case 'category': return CATEGORIES.find((c) => c.id === h.value)?.name ?? h.value
    case 'style': return STYLES.find((s) => s.id === h.value)?.name ?? h.value
    case 'typography': return TYPOGRAPHY_PREFS.find((t) => t.id === h.value)?.name ?? h.value
    case 'density': return DENSITIES.find((d) => d.id === h.value)?.name ?? h.value
    case 'themePreference': return h.value === 'dark' ? 'Dark first' : h.value
    case 'accessibility': return h.value.toUpperCase()
    default: return h.value
  }
}

function isApplied(input: GeneratorInput, h: PromptHint): boolean {
  const current = input[h.field]
  if (h.field === 'primaryColor') return typeof current === 'string' && current.trim() !== '' && normalizeHex(current) === h.value
  return current === h.value
}

export function PromptHints({ input, onApply }: { input: GeneratorInput; onApply: (next: GeneratorInput) => void }) {
  const prompt = useDebounced(input.prompt, 150)
  const hints = useMemo(() => extractPromptHints(prompt), [prompt])
  if (hints.length === 0) return null

  const pending = hints.filter((h) => !isApplied(input, h))

  return (
    <div role="group" aria-labelledby="prompt-hints-label" className="rounded-control border border-line bg-slate-50 px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <p id="prompt-hints-label" className="text-[12px] font-medium text-ink-2">
          Detected keywords
          <span className="ml-1.5 font-normal text-ink-3">· simple word matching, confirm what fits</span>
        </p>
        <Button size="xs" variant="subtle" onClick={() => onApply(applyHints(input, pending))} disabled={pending.length === 0}>
          {pending.length === 0 ? 'All applied' : `Apply all (${pending.length})`}
        </Button>
      </div>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {hints.map((h) => {
          const applied = isApplied(input, h)
          return (
            <li key={`${h.field}-${h.value}`} className="inline-flex min-h-7 max-w-full flex-wrap items-center gap-x-1.5 rounded-[14px] border border-line bg-surface py-0.5 pl-2.5 pr-1 text-[12px] text-ink">
              {h.field === 'primaryColor' && <ColorSwatch color={h.value} size={12} rounded={999} />}
              <span className="text-ink-3">{h.label}:</span>
              <span className="font-medium">{hintValueLabel(h)}</span>
              <span className="text-ink-4">“{h.matched}”</span>
              {applied ? (
                <span className="inline-flex h-5 items-center gap-1 rounded-[6px] px-1.5 text-[11px] text-emerald-700"><Check size={12} aria-hidden />Applied</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onApply(applyHints(input, [h]))}
                  className="inline-flex h-5 items-center rounded-[6px] px-1.5 text-[11px] font-medium text-accent-700 hover:bg-accent-50"
                  aria-label={`Apply ${h.label.toLowerCase()} ${hintValueLabel(h)}`}
                >
                  Apply
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
