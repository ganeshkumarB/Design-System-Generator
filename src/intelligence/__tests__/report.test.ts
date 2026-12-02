import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { runAudit } from '../index'
import { healthReportJson, healthReportMarkdown } from '../report'

describe('health report', () => {
  const ds = createExampleSystem()
  const result = runAudit(ds, { css: readFileSync('src/styles/preview.css', 'utf8') })

  it('renders all eleven sections in order with real numbers', () => {
    const md = healthReportMarkdown(ds, result)
    const headings = [...md.matchAll(/^## (\d+)\. /gm)].map((m) => Number(m[1]))
    expect(headings).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    expect(md).toContain(`**${result.scores.overall}/100**`)
    for (const c of result.scores.categories) expect(md).toContain(`| ${c.label} | ${c.score} |`)
  })

  it('exports valid JSON carrying the audit and dismissed flags', () => {
    const dismissed = new Set(result.recommendations.slice(0, 1).map((r) => r.id))
    const parsed = JSON.parse(healthReportJson(ds, result, dismissed)) as { audit: { recommendations: Array<{ id: string; dismissed: boolean }>; scores: { overall: number } } }
    expect(parsed.audit.scores.overall).toBe(result.scores.overall)
    if (result.recommendations.length) expect(parsed.audit.recommendations[0].dismissed).toBe(true)
  })
})
