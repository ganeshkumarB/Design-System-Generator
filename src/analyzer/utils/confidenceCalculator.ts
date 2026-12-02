import type { Confidence } from '../types/analyzer.types'

/** Weighted combination of 0–1 signals into one labelled confidence with its reasons */
export function combineConfidence(parts: Array<{ score: number; weight?: number; reason?: string }>): Confidence {
  const total = parts.reduce((n, p) => n + (p.weight ?? 1), 0) || 1
  const score = Math.max(0, Math.min(1, parts.reduce((n, p) => n + Math.max(0, Math.min(1, p.score)) * (p.weight ?? 1), 0) / total))
  return { score: Math.round(score * 100) / 100, label: labelFor(score), reasons: parts.filter((p) => p.reason).map((p) => p.reason!) }
}

export const labelFor = (score: number): Confidence['label'] => (score >= 0.75 ? 'high' : score >= 0.45 ? 'medium' : 'low')

/** Maps a quantity onto 0–1 between a floor and a ceiling */
export const ramp = (value: number, low: number, high: number) => Math.max(0, Math.min(1, (value - low) / (high - low)))
