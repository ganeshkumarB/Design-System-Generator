import type { GeneratorInput } from '../../types/designSystem'
import { defaultInput } from '../../workspace/defaults'
import { SCRATCH_DEFAULTS } from './useGeneratorForm'

/** The starting points the setup screen offers. Website is folded into Brand: the app cannot fetch a site. */
export type StartKind = 'prompt' | 'brand' | 'screenshot' | 'scratch'
export const START_KINDS: readonly StartKind[] = ['prompt', 'brand', 'screenshot', 'scratch']

/** Older systems were made in the Website mode; they open as Brand and keep their reference */
export function asStartKind(mode: string | null | undefined): StartKind | null {
  if (mode === 'url') return 'brand'
  return START_KINDS.includes(mode as StartKind) ? (mode as StartKind) : null
}

/** A new system always starts from the defaults, never from whichever system happens to be active */
export function startInput(kind: StartKind): GeneratorInput {
  const base = defaultInput()
  return { ...base, mode: kind, ...(kind === 'scratch' ? SCRATCH_DEFAULTS : {}) }
}

/** An existing system's settings, ready to edit */
export function editInput(input: GeneratorInput): GeneratorInput {
  return input.mode === 'url' ? { ...input, mode: 'brand' } : input
}

export type GenerateView = { kind: 'start' } | { kind: 'new'; start: StartKind } | { kind: 'edit'; id: string }

/**
 * The page's view lives in the hash query so Back moves between the two screens:
 * `#/generate` (start), `?start=prompt` (new system), `?edit=<id>` (change one). Home still links with `?mode=`.
 */
export function readGenerateView(hash = window.location.hash): GenerateView {
  const q = hash.indexOf('?')
  const params = new URLSearchParams(q < 0 ? '' : hash.slice(q + 1))
  const edit = params.get('edit')
  if (edit) return { kind: 'edit', id: edit }
  const start = asStartKind(params.get('start') ?? params.get('mode'))
  return start ? { kind: 'new', start } : { kind: 'start' }
}

/** Text typed into Home's prompt box, passed as `?start=prompt&prompt=…`; read without changing the URL */
export function readSeedPrompt(hash = window.location.hash): string {
  const q = hash.indexOf('?')
  return new URLSearchParams(q < 0 ? '' : hash.slice(q + 1)).get('prompt')?.trim().slice(0, 500) ?? ''
}
