/**
 * WCAG 2.2 success criteria by id. Levels A and AA are complete (4.1.1 Parsing
 * was removed in 2.2); the AAA entries are the few this workspace mentions as
 * advisory. A rule cites a criterion only when it tests part of it.
 */
import type { WcagLevel, WcagRef } from './types'

const A: Array<[string, string]> = [
  ['1.1.1', 'Non-text Content'], ['1.2.1', 'Audio-only and Video-only (Prerecorded)'], ['1.2.2', 'Captions (Prerecorded)'], ['1.2.3', 'Audio Description or Media Alternative (Prerecorded)'],
  ['1.3.1', 'Info and Relationships'], ['1.3.2', 'Meaningful Sequence'], ['1.3.3', 'Sensory Characteristics'], ['1.4.1', 'Use of Color'], ['1.4.2', 'Audio Control'],
  ['2.1.1', 'Keyboard'], ['2.1.2', 'No Keyboard Trap'], ['2.1.4', 'Character Key Shortcuts'], ['2.2.1', 'Timing Adjustable'], ['2.2.2', 'Pause, Stop, Hide'], ['2.3.1', 'Three Flashes or Below Threshold'],
  ['2.4.1', 'Bypass Blocks'], ['2.4.2', 'Page Titled'], ['2.4.3', 'Focus Order'], ['2.4.4', 'Link Purpose (In Context)'],
  ['2.5.1', 'Pointer Gestures'], ['2.5.2', 'Pointer Cancellation'], ['2.5.3', 'Label in Name'], ['2.5.4', 'Motion Actuation'],
  ['3.1.1', 'Language of Page'], ['3.2.1', 'On Focus'], ['3.2.2', 'On Input'], ['3.2.6', 'Consistent Help'],
  ['3.3.1', 'Error Identification'], ['3.3.2', 'Labels or Instructions'], ['3.3.7', 'Redundant Entry'], ['4.1.2', 'Name, Role, Value'],
]
const AA: Array<[string, string]> = [
  ['1.2.4', 'Captions (Live)'], ['1.2.5', 'Audio Description (Prerecorded)'], ['1.3.4', 'Orientation'], ['1.3.5', 'Identify Input Purpose'],
  ['1.4.3', 'Contrast (Minimum)'], ['1.4.4', 'Resize Text'], ['1.4.5', 'Images of Text'], ['1.4.10', 'Reflow'], ['1.4.11', 'Non-text Contrast'], ['1.4.12', 'Text Spacing'], ['1.4.13', 'Content on Hover or Focus'],
  ['2.4.5', 'Multiple Ways'], ['2.4.6', 'Headings and Labels'], ['2.4.7', 'Focus Visible'], ['2.4.11', 'Focus Not Obscured (Minimum)'], ['2.5.7', 'Dragging Movements'], ['2.5.8', 'Target Size (Minimum)'],
  ['3.1.2', 'Language of Parts'], ['3.2.3', 'Consistent Navigation'], ['3.2.4', 'Consistent Identification'], ['3.3.3', 'Error Suggestion'], ['3.3.4', 'Error Prevention (Legal, Financial, Data)'], ['3.3.8', 'Accessible Authentication (Minimum)'],
  ['4.1.3', 'Status Messages'],
]
const AAA: Array<[string, string]> = [['1.4.6', 'Contrast (Enhanced)'], ['2.3.3', 'Animation from Interactions'], ['2.4.13', 'Focus Appearance'], ['2.5.5', 'Target Size (Enhanced)']]

const table = new Map<string, WcagRef>()
const add = (rows: Array<[string, string]>, level: WcagLevel) => { for (const [id, name] of rows) table.set(id, { id, name, level }) }
add(A, 'A'); add(AA, 'AA'); add(AAA, 'AAA')

export const WCAG_CRITERIA: WcagRef[] = [...table.values()].sort((a, b) => compareCriterionIds(a.id, b.id))

/** Numeric, part-wise order: 1.4.3 before 1.4.10 */
export function compareCriterionIds(a: string, b: string): number {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d
  }
  return 0
}

/** Criterion from the table; throws for ids the code itself references wrongly, so a typo fails in tests */
export function wcag(id: string): WcagRef {
  const c = table.get(id)
  if (!c) throw new Error(`Unknown WCAG 2.2 success criterion "${id}"`)
  return c
}

/** Lookup for ids that come from outside (the codebase scanner): null when the id is not a WCAG 2.2 criterion */
export function findWcag(id: string | undefined | null): WcagRef | null {
  return id ? table.get(id.trim()) ?? null : null
}

export const wcagLabel = (c: WcagRef) => (c.level === 'unknown' ? c.id : `${c.id} ${c.name} (${c.level})`)
