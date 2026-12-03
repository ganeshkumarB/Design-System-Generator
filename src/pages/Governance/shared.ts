/** Links, labels and formatting shared by the governance pages */
import type { Certainty, DriftFinding } from '../../governance/drift'

function withQuery(base: string, params: Record<string, string | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v)
  const s = q.toString()
  return s ? `${base}?${s}` : base
}

export const gvHref = {
  drift: (p: { c?: string; cat?: string; q?: string } = {}) => withQuery('#/gv-drift', p),
  tokens: (p: { tab?: string; q?: string } = {}) => withQuery('#/gv-tokens', p),
  impact: (p: { c?: string; t?: string; p?: string } = {}) => withQuery('#/gv-impact', p),
  rules: () => '#/gv-rules',
}

export const CERTAINTY_LABEL: Record<Certainty, string> = { confirmed: 'Confirmed', possible: 'Possible' }

export const CERTAINTY_HELP: Record<Certainty, string> = {
  confirmed: 'Confirmed: a literal value in the component\'s own code or an imported stylesheet that is on no approved list and close to nothing that is.',
  possible: 'Possible: close to an approved value, depends on configuration the scan cannot read, or attributed to the component by class name only. Review before acting.',
}

/** Share as a plain percentage, or a dash when nothing was measured */
export const share = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `${Math.round(n * 100)}%`)


export const findingWhere = (f: DriftFinding) => [f.properties.join(', '), f.states.filter((s) => s !== 'base').join(', ')].filter(Boolean).join(' · ')
