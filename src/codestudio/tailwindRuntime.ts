/**
 * Tailwind's own compiler, loaded on demand (about 250 KB) when Tailwind output is chosen. It is
 * used to sort and validate the generated utilities and to compile them for the static preview.
 * It only reads candidate class strings; no project code is loaded or run.
 *
 * `__unstable__loadDesignSystem` is the per-candidate API Tailwind's editor tooling uses; it is
 * pinned by the installed `tailwindcss` version and covered by the studio tests.
 */
import type { ClassOrder } from './tailwind'
import { TAILWIND_STATES_CSS } from './tailwind'

export interface TailwindRuntime {
  version: string
  order: ClassOrder
  /** CSS for the candidates, and the ones Tailwind does not recognise */
  compile(candidates: string[]): { css: string; invalid: string[] }
}

let loading: Promise<TailwindRuntime> | null = null

export function loadTailwind(): Promise<TailwindRuntime> {
  loading ??= (async () => {
    const tw = await import('tailwindcss')
    const ds = await tw.__unstable__loadDesignSystem(`@tailwind utilities;\n${TAILWIND_STATES_CSS}`, { base: '/' })
    return {
      version: (await import('tailwindcss/package.json')).version as string,
      order: (candidates) => ds.getClassOrder(candidates),
      compile(candidates) {
        const unique = [...new Set(candidates)]
        const out = ds.candidatesToCss(unique)
        const invalid = unique.filter((_, i) => out[i] === null)
        return { css: out.filter((c): c is string => c !== null).join('\n'), invalid }
      },
    }
  })()
  loading.catch(() => { loading = null })
  return loading
}
