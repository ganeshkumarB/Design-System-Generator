/**
 * Product codebase findings. The static scanner reports problems only, so this
 * adapter never produces a pass: an empty list means "no issues found by the
 * rules that ran", not "the code passed".
 */
import type { CodeA11yFinding, ScanResult } from '../codebase/types'
import type { CategoryId, Outcome, WcagRef, WorkspaceFinding } from './types'
import { findWcag, wcag } from './wcag'

interface CodeRule { category: CategoryId; name: string; wcag: string; why: string }

/** Scanner rule slug → category, default criterion and the user impact */
export const CODE_RULES: Record<string, CodeRule> = {
  'img-alt': { category: 'image-alt', name: 'Images have alternative text', wcag: '1.1.1', why: 'Screen reader users hear nothing, or a file name, in place of the image.' },
  'control-name': { category: 'accessible-names', name: 'Controls have an accessible name', wcag: '4.1.2', why: 'Screen readers announce the control without saying what it does, and voice-control users cannot name it.' },
  'form-label': { category: 'form-labels', name: 'Form fields have a label', wcag: '3.3.2', why: 'People using a screen reader do not know what the field asks for.' },
  'interactive-semantics': { category: 'interactive-semantics', name: 'Interactive elements use the right element or role', wcag: '4.1.2', why: 'Assistive technology does not announce the element as something that can be operated.' },
  'link-href': { category: 'interactive-semantics', name: 'Links have a destination', wcag: '4.1.2', why: 'A link without a destination is announced as a link but cannot be followed, and may not take keyboard focus.' },
  'keyboard-handler': { category: 'keyboard', name: 'Mouse actions have a keyboard equivalent', wcag: '2.1.1', why: 'Keyboard and switch users cannot trigger the action.' },
  'positive-tabindex': { category: 'keyboard', name: 'No positive tabindex', wcag: '2.4.3', why: 'A positive tabindex pulls the element out of the natural order, so focus jumps around the page unpredictably.' },
  autofocus: { category: 'keyboard', name: 'No unexpected autofocus', wcag: '2.4.3', why: 'Moving focus on load drops screen reader users in the middle of the page without context.' },
  'dialog-semantics': { category: 'dialog-semantics', name: 'Dialogs have a role and a name', wcag: '4.1.2', why: 'Screen reader users are not told that a dialog opened or what it is about.' },
  'heading-order': { category: 'heading-hierarchy', name: 'Heading levels do not skip', wcag: '1.3.1', why: 'Screen reader users navigate by heading level; a skipped level reads as a missing section.' },
  'focus-visible': { category: 'focus-visibility', name: 'Focus indicator is not removed', wcag: '2.4.7', why: 'Keyboard users cannot see which element has focus.' },
  'error-message': { category: 'error-messaging', name: 'Errors are described and announced', wcag: '3.3.1', why: 'People are not told what went wrong or which field needs attention.' },
}

const KEYWORDS: Array<[RegExp, CategoryId]> = [
  [/contrast|colou?r/, 'color-contrast'], [/focus|outline/, 'focus-visibility'], [/key|tab|shortcut/, 'keyboard'], [/label|field|input|form/, 'form-labels'],
  [/dialog|modal/, 'dialog-semantics'], [/heading/, 'heading-hierarchy'], [/alt|img|image|svg/, 'image-alt'], [/error|invalid|alert|status/, 'error-messaging'], [/name|title|aria-label/, 'accessible-names'],
]
const CRITERION_CATEGORY: Record<string, CategoryId> = {
  '1.1.1': 'image-alt', '1.4.1': 'color-contrast', '1.4.3': 'color-contrast', '1.4.11': 'color-contrast', '2.1.1': 'keyboard', '2.1.2': 'keyboard', '2.4.3': 'keyboard',
  '2.4.7': 'focus-visibility', '2.4.11': 'focus-visibility', '2.4.6': 'heading-hierarchy', '3.3.1': 'error-messaging', '3.3.3': 'error-messaging', '4.1.3': 'error-messaging', '3.3.2': 'form-labels',
}

/** Category for a rule the table does not know: by the slug's words, then by its criterion, then the broadest bucket */
export function categoryForUnknownRule(rule: string, criterion: string): CategoryId {
  const slug = rule.toLowerCase()
  for (const [re, category] of KEYWORDS) if (re.test(slug)) return category
  return CRITERION_CATEGORY[criterion] ?? 'interactive-semantics'
}

const OUTCOME: Record<CodeA11yFinding['severity'], Outcome> = { fail: 'failure', warn: 'warning', manual: 'manual' }
const titleCase = (slug: string) => slug.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase())

export function codebaseFindings(scan: ScanResult | null | undefined): WorkspaceFinding[] {
  if (!scan || !Array.isArray(scan.a11y)) return []
  const names = new Map(scan.components.map((c) => [c.id, c.name]))
  const seen = new Set<string>()
  const out: WorkspaceFinding[] = []
  scan.a11y.forEach((f, i) => {
    const known = CODE_RULES[f.rule]
    const criterion: WcagRef = findWcag(f.wcag) ?? (known ? wcag(known.wcag) : { id: f.wcag || 'Not stated', name: 'Not a WCAG 2.2 criterion in this table', level: 'unknown' })
    let id = `cb:${f.id || `${f.file}:${f.line}:${f.column}:${f.rule}`}`
    if (seen.has(id)) id = `${id}#${i}`
    seen.add(id)
    const location = `${f.file}:${f.line}`
    out.push({
      id, source: 'codebase',
      category: known?.category ?? categoryForUnknownRule(f.rule, criterion.id),
      rule: f.rule, ruleName: known?.name ?? titleCase(f.rule),
      wcag: criterion,
      outcome: OUTCOME[f.severity] ?? 'manual',
      title: f.message,
      explanation: known ? `${known.why}${f.severity === 'manual' ? ' Source alone cannot decide this one, so it needs a person to check.' : ''}` : f.severity === 'manual' ? 'Source alone cannot decide this one, so it needs a person to check.' : 'Reported by the codebase scanner.',
      suggestion: f.suggestion || undefined,
      snippet: f.snippet || undefined,
      affected: {
        kind: 'source', label: location, file: f.file, line: f.line, column: f.column,
        componentId: f.component, componentName: f.component ? names.get(f.component) ?? f.component.split('#').pop() : undefined,
        href: f.component ? `#/cb-inventory?c=${encodeURIComponent(f.component)}` : undefined,
      },
    })
  })
  return out
}

/** GitHub link to the line, when the scan came from a repository */
export function githubBlobUrl(scan: ScanResult | null | undefined, file: string | undefined, line: number | undefined): string | null {
  const repo = scan?.source.repo
  if (!repo || !file) return null
  const path = file.split('/').map(encodeURIComponent).join('/')
  return `https://github.com/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/blob/${encodeURIComponent(repo.sha || repo.ref)}/${path}${line ? `#L${line}` : ''}`
}
