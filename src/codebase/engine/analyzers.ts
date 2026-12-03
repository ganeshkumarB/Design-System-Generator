import type { LanguageAnalyzer } from './analysis'
import { cssAnalyzer } from './css'
import { reactAnalyzer } from './react/analyzer'
import { vueAnalyzer } from './vue/analyzer'
import { extname } from './util'

/** Registered language front ends. To support another framework, implement `LanguageAnalyzer` and add it here. */
export const ANALYZERS: LanguageAnalyzer[] = [reactAnalyzer, vueAnalyzer, cssAnalyzer]

export function analyzerFor(path: string): LanguageAnalyzer | undefined {
  const ext = extname(path)
  return ANALYZERS.find((a) => a.extensions.includes(ext))
}
