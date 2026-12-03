/**
 * Design-system findings: every colour check of `auditAccessibility` per theme
 * (floors and suggestions are the engine's, unchanged), plus token-level checks
 * that can be decided from the system alone (focus ring width, control heights).
 *
 * Deliberate differences from the raw engine status:
 * - Hue-distance checks never become failures here. Similar hues are a risk
 *   under 1.4.1 only when colour is the sole cue, which tokens cannot show.
 * - `interactive.primary-hover equals interactive.primary` is left out: it is a
 *   feedback check with no WCAG criterion behind it.
 * - Disabled and decorative pairs are advisory: WCAG exempts them.
 */
import type { DesignSystem } from '../types/designSystem'
import { auditAccessibility, type A11yCheck, type A11yReport, type ThemeA11y } from '../engine/a11y'
import { resolvePath } from '../engine/tokenModel'
import type { CategoryId, Outcome, WcagRef, WorkspaceFinding } from './types'
import { wcag } from './wcag'

interface RuleMeta { rule: string; ruleName: string; category: CategoryId; wcag: WcagRef; alsoWcag?: WcagRef[]; why: string }

function ruleFor(check: A11yCheck, textMin: number): RuleMeta | null {
  switch (check.kind) {
    case 'text': return { rule: 'ds-text-contrast', ruleName: 'Text contrast', category: 'color-contrast', wcag: wcag(textMin >= 7 ? '1.4.6' : '1.4.3'), why: 'Low-contrast text is hard or impossible to read for people with low vision, and for anyone on a dim screen or in bright light.' }
    case 'large-text': return { rule: 'ds-large-text-contrast', ruleName: 'Large text contrast', category: 'color-contrast', wcag: wcag('1.4.3'), why: 'Large text (24px, or 19px bold) may use a lower ratio, but below 3:1 it is not readable for people with low vision.' }
    case 'ui': return { rule: 'ds-ui-contrast', ruleName: 'Control and graphic contrast', category: 'color-contrast', wcag: wcag('1.4.11'), why: 'People with low vision need to see where a control starts and ends, and to make out icons that carry meaning.' }
    case 'focus':
      return check.bgToken === 'focus.ring-offset'
        ? { rule: 'ds-focus-ring-offset', ruleName: 'Focus ring and offset differ', category: 'focus-visibility', wcag: wcag('2.4.7'), why: 'The two-layer focus indicator only stays visible on every fill when the ring and its offset are different colours.' }
        : { rule: 'ds-focus-ring-contrast', ruleName: 'Focus ring contrast', category: 'focus-visibility', wcag: wcag('1.4.11'), alsoWcag: [wcag('2.4.7')], why: 'Keyboard users find their place by the focus ring. If it blends into the surface behind it, they cannot tell which control is active.' }
    case 'disabled': return { rule: 'ds-disabled-contrast', ruleName: 'Disabled state contrast', category: 'color-contrast', wcag: wcag('1.4.3'), why: 'WCAG 1.4.3 exempts inactive controls, so this is never a failure. People still need to read a disabled label to understand what is unavailable; 3:1 is a recommended floor.' }
    case 'semantic':
      if (check.label.includes('primary-hover equals')) return null
      return { rule: 'ds-status-hue', ruleName: 'Status colours too alike', category: 'color-contrast', wcag: wcag('1.4.1'), why: 'People with colour-vision deficiency cannot tell these colours apart. That is only acceptable when every use also carries an icon or a text label, which tokens alone cannot show.' }
  }
}

const OUTCOME: Record<A11yCheck['status'], Outcome> = { pass: 'pass', warn: 'warning', fail: 'failure' }

function findingFor(ds: DesignSystem, theme: ThemeA11y, check: A11yCheck, textMin: number): WorkspaceFinding | null {
  const meta = ruleFor(check, textMin)
  if (!meta) return null
  const decorative = check.kind === 'ui' && check.status === 'warn' && check.ratio !== null
  const advisory = check.kind === 'disabled' || check.kind === 'semantic' || decorative
  let outcome = OUTCOME[check.status]
  if (advisory && outcome === 'failure') outcome = 'warning'
  const measured = check.ratio === null ? '' : `Measured ${check.ratio.toFixed(2)}:1; the floor is ${check.required}:1. `
  const raw = ds.themes.find((t) => t.id === theme.themeId)?.semantic
  const s = check.suggestion
  const suggestion = s
    ? `Set ${s.token} to ${s.value} (${s.resolved}) in ${theme.themeName}. The pair then measures ${s.ratio}:1.`
    : outcome === 'pass' ? undefined
      : check.kind === 'semantic' ? 'Make sure every status is also shown with an icon or a text label, or move one of the two hues further apart.'
        : `Change ${check.fgToken} or ${check.bgToken} in the Theme Builder until the pair reaches ${check.required}:1.`
  return {
    id: `ds:${theme.themeId}:${check.kind}:${check.fgToken}|${check.bgToken}`,
    source: 'design-system',
    category: meta.category, rule: meta.rule, ruleName: meta.ruleName, wcag: meta.wcag, alsoWcag: meta.alsoWcag,
    outcome, advisory: advisory || undefined,
    title: check.label,
    explanation: `${measured}${check.note} ${meta.why}`.trim(),
    suggestion,
    // Links go to the token the fix would change (a fill under a label, for example), otherwise to the foreground
    affected: { kind: 'token-pair', label: `${check.fgToken} on ${check.bgToken}`, href: `#/tokens?t=${encodeURIComponent(`color.${s?.token ?? check.fgToken}`)}`, themeId: theme.themeId, themeName: theme.themeName, token: s?.token ?? check.fgToken },
    contrast: check.kind === 'semantic' ? undefined : { fg: check.fg, bg: check.bg, ratio: check.ratio, required: check.required },
    fix: s && raw ? {
      themeId: theme.themeId, themeName: theme.themeName, token: s.token,
      before: raw[s.token] ?? '', beforeResolved: s.token === check.fgToken ? check.fg : check.bg, beforeRatio: check.ratio,
      value: s.value, resolved: s.resolved, ratio: s.ratio, against: s.token === check.fgToken ? check.bgToken : check.fgToken,
    } : undefined,
  }
}

const px = (v: string | undefined): number | null => { const m = v ? /^(-?\d+(?:\.\d+)?)px$/.exec(v.trim()) : null; return m ? Number(m[1]) : null }

/** Checks on dimension tokens; they hold for every theme, so they carry no theme */
function tokenFindings(ds: DesignSystem): WorkspaceFinding[] {
  const out: WorkspaceFinding[] = []
  const theme = ds.themes.find((t) => t.id === ds.activeThemeId) ?? ds.themes[0]
  if (!theme) return out

  const ringPath = resolvePath(ds, theme, 'focus.ring-width') ? 'focus.ring-width' : resolvePath(ds, theme, 'border.focus') ? 'border.focus' : null
  const ringWidth = ringPath ? px(resolvePath(ds, theme, ringPath)?.resolved) : null
  if (ringPath && ringWidth !== null) {
    const outcome: Outcome = ringWidth >= 2 ? 'pass' : ringWidth > 0 ? 'warning' : 'failure'
    out.push({
      id: 'ds:token:focus-ring-width', source: 'design-system', category: 'focus-visibility', rule: 'ds-focus-ring-width', ruleName: 'Focus ring width', wcag: wcag('2.4.7'),
      outcome, advisory: outcome === 'warning' || undefined,
      title: `${ringPath} is ${ringWidth}px`,
      explanation: outcome === 'pass' ? `The focus ring is ${ringWidth}px wide, thick enough to be noticed at a glance by keyboard users.`
        : outcome === 'warning' ? `The focus ring is ${ringWidth}px wide. It is visible, so 2.4.7 is met, but a ring thinner than 2px is easy to miss for people with low vision (2px is what 2.4.13 Focus Appearance, AAA, asks for).`
          : 'The focus ring has no width, so components that rely on this token show no focus indicator and keyboard users cannot see where they are.',
      suggestion: outcome === 'pass' ? undefined : `Set ${ringPath} to 2px or more.`,
      affected: { kind: 'token', label: ringPath, href: `#/tokens?t=${encodeURIComponent(ringPath)}` },
    })
  }

  for (const s of ds.sizing) {
    const isControl = /^control-(?!padding|gap)/.test(s.id) || s.id === 'touch-target'
    if (!isControl) continue
    const ok = s.value >= 24
    out.push({
      id: `ds:token:target-size:${s.id}`, source: 'design-system', category: 'interactive-semantics', rule: 'ds-target-size', ruleName: 'Control height against 24px target size', wcag: wcag('2.5.8'),
      outcome: ok ? 'pass' : 'warning',
      title: `sizing.${s.id} is ${s.value}px`,
      explanation: ok ? `Controls sized by this token are ${s.value}px tall, which meets the 24px minimum target height. Width and spacing still depend on the component.`
        : `Controls sized by this token are ${s.value}px tall, under the 24px minimum. Small targets are hard to hit for people with tremor or limited dexterity and on touch screens. The criterion still passes if each target has enough clear space around it, which tokens cannot show.`,
      suggestion: ok ? undefined : `Raise sizing.${s.id} to at least 24px, or make sure every control using it keeps a 24px clear area around its centre.`,
      affected: { kind: 'token', label: `sizing.${s.id}`, href: `#/tokens?t=${encodeURIComponent(`sizing.${s.id}`)}` },
    })
  }
  return out
}

/** All design-system findings. Pass `report` to reuse an audit that already ran. */
export function designSystemFindings(ds: DesignSystem, report: A11yReport = auditAccessibility(ds)): WorkspaceFinding[] {
  const out: WorkspaceFinding[] = []
  const seen = new Set<string>()
  for (const theme of report.themes) for (const check of theme.checks) {
    const f = findingFor(ds, theme, check, report.textMinimum)
    if (!f || seen.has(f.id)) continue
    seen.add(f.id)
    out.push(f)
  }
  out.push(...tokenFindings(ds))
  return out
}
