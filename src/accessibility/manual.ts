/**
 * Manual review checklist: checks that static analysis cannot decide. Each
 * item says what to check and how, and carries a status only a person sets.
 * Statuses are kept per design system and are never mixed into automated
 * results.
 */
import type { CategoryId, WcagRef } from './types'
import { wcag } from './wcag'

export type ManualStatus = 'not-reviewed' | 'pass' | 'fail' | 'na'
export const MANUAL_STATUSES: ManualStatus[] = ['not-reviewed', 'pass', 'fail', 'na']
export const MANUAL_STATUS_LABEL: Record<ManualStatus, string> = { 'not-reviewed': 'Not reviewed', pass: 'Pass', fail: 'Fail', na: 'Not applicable' }

/** `general` holds checks outside the ten automated categories (reflow, resize, motion, pointer) */
export type ManualCategory = CategoryId | 'general'

export interface ManualCheck {
  id: string
  category: ManualCategory
  title: string
  /** What to check and why it matters */
  what: string
  /** Two to four concrete steps */
  steps: string[]
  wcag: WcagRef
}

export interface ManualEntry { status: ManualStatus; note?: string; at?: string }
/** Check id → entry, for one design system */
export type ManualState = Record<string, ManualEntry>
/** Design system id → state */
export type ManualStore = Record<string, ManualState>

export const MANUAL_KEY = 'dsg.a11y.manual.v1'

export const MANUAL_CHECKS: ManualCheck[] = [
  { id: 'kb-all-operable', category: 'keyboard', wcag: wcag('2.1.1'), title: 'Every action works with the keyboard alone',
    what: 'People who cannot use a mouse must reach and operate every control, including menus, drag handles and custom widgets.',
    steps: ['Put the mouse aside and start at the top of a key screen.', 'Press Tab to move forward and Shift+Tab to move back through every control.', 'Operate each one with Enter, Space or the arrow keys.', 'Note anything you could do with the mouse but not with the keyboard.'] },
  { id: 'kb-order', category: 'keyboard', wcag: wcag('2.4.3'), title: 'Focus order follows the visual order',
    what: 'Focus that jumps around the screen disorients keyboard and screen reader users.',
    steps: ['Tab through a screen from top to bottom.', 'Watch where the focus ring goes after each press.', 'Fail the check if focus moves against the reading order or skips a visible control.'] },
  { id: 'kb-no-trap', category: 'keyboard', wcag: wcag('2.1.2'), title: 'Focus is never trapped',
    what: 'A component that takes focus and does not let go leaves keyboard users stuck.',
    steps: ['Tab into each embedded widget: editors, date pickers, menus, embedded frames.', 'Try to leave with Tab, Shift+Tab and Escape.', 'Fail the check if the only way out is the mouse or a page reload.'] },
  { id: 'focus-visible-everywhere', category: 'focus-visibility', wcag: wcag('2.4.7'), title: 'The focus indicator is visible on every control',
    what: 'Automated checks measure the focus ring token. They cannot see a ring clipped by overflow, hidden behind a neighbour or removed by a one-off style.',
    steps: ['Tab through each component in every theme.', 'Confirm a ring or an equally clear change appears on each stop.', 'Look closely at controls inside scroll areas, tables and cards with clipped corners.'] },
  { id: 'focus-not-obscured', category: 'focus-visibility', wcag: wcag('2.4.11'), title: 'Focused controls are not hidden by sticky content',
    what: 'Sticky headers, footers, toolbars and cookie banners can cover the control that has focus.',
    steps: ['Open a long page that has a sticky header or footer.', 'Tab forward to the end, then Shift+Tab back to the top.', 'Fail the check if a focused control is ever fully covered.'] },
  { id: 'dialog-focus', category: 'dialog-semantics', wcag: wcag('2.4.3'), title: 'Dialogs take focus on open and return it on close',
    what: 'If focus stays behind a dialog, keyboard users operate the page underneath without seeing it. If focus is lost on close, they start again from the top.',
    steps: ['Open each dialog, drawer and popover with the keyboard.', 'Confirm focus moves inside and Tab stays inside while it is open.', 'Close it with Escape and confirm focus returns to the control that opened it.'] },
  { id: 'names-meaningful', category: 'accessible-names', wcag: wcag('2.4.6'), title: 'Names and labels describe purpose',
    what: 'A name can exist and still be useless: "button", "click here", "icon". Only a person can judge whether a name makes sense out of context.',
    steps: ['List the controls on a key screen with a screen reader (rotor or elements list).', 'Read the names without looking at the screen.', 'Fail the check if any name does not tell you what the control does.'] },
  { id: 'label-in-name', category: 'accessible-names', wcag: wcag('2.5.3'), title: 'Accessible names contain the visible label',
    what: 'Voice-control users say what they see. If the accessible name differs from the visible text, the command does not work.',
    steps: ['Find controls that have both visible text and an accessible label.', 'Compare the two.', 'Fail the check if the visible words are missing from the accessible name.'] },
  { id: 'form-instructions', category: 'form-labels', wcag: wcag('3.3.2'), title: 'Required fields and formats are stated before input',
    what: 'People should know what is required and in what format before they submit, not after an error.',
    steps: ['Open each form.', 'Check that required fields are marked in text, not by colour alone.', 'Check that expected formats, such as dates, are shown next to the field.'] },
  { id: 'headings-structure', category: 'heading-hierarchy', wcag: wcag('1.3.1'), title: 'Headings outline each page',
    what: 'Automated checks see heading levels inside one component. Whether the assembled page has one clear outline needs a person.',
    steps: ['Open the headings list in a screen reader or a browser extension.', 'Read it as a table of contents.', 'Fail the check if sections are missing, levels are skipped or text is styled as a heading without being one.'] },
  { id: 'alt-quality', category: 'image-alt', wcag: wcag('1.1.1'), title: 'Alternative text is meaningful',
    what: 'Automated checks confirm that alternative text exists. They cannot tell whether it conveys what the image is there for, or whether a decorative image is wrongly announced.',
    steps: ['Review each informative image with its alternative text side by side.', 'Ask whether the text would let someone who cannot see the image do the same task.', 'Confirm decorative images are hidden from assistive technology.'] },
  { id: 'error-identify', category: 'error-messaging', wcag: wcag('3.3.1'), title: 'Error messages name the field and how to fix it',
    what: 'An error that says only "Invalid input" leaves people guessing, especially people with cognitive disabilities.',
    steps: ['Submit each form with empty and invalid values.', 'Check that each message names the field, says what is wrong and how to correct it.', 'Check that the message does not rely on colour alone.'] },
  { id: 'status-announced', category: 'error-messaging', wcag: wcag('4.1.3'), title: 'Status messages are announced',
    what: 'Toasts, inline validation, saved confirmations and result counts must reach screen reader users without moving focus.',
    steps: ['Turn on a screen reader.', 'Trigger a save, a validation error, a search and a toast.', 'Fail the check if nothing is announced when the message appears.'] },
  { id: 'contrast-in-context', category: 'color-contrast', wcag: wcag('1.4.3'), title: 'Text over images, gradients and overlays is readable',
    what: 'Automated checks measure solid token pairs. Text over photos, gradients, tints and translucent layers has to be judged where it is used.',
    steps: ['Find text placed on images, gradients or semi-transparent surfaces.', 'Measure the lowest-contrast area with a colour picker.', 'Fail the check if any part is under 4.5:1, or 3:1 for large text.'] },
  { id: 'color-not-only', category: 'color-contrast', wcag: wcag('1.4.1'), title: 'Colour is never the only cue',
    what: 'Status, selection, links in text and chart series must be distinguishable without colour.',
    steps: ['View key screens in greyscale (system colour filter).', 'Check statuses, selected items, required fields, links inside text and charts.', 'Fail the check if any meaning disappears.'] },
  { id: 'roles-announced', category: 'interactive-semantics', wcag: wcag('4.1.2'), title: 'Custom widgets announce role, state and value',
    what: 'Tabs, switches, accordions, comboboxes and trees must tell assistive technology what they are and what state they are in.',
    steps: ['Operate each custom widget with a screen reader running.', 'Listen for the role (tab, switch, menu) and the state (selected, expanded, checked).', 'Change the state and confirm the new state is announced.'] },
  { id: 'reflow-320', category: 'general', wcag: wcag('1.4.10'), title: 'Content reflows at 320px without two-way scrolling',
    what: 'People who zoom to 400% get a 320px wide viewport. They should not have to scroll sideways to read.',
    steps: ['Set the browser width to 1280px and zoom to 400%, or resize to 320px wide.', 'Read each key screen.', 'Fail the check if content is cut off or needs horizontal scrolling. Data tables, maps and diagrams are excepted.'] },
  { id: 'resize-200', category: 'general', wcag: wcag('1.4.4'), title: 'Text resizes to 200% without loss',
    what: 'People with low vision enlarge text. Layouts with fixed heights clip or overlap it.',
    steps: ['Zoom the browser to 200%.', 'Check navigation, forms, tables and dialogs.', 'Fail the check if text is clipped, overlaps or controls become unreachable.'] },
  { id: 'reduced-motion', category: 'general', wcag: wcag('2.3.3'), title: 'Motion respects the reduced motion setting',
    what: 'Large or parallax motion can cause dizziness and nausea for people with vestibular disorders. This criterion is level AAA, so treat it as recommended practice rather than part of an AA claim.',
    steps: ['Turn on "Reduce motion" in the operating system.', 'Reload and use transitions, page changes and loading states.', 'Fail the check if non-essential animation still plays.'] },
  { id: 'drag-alternative', category: 'general', wcag: wcag('2.5.7'), title: 'Dragging has a single-pointer alternative',
    what: 'People who cannot hold and drag need another way to reorder, resize or move things.',
    steps: ['List every drag interaction: reordering, sliders, resizing, kanban cards.', 'Try to do the same thing with single clicks or the keyboard.', 'Fail the check if dragging is the only way.'] },
  { id: 'target-size', category: 'general', wcag: wcag('2.5.8'), title: 'Pointer targets are at least 24 by 24px',
    what: 'Automated checks compare control height tokens with 24px. Icon buttons, table row actions, close buttons and inline links have to be measured where they are used.',
    steps: ['Inspect the smallest targets on dense screens with the browser tools.', 'Measure width and height.', 'Fail the check if a target is under 24 by 24px and has no 24px clear area around its centre. Links inside sentences are excepted.'] },
  { id: 'screen-reader-flows', category: 'general', wcag: wcag('4.1.2'), title: 'Key flows work with a screen reader',
    what: 'A full pass with assistive technology finds what no single rule does: confusing order, missing announcements, unlabeled regions.',
    steps: ['Pick the three most used flows.', 'Complete each with VoiceOver and Safari, or NVDA and Firefox, without looking at the screen where you can.', 'Record every point where you were unsure what happened.'] },
]

const VALID = new Set<string>(MANUAL_STATUSES)

/** Stored state made safe: unknown shapes and statuses are dropped */
export function sanitizeManualStore(raw: unknown): ManualStore {
  const out: ManualStore = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [systemId, state] of Object.entries(raw as Record<string, unknown>)) {
    if (!state || typeof state !== 'object' || Array.isArray(state)) continue
    const clean: ManualState = {}
    for (const [checkId, entry] of Object.entries(state as Record<string, unknown>)) {
      const e = entry as Partial<ManualEntry> | null
      if (!e || typeof e !== 'object' || typeof e.status !== 'string' || !VALID.has(e.status)) continue
      clean[checkId] = { status: e.status, note: typeof e.note === 'string' && e.note ? e.note : undefined, at: typeof e.at === 'string' ? e.at : undefined }
    }
    out[systemId] = clean
  }
  return out
}

export const manualStatusOf = (state: ManualState | undefined, checkId: string): ManualStatus => state?.[checkId]?.status ?? 'not-reviewed'

/** New store with one entry changed; an entry back at "not reviewed" with no note is removed */
export function setManualEntry(store: ManualStore, systemId: string, checkId: string, patch: Partial<ManualEntry>, now = new Date().toISOString()): ManualStore {
  const state = { ...(store[systemId] ?? {}) }
  const next: ManualEntry = { ...(state[checkId] ?? { status: 'not-reviewed' as const }), ...patch, at: now }
  if (!next.note) delete next.note
  if (next.status === 'not-reviewed' && !next.note) delete state[checkId]
  else state[checkId] = next
  return { ...store, [systemId]: state }
}

export interface ManualProgress { total: number; reviewed: number; pass: number; fail: number; na: number; notReviewed: number }

export function manualProgress(state: ManualState | undefined, checks: ManualCheck[] = MANUAL_CHECKS): ManualProgress {
  const p: ManualProgress = { total: checks.length, reviewed: 0, pass: 0, fail: 0, na: 0, notReviewed: 0 }
  for (const c of checks) {
    const s = manualStatusOf(state, c.id)
    if (s === 'pass') p.pass++
    else if (s === 'fail') p.fail++
    else if (s === 'na') p.na++
    else p.notReviewed++
  }
  p.reviewed = p.total - p.notReviewed
  return p
}
