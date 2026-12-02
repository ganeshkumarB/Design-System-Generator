/** Health report renderers: Markdown for people, JSON for pipelines */
import type { DesignSystem } from '../types/designSystem'
import type { AuditResult, AuditCategory, Severity } from './types/audit.types'

export const CATEGORY_LABEL: Record<AuditCategory, string> = {
  color: 'Colour system', typography: 'Typography', spacing: 'Spacing', 'radius-elevation': 'Radius and elevation', components: 'Components', tokens: 'Token consistency', accessibility: 'Accessibility',
}
export const SEVERITY_LABEL: Record<Severity, string> = { critical: 'Critical', warning: 'Warning', suggestion: 'Suggestion' }

const grade = (score: number) => (score >= 90 ? 'excellent' : score >= 75 ? 'good' : score >= 60 ? 'needs attention' : 'poor')

export function healthReportMarkdown(ds: DesignSystem, r: AuditResult, dismissed: ReadonlySet<string> = new Set()): string {
  const active = r.recommendations.filter((x) => !dismissed.has(x.id))
  const lines: string[] = [
    `# Design system health report · ${ds.name}`,
    '',
    `Audited ${new Date(r.at).toLocaleString()} · version ${ds.version} · ${r.issues.length} issues (${r.counts.critical} critical, ${r.counts.warning} warnings, ${r.counts.suggestion} suggestions) · ${r.durationMs} ms`,
    '',
    '## 1. Executive summary',
    '',
    `${ds.name} scores **${r.scores.overall}/100** (${grade(r.scores.overall)}). ${r.counts.critical === 0 ? 'No critical issues were found.' : `${r.counts.critical} critical issue${r.counts.critical === 1 ? '' : 's'} need${r.counts.critical === 1 ? 's' : ''} attention first.`} The weakest area is ${[...r.scores.categories].sort((a, b) => a.score - b.score)[0]?.label.toLowerCase() ?? 'none'}; the strongest is ${[...r.scores.categories].sort((a, b) => b.score - a.score)[0]?.label.toLowerCase() ?? 'none'}. ${active.filter((x) => x.fix).length} recommendation${active.filter((x) => x.fix).length === 1 ? '' : 's'} can be applied with one click.`,
    '',
    'Scores are computed from the audit findings only. Colour checks are necessary but not sufficient for accessibility; this report is not a WCAG compliance statement.',
    '',
    '## 2. Overall health score',
    '',
    '| Category | Score | How it was computed |',
    '|---|---|---|',
    ...r.scores.categories.map((c) => `| ${c.label} | ${c.score} | ${c.detail} |`),
    '',
    `Formula: ${r.scores.formula}`,
    '',
  ]
  const section = (n: number, title: string, cats: AuditCategory[]) => {
    const issues = r.issues.filter((i) => cats.includes(i.category))
    lines.push(`## ${n}. ${title}`, '')
    if (!issues.length) { lines.push('No issues found.', ''); return }
    lines.push(`${issues.length} finding${issues.length === 1 ? '' : 's'}.`, '')
    for (const i of issues) lines.push(`- **${SEVERITY_LABEL[i.severity]} · ${i.title}**${i.themeId ? ` (${i.themeId})` : ''}: ${i.description} _Why it matters:_ ${i.whyItMatters} _Recommendation:_ ${i.recommendation}`)
    lines.push('')
  }
  section(3, 'Colour system findings', ['color'])
  section(4, 'Typography findings', ['typography'])
  section(5, 'Spacing findings', ['spacing', 'radius-elevation'])
  section(6, 'Component findings', ['components'])
  section(7, 'Accessibility findings', ['accessibility'])
  section(8, 'Token consistency findings', ['tokens'])

  const criticals = r.issues.filter((i) => i.severity === 'critical')
  lines.push('## 9. Critical issues', '')
  if (!criticals.length) lines.push('None.', '')
  else { for (const i of criticals) lines.push(`- **${i.title}**: ${i.description} Affects ${i.affected.map((a) => `\`${a.label}\``).join(', ')}.`); lines.push('') }

  lines.push('## 10. Recommendations', '')
  if (!active.length) lines.push('None open.', '')
  else {
    lines.push('| Priority | Recommendation | Impact | Effort | Auto-fix |', '|---|---|---|---|---|')
    for (const x of active) lines.push(`| ${SEVERITY_LABEL[x.severity]} | ${x.title}: ${x.summary} | ${x.impact} | ${x.effort} | ${x.fix ? 'yes' : 'no'} |`)
    lines.push('')
  }

  lines.push('## 11. Suggested improvement priorities', '')
  const order = (x: { severity: Severity; impact: string; effort: string }) => (x.severity === 'critical' ? 0 : x.severity === 'warning' ? 10 : 20) + (x.impact === 'high' ? 0 : x.impact === 'medium' ? 3 : 6) + (x.effort === 'low' ? 0 : x.effort === 'medium' ? 1 : 2)
  const prioritised = [...active].sort((a, b) => order(a) - order(b)).slice(0, 10)
  if (!prioritised.length) lines.push('Nothing to prioritise; keep the audit in your release checklist.', '')
  else prioritised.forEach((x, i) => lines.push(`${i + 1}. **${x.title}** — ${x.summary} (${x.impact} impact, ${x.effort} effort${x.fix ? ', one-click fix available' : ''})`))
  lines.push('', `## Token statistics`, '', `| Metric | Count |`, `|---|---|`, ...Object.entries(r.tokenStats).map(([k, v]) => `| ${k.replace(/([A-Z])/g, ' $1').toLowerCase()} | ${v} |`), '')
  return lines.join('\n')
}

export function healthReportJson(ds: DesignSystem, r: AuditResult, dismissed: ReadonlySet<string> = new Set()): string {
  return JSON.stringify({ $format: 'dsg-audit', $formatVersion: 1, system: { id: ds.id, name: ds.name, version: ds.version }, audit: { ...r, recommendations: r.recommendations.map((x) => ({ ...x, dismissed: dismissed.has(x.id) })) } }, null, 2) + '\n'
}
