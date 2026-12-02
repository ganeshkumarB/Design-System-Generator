import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import type { GeneratorInput, InputMode } from '../../types/designSystem'
import { isValidHex, normalizeHex } from '../../engine/color'
import { DEFAULT_INPUT, derivePalette } from '../../engine/generator'

/** Neutral starting point for "Start from scratch" */
export const SCRATCH_DEFAULTS: Pick<GeneratorInput, 'primaryColor' | 'style'> = { primaryColor: '#2563eb', style: 'minimal' }

interface FormState {
  input: GeneratorInput
  /** Last colours that parsed, so the live preview never breaks while the user types */
  lastValidPrimary: string
  lastValidSecondary?: string
}

type FormAction = { type: 'patch'; patch: Partial<GeneratorInput> } | { type: 'reset'; input: GeneratorInput }

function withValid(prev: FormState | null, input: GeneratorInput): FormState {
  return {
    input,
    lastValidPrimary: isValidHex(input.primaryColor) ? normalizeHex(input.primaryColor) : prev?.lastValidPrimary ?? DEFAULT_INPUT.primaryColor,
    lastValidSecondary: input.secondaryColor === undefined
      ? undefined
      : isValidHex(input.secondaryColor) ? normalizeHex(input.secondaryColor) : prev?.lastValidSecondary,
  }
}

function reducer(state: FormState, action: FormAction): FormState {
  switch (action.type) {
    case 'patch':
      return withValid(state, { ...state.input, ...action.patch })
    case 'reset':
      return withValid(state, action.input)
  }
}

export function isValidUrl(value: string): boolean {
  try {
    const u = new URL(value.trim())
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export function useGeneratorForm(initial: GeneratorInput) {
  const [state, dispatch] = useReducer(reducer, initial, (i) => withValid(null, i))
  const { input } = state

  const update = useCallback((patch: Partial<GeneratorInput>) => dispatch({ type: 'patch', patch }), [])
  const reset = useCallback((next: GeneratorInput) => dispatch({ type: 'reset', input: next }), [])

  const setMode = useCallback((mode: InputMode) => {
    // Starting from scratch is a deliberate reset to neutral defaults; every other mode keeps the current configuration
    if (mode === 'scratch') dispatch({ type: 'patch', patch: { mode, ...SCRATCH_DEFAULTS, secondaryColor: undefined, reference: undefined } })
    else dispatch({ type: 'patch', patch: { mode } })
  }, [])

  /** Input with colours guaranteed valid, for anything that derives a palette */
  const validInput = useMemo<GeneratorInput>(() => ({
    ...input,
    primaryColor: state.lastValidPrimary,
    secondaryColor: input.secondaryColor === undefined ? undefined : state.lastValidSecondary,
  }), [input, state.lastValidPrimary, state.lastValidSecondary])

  const primaryError = isValidHex(input.primaryColor) ? null : 'Enter a hex colour such as #2563eb.'
  const secondaryError = input.secondaryColor === undefined || isValidHex(input.secondaryColor)
    ? null
    : 'Enter a hex colour, or switch "Derive automatically" back on.'
  const urlError = input.mode === 'url' && input.reference?.trim() && !isValidUrl(input.reference)
    ? 'Enter a full address starting with http:// or https://.'
    : null

  const blockingReason = primaryError
    ? 'Fix the primary colour to generate.'
    : secondaryError
      ? 'Fix the secondary colour to generate.'
      : urlError
        ? 'Fix the website address to generate.'
        : null

  /** Turn the derived secondary into an explicit, editable value (or back) */
  const setDeriveSecondary = useCallback((auto: boolean) => {
    if (auto) { update({ secondaryColor: undefined }); return }
    const derived = derivePalette(validInput).find((f) => f.id === 'secondary')?.base ?? validInput.primaryColor
    update({ secondaryColor: derived })
  }, [update, validInput])

  return { input, validInput, update, reset, setMode, setDeriveSecondary, primaryError, secondaryError, urlError, blockingReason }
}

export type GeneratorForm = ReturnType<typeof useGeneratorForm>

/** Small debounce so keyword extraction does not run on every keystroke */
export function useDebounced<T>(value: T, delay = 150): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(t)
  }, [value, delay])
  return debounced
}
