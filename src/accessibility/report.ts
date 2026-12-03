/**
 * Accessibility report exports. Both formats list automated findings and the
 * manual checklist, and label which is which. Neither states or implies WCAG
 * conformance.
 */
import { CATEGORIES, CATEGORY_NAME, OUTCOME_LABEL, SOURCES, SOURCE_LABEL, type WorkspaceFinding } from './types'
import { MANUAL_CHECKS, MANUAL_STATUS_LABEL, manualStatusOf, type ManualCheck, type ManualState } from './manual'
import { summarize } from './summary'

export const COVERAGE_NOTE = 'Automated checks cover only part of WCAG 2.2 AA. Passing them does not mean the product conforms.'

export interface ReportInput {
  systemName: string
  findings: WorkspaceFinding[]
  manual: ManualState | undefined
  /** Label of the scanned codebase, when one is connected */
  codebaseLabel?: string | null
  generatedAt?: string
  checks?: ManualCheck[]
}

const affectedText = (f: WorkspaceFinding) => {
  const a = f.affected
  const where = a.kind === 'source' ? `${a.label}${a.componentName ? ` (${a.componentName})` : ''}` : a.label
  return a.themeName ? `${where} [${a.themeName}]` : where
}
const cell = (s: string | undefined) => (s ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ')

export function workspaceReportMarkdown(input: ReportInput): string {
  const checks = input.checks ?? MANUAL_CHECKS
  const s = summarize(input.findings, input.manual, checks)
  const at = input.generatedAt ?? new Date().toISOString()
  const lines: string[] = [
    `# Accessibility report: ${input.systemName}`, '',
    `Generated ${at}. Sources: design system, generated components${input.codebaseLabel ? `, product codebase (${input.codebaseLabel})` : ''}.`, '',
    `> ${COVERAGE_NOTE} This report is not a statement of WCAG conformance.`, '',
    '## Automated checks', '',
    `${s.totals.failure} failures, ${s.totals.warning} warnings, ${s.totals.pass} passed, ${s.scannerManual} flagged for manual review by the code scanner.`, '',
    '| Source | Failures | Warnings | Needs manual review | Passed |', '|---|---|---|---|---|',
    ...SOURCES.map((src) => `| ${SOURCE_LABEL[src]} | ${s.bySource[src].failure} | ${s.bySource[src].warning} | ${s.bySource[src].manual} | ${src === 'codebase' ? 'Not counted' : s.bySource[src].pass} |`), '',
    'Product codebase checks list issues found. Passes are not counted for the codebase.', '',
    '| Category | Failures | Warnings | Passed |', '|---|---|---|---|',
    ...CATEGORIES.map((c) => `| ${c.name} | ${s.byCategory[c.id].failure} | ${s.byCategory[c.id].warning} | ${s.byCategory[c.id].pass} |`), '',
  ]
  for (const src of SOURCES) {
    const issues = input.findings.filter((f) => f.source === src && f.outcome !== 'pass')
    lines.push(`## ${SOURCE_LABEL[src]}`, '')
    if (!issues.length) { lines.push(src === 'codebase' && !input.codebaseLabel ? 'No codebase connected.' : 'No issues found by the automated checks that ran.', ''); continue }
    lines.push('| Outcome | Category | WCAG | Finding | Affected | Suggested correction |', '|---|---|---|---|---|---|')
    for (const f of issues) lines.push(`| ${OUTCOME_LABEL[f.outcome]}${f.advisory ? ' (advisory)' : ''} | ${CATEGORY_NAME[f.category]} | ${f.wcag.id} ${cell(f.wcag.name)} | ${cell(f.title)} | ${cell(affectedText(f))} | ${cell(f.suggestion)} |`)
    lines.push('')
  }
  lines.push('## Manual review (set by a reviewer, not automated)', '', `${s.manualReview.reviewed} of ${s.manualReview.total} reviewed: ${s.manualReview.pass} pass, ${s.manualReview.fail} fail, ${s.manualReview.na} not applicable, ${s.manualReview.notReviewed} not reviewed.`, '', '| Status | Check | WCAG | Note |', '|---|---|---|---|')
  for (const c of checks) lines.push(`| ${MANUAL_STATUS_LABEL[manualStatusOf(input.manual, c.id)]} | ${cell(c.title)} | ${c.wcag.id} ${cell(c.wcag.name)} (${c.wcag.level}) | ${cell(input.manual?.[c.id]?.note)} |`)
  lines.push('')
  return lines.join('\n')
}

/** Quote a CSV cell; cells a spreadsheet would run as a formula are neutralised, because source snippets and messages are untrusted text */
export function csvCell(value: string | number | undefined | null): string {
  let s = value === undefined || value === null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export const CSV_COLUMNS = ['type', 'source', 'category', 'wcag', 'criterion', 'level', 'outcome', 'advisory', 'rule', 'finding', 'affected', 'theme', 'file', 'line', 'suggestion', 'note'] as const

export function workspaceReportCsv(input: ReportInput): string {
  const checks = input.checks ?? MANUAL_CHECKS
  const rows: string[] = [CSV_COLUMNS.join(',')]
  for (const f of input.findings) {
    rows.push([
      'automated', SOURCE_LABEL[f.source], CATEGORY_NAME[f.category], f.wcag.id, f.wcag.name, f.wcag.level, OUTCOME_LABEL[f.outcome], f.advisory ? 'yes' : '', f.rule, f.title,
      f.affected.kind === 'source' ? f.affected.componentName ?? f.affected.label : f.affected.label, f.affected.themeName, f.affected.file, f.affected.line, f.suggestion, '',
    ].map(csvCell).join(','))
  }
  for (const c of checks) {
    rows.push([
      'manual review', 'Reviewer', c.category === 'general' ? 'General' : CATEGORY_NAME[c.category], c.wcag.id, c.wcag.name, c.wcag.level, MANUAL_STATUS_LABEL[manualStatusOf(input.manual, c.id)], '', c.id, c.title,
      '', '', '', '', '', input.manual?.[c.id]?.note,
    ].map(csvCell).join(','))
  }
  return `${rows.join('\r\n')}\r\n`
}
