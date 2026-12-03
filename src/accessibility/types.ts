/**
 * Normalised finding model for the Accessibility Workspace. Three adapters
 * (design system, generated components, product codebase) and the manual
 * checklist all produce these shapes; the page, the summary and the exports
 * read nothing else. Every finding is the result of a check that ran on real
 * data: adapters never estimate, sample or fill in counts.
 */

export type Outcome = 'pass' | 'warning' | 'failure' | 'manual'
export const OUTCOMES: Outcome[] = ['failure', 'warning', 'manual', 'pass']
export const OUTCOME_LABEL: Record<Outcome, string> = { pass: 'Passed', warning: 'Warning', failure: 'Failure', manual: 'Needs manual review' }

export type FindingSource = 'design-system' | 'generated-component' | 'codebase'
export const SOURCES: FindingSource[] = ['design-system', 'generated-component', 'codebase']
export const SOURCE_LABEL: Record<FindingSource, string> = { 'design-system': 'Design system', 'generated-component': 'Generated components', codebase: 'Product codebase' }

export type CategoryId =
  | 'color-contrast' | 'keyboard' | 'focus-visibility' | 'accessible-names' | 'form-labels'
  | 'dialog-semantics' | 'heading-hierarchy' | 'interactive-semantics' | 'image-alt' | 'error-messaging'

export const CATEGORIES: Array<{ id: CategoryId; name: string }> = [
  { id: 'color-contrast', name: 'Color contrast' },
  { id: 'keyboard', name: 'Keyboard navigation' },
  { id: 'focus-visibility', name: 'Focus visibility' },
  { id: 'accessible-names', name: 'Accessible names' },
  { id: 'form-labels', name: 'Form labels' },
  { id: 'dialog-semantics', name: 'Dialog semantics' },
  { id: 'heading-hierarchy', name: 'Heading hierarchy' },
  { id: 'interactive-semantics', name: 'Interactive semantics' },
  { id: 'image-alt', name: 'Image alternative text' },
  { id: 'error-messaging', name: 'Error messaging' },
]
export const CATEGORY_NAME = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.name])) as Record<CategoryId, string>

/** `unknown` only for criterion ids a scanner reported that are not in the WCAG 2.2 table */
export type WcagLevel = 'A' | 'AA' | 'AAA' | 'unknown'
export interface WcagRef { id: string; name: string; level: WcagLevel }

export type AffectedKind = 'token-pair' | 'token' | 'component' | 'source'
export interface Affected {
  kind: AffectedKind
  /** What the user recognises: `text.primary on surface.default`, a component name, `src/Button.tsx:12` */
  label: string
  /** In-app deep link to the affected item */
  href?: string
  themeId?: string
  themeName?: string
  /** Semantic token to open in the Theme Builder (design-system colour findings) */
  token?: string
  file?: string
  line?: number
  column?: number
  componentId?: string
  componentName?: string
  /** True for components of the built-in generated library (as opposed to saved custom components) */
  builtIn?: boolean
}

/** Quick fix the design-system engine offers: one semantic token moved to a shade that meets the floor */
export interface FindingFix {
  themeId: string
  themeName: string
  token: string
  /** Current raw value and colour of the token */
  before: string
  beforeResolved: string
  beforeRatio: number | null
  /** Proposed raw value, its colour and the ratio it yields */
  value: string
  resolved: string
  ratio: number
  /** The other token of the pair */
  against: string
}

export interface ContrastDetail { fg: string; bg: string; ratio: number | null; required: number }

export interface WorkspaceFinding {
  id: string
  source: FindingSource
  category: CategoryId
  /** Stable rule id, e.g. `ds-text-contrast`, `cmp-form-label`, `img-alt` */
  rule: string
  /** Short rule name used for grouping */
  ruleName: string
  wcag: WcagRef
  /** Other criteria the same check bears on */
  alsoWcag?: WcagRef[]
  outcome: Outcome
  /** True when the check goes beyond what WCAG requires (exempt or recommended-only); never a failure */
  advisory?: boolean
  title: string
  /** Plain language: what was found and why it matters to a user */
  explanation: string
  suggestion?: string
  /** Offending source or a code-level correction, shown in monospace and copyable */
  snippet?: string
  affected: Affected
  fix?: FindingFix
  contrast?: ContrastDetail
}
