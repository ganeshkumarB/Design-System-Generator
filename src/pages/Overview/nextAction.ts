import type { RouteId } from '../../hooks/useHashRoute'
import type { SystemStats } from '../../engine/systemStats'

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export interface Action {
  tone: 'warning' | 'neutral' | 'success'
  title: string
  detail: string
  primary: { label: string; to: RouteId }
  secondary?: { label: string; to: RouteId }
}

/** The one thing to do next, in order: fix what fails, then choose components, then ship */
export function nextAction(s: SystemStats): Action {
  const { pass, warn, total, target } = s.contrast
  if (s.issues > 0) {
    return {
      tone: 'warning',
      title: `Fix ${plural(s.issues, 'contrast issue')}, then ship`,
      detail: `${plural(s.issues, 'text and background pair', 'text and background pairs')} ${s.issues === 1 ? 'fails' : 'fail'} WCAG ${target}. Fix them before engineers build on these colours.`,
      primary: { label: s.issues === 1 ? 'Fix the issue' : 'Fix issues', to: 'accessibility' },
    }
  }
  if (s.components === 0) {
    return {
      tone: 'neutral',
      title: 'Choose the components you need',
      detail: 'Tokens are ready. Pick the components this product uses so they ship with the system.',
      primary: { label: 'Choose components', to: 'components' },
    }
  }
  return {
    tone: 'success',
    title: 'Ready to ship',
    detail: `All ${total ? pass : 0} contrast checks pass WCAG ${target}${warn ? `, with ${plural(warn, 'warning')} to review` : ''}. Send it to Figma or hand the code to engineers.`,
    primary: { label: 'Ship to Figma', to: 'figma-export' },
    secondary: { label: 'Get the code', to: 'handoff' },
  }
}
