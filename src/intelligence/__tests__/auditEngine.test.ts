import { describe, expect, it } from 'vitest'
import { createExampleSystem } from '../../engine/generator'
import { resolveTokenValue } from '../../engine/resolve'
import { contrastRatio } from '../../engine/color'
import { applyFix, fixPreview, runAudit } from '../index'
import type { AuditIssue, Fix } from '../types/audit.types'
import { brokenSystem, options } from './fixtures'

const byRule = (issues: AuditIssue[], ruleId: string) => issues.filter((i) => i.ruleId === ruleId)
const affectedIds = (i: AuditIssue) => i.affected.map((a) => a.id)

describe('runAudit on a deliberately broken system', () => {
  const ds = brokenSystem()
  const result = runAudit(ds, options)
  const { issues, recommendations } = result
  const fixFor = (issue: AuditIssue): Fix | undefined => recommendations.find((r) => r.issueId === issue.id)?.fix

  it('finds the duplicated shade across families', () => {
    const hits = byRule(issues, 'color.duplicate-shade')
    expect(hits).toHaveLength(1)
    expect(hits[0].severity).toBe('warning')
    expect(affectedIds(hits[0])).toEqual(expect.arrayContaining(['color.primary.500', 'color.secondary.500']))
    expect(hits[0].description).toContain(ds.colors[0].scale['500'])
  })

  it('finds the near-identical neutral shades', () => {
    const hits = byRule(issues, 'color.near-duplicate-shade')
    expect(hits.length).toBeGreaterThanOrEqual(1)
    const neutral = hits.find((h) => affectedIds(h).includes('color.neutral.400'))!
    expect(neutral.severity).toBe('warning')
    expect(affectedIds(neutral)).toEqual(expect.arrayContaining(['color.neutral.400', 'color.neutral.500']))
    expect(neutral.evidence?.distance).toBeLessThan(0.012)
  })

  it('reports the failing tertiary text contrast in dark as critical with a passing shade fix', () => {
    const hit = byRule(issues, 'color.contrast').find((i) => i.themeId === 'dark' && affectedIds(i).includes('color.text.tertiary'))!
    expect(hit).toBeDefined()
    expect(hit.severity).toBe('critical')
    expect(hit.category).toBe('accessibility')
    expect(hit.evidence).toMatchObject({ required: 4.5, themeId: 'dark' })
    expect(Number(hit.evidence?.ratio)).toBeLessThan(4.5)
    expect(hit.description).toMatch(/\d\.\d\d:1/)
    const fix = fixFor(hit)
    expect(fix).toMatchObject({ kind: 'set-semantic', themeId: 'dark', token: 'text.tertiary', from: 'neutral.700' })
  })

  it('flags the hover state that equals its base, with a one-step fix', () => {
    const hits = byRule(issues, 'color.missing-interactive-state').filter((i) => i.themeId === 'light')
    expect(hits).toHaveLength(1)
    expect(hits[0].severity).toBe('warning')
    expect(affectedIds(hits[0])).toEqual(expect.arrayContaining(['color.interactive.primary-hover', 'color.interactive.primary']))
    expect(fixFor(hits[0])).toMatchObject({ kind: 'set-semantic', themeId: 'light', token: 'interactive.primary-hover' })
  })

  it('reports the contract token missing from the dark theme as critical', () => {
    const hits = byRule(issues, 'color.missing-semantic-token')
    expect(hits).toHaveLength(1)
    expect(hits[0].severity).toBe('critical')
    expect(hits[0].themeId).toBe('dark')
    expect(affectedIds(hits[0])).toContain('color.focus.ring')
  })

  it('flags the 13px spacing token as off-grid and arbitrary', () => {
    const grid = byRule(issues, 'spacing.off-grid')
    expect(grid).toHaveLength(1)
    expect(grid[0].severity).toBe('warning')
    expect(affectedIds(grid[0])).toEqual(['spacing.3.25'])
    expect(grid[0].evidence).toMatchObject({ value: 13, grid: 4, nearest: 12 })
    expect(fixFor(grid[0])).toEqual({ kind: 'remove-spacing', id: 'space-13', value: 13 })
    const arbitrary = byRule(issues, 'spacing.arbitrary-value')
    expect(arbitrary).toHaveLength(1)
    expect(affectedIds(arbitrary[0])).toEqual(['spacing.3.25'])
  })

  it('flags the duplicate radius', () => {
    const hits = byRule(issues, 'radius.duplicate')
    expect(hits).toHaveLength(1)
    expect(hits[0].severity).toBe('warning')
    expect(hits[0].category).toBe('radius-elevation')
    expect(affectedIds(hits[0])).toEqual(expect.arrayContaining(['radius.xl', 'radius.xxl']))
  })

  it('reports the broken component token reference as critical with the generator default as fix', () => {
    const hits = byRule(issues, 'tokens.broken-reference')
    expect(hits).toHaveLength(1)
    expect(hits[0].severity).toBe('critical')
    expect(affectedIds(hits[0])).toEqual(expect.arrayContaining(['button.radius', 'radius.nope']))
    expect(fixFor(hits[0])).toEqual({ kind: 'set-component-token', id: 'button-radius', from: '{radius.nope}', to: '{radius.md}' })
  })

  it('flags the custom token whose literal equals a shade and offers the reference', () => {
    const hit = byRule(issues, 'tokens.hardcoded-value').find((i) => affectedIds(i).includes('brand.accent'))!
    expect(hit).toBeDefined()
    expect(hit.severity).toBe('warning')
    expect(affectedIds(hit)).toContain('color.primary.600')
    expect(fixFor(hit)).toEqual({ kind: 'set-custom-token', id: 'ct-accent', from: ds.colors[0].scale['600'], to: '{color.primary.600}' })
  })

  it('flags the badly named custom token', () => {
    const hits = byRule(issues, 'tokens.naming')
    expect(hits).toHaveLength(1)
    expect(hits[0].severity).toBe('suggestion')
    expect(affectedIds(hits[0])).toEqual(['Brand_Hero'])
  })

  it('flags the heading that is smaller than body as a hierarchy inversion', () => {
    const hits = byRule(issues, 'type.hierarchy-inversion')
    expect(hits.length).toBeGreaterThanOrEqual(1)
    expect(hits.some((h) => affectedIds(h).includes('text.h3.size'))).toBe(true)
    expect(hits[0].severity).toBe('warning')
    expect(byRule(issues, 'type.off-scale-size').some((h) => affectedIds(h).includes('text.h3.size'))).toBe(true)
  })

  it('reports the zero line height as critical with a fix', () => {
    const hits = byRule(issues, 'type.missing-line-height')
    expect(hits).toHaveLength(1)
    expect(hits[0].severity).toBe('critical')
    expect(affectedIds(hits[0])).toEqual(['text.caption.line-height'])
    expect(fixFor(hits[0])).toEqual({ kind: 'set-type-style', styleId: 'caption', prop: 'lineHeight', from: 0, to: 1.5 })
  })

  it('flags the collapsed text hierarchy in the light theme', () => {
    const hits = byRule(issues, 'tokens.duplicate-text-mapping')
    expect(hits).toHaveLength(1)
    expect(hits[0].themeId).toBe('light')
    expect(affectedIds(hits[0])).toEqual(expect.arrayContaining(['color.text.primary', 'color.text.secondary']))
  })

  it('produces stable issue and audit ids across runs', () => {
    const again = runAudit(brokenSystem(), options)
    expect(again.issues.map((i) => i.id)).toEqual(issues.map((i) => i.id))
    expect(again.id).toBe(result.id)
    expect(new Set(issues.map((i) => i.id)).size).toBe(issues.length)
  })

  it('marks token rows as broken, hardcoded, duplicate, naming and unused', () => {
    const statuses = new Set(result.tokenRows.map((r) => r.status))
    expect(statuses).toContain('broken')
    expect(statuses).toContain('hardcoded')
    expect(statuses).toContain('duplicate')
    expect(statuses).toContain('naming')
    expect(statuses).toContain('unused')
    const broken = result.tokenRows.find((r) => r.path === 'button.radius')!
    expect(broken.status).toBe('broken')
    expect(broken.issueIds.length).toBeGreaterThan(0)
    expect(result.tokenStats.brokenReferences).toBeGreaterThanOrEqual(1)
    expect(result.tokenStats.hardcodedValues).toBeGreaterThanOrEqual(1)
    expect(result.tokenStats.total).toBe(result.tokenRows.length)
  })

  it('counts issues consistently', () => {
    expect(result.counts.total).toBe(issues.length)
    expect(result.counts.critical + result.counts.warning + result.counts.suggestion).toBe(issues.length)
    expect(Object.values(result.counts.byCategory).reduce((a, b) => a + b, 0)).toBe(issues.length)
    expect(recommendations).toHaveLength(issues.length)
  })

  it('honours rule overrides', () => {
    const r = runAudit(ds, { ...options, rules: { 'spacing.off-grid': { enabled: false }, 'color.near-duplicate-shade': { params: { threshold: 0.0001 } } } })
    expect(byRule(r.issues, 'spacing.off-grid')).toHaveLength(0)
    expect(byRule(r.issues, 'color.near-duplicate-shade')).toHaveLength(0)
  })
})

describe('applyFix', () => {
  const ds = brokenSystem()
  const result = runAudit(ds, options)
  const issue = result.issues.find((i) => i.ruleId === 'color.contrast' && i.themeId === 'dark' && i.affected.some((a) => a.id === 'color.text.tertiary'))!
  const fix = result.recommendations.find((r) => r.issueId === issue.id)!.fix as Extract<Fix, { kind: 'set-semantic' }>

  it('makes the failing pair pass and changes nothing else', () => {
    const before = JSON.stringify(ds)
    const fixed = applyFix(ds, fix)
    expect(JSON.stringify(ds)).toBe(before)
    const dark = fixed.themes.find((t) => t.id === 'dark')!
    expect(dark.semantic['text.tertiary']).toBe(fix.to)
    const ratio = contrastRatio(resolveTokenValue(dark.semantic['text.tertiary'], fixed.colors), resolveTokenValue(dark.semantic['background.canvas'], fixed.colors))
    expect(ratio).toBeGreaterThanOrEqual(4.5)
    const after = runAudit(fixed, options)
    expect(after.issues.some((i) => i.ruleId === 'color.contrast' && i.themeId === 'dark' && i.affected.some((a) => a.id === 'color.text.tertiary'))).toBe(false)
    const restored = { ...fixed, themes: fixed.themes.map((t) => (t.id === 'dark' ? { ...t, semantic: { ...t.semantic, 'text.tertiary': fix.from } } : t)) }
    expect(restored).toEqual(ds)
  })

  it('previews current and proposed values with resolved colours', () => {
    const preview = fixPreview(ds, fix)
    expect(preview.current).toBe('neutral.700')
    expect(preview.proposed).toBe(fix.to)
    expect(preview.currentResolved).toBe(ds.colors.find((c) => c.id === 'neutral')!.scale['700'])
    expect(preview.proposedResolved).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('applies every other fix kind without touching unrelated collections', () => {
    const fixed = applyFix(applyFix(applyFix(ds, { kind: 'remove-spacing', id: 'space-13', value: 13 }), { kind: 'set-type-style', styleId: 'caption', prop: 'lineHeight', from: 0, to: 1.5 }), { kind: 'set-component-token', id: 'button-radius', from: '{radius.nope}', to: '{radius.md}' })
    expect(fixed.spacing.some((s) => s.id === 'space-13')).toBe(false)
    expect(fixed.typography.styles.find((s) => s.id === 'caption')!.lineHeight).toBe(1.5)
    expect(fixed.componentTokens.find((c) => c.id === 'button-radius')!.value).toBe('{radius.md}')
    expect(fixed.colors).toEqual(ds.colors)
    expect(fixed.radius).toEqual(ds.radius)
    const after = runAudit(fixed, options)
    expect(after.issues.some((i) => i.ruleId === 'tokens.broken-reference')).toBe(false)
    expect(after.issues.some((i) => i.ruleId === 'type.missing-line-height')).toBe(false)
    expect(after.issues.some((i) => i.ruleId === 'spacing.off-grid')).toBe(false)
  })
})

describe('health scores', () => {
  const clean = runAudit(createExampleSystem(), options)
  const broken = runAudit(brokenSystem(), options)

  it('keeps every score within 0–100 and explains the formula', () => {
    for (const r of [clean, broken]) {
      expect(r.scores.overall).toBeGreaterThanOrEqual(0)
      expect(r.scores.overall).toBeLessThanOrEqual(100)
      expect(r.scores.categories).toHaveLength(6)
      for (const c of r.scores.categories) {
        expect(c.score).toBeGreaterThanOrEqual(0)
        expect(c.score).toBeLessThanOrEqual(100)
        expect(c.detail).toMatch(/\d/)
      }
      expect(r.scores.formula).toContain('0.30 × accessibility')
    }
  })

  it('scores the clean example system at least 85', () => {
    expect(clean.scores.overall).toBeGreaterThanOrEqual(85)
  })

  it('reports no critical issue on the clean example system', () => {
    // The generator now checks hover, pressed and destructive fills against their labels, so a fresh system is clean.
    // Any critical here means the generator or a rule regressed.
    const criticals = clean.issues.filter((i) => i.severity === 'critical')
    expect(criticals.map((c) => `${c.ruleId} ${c.themeId ?? ''} ${c.title}`)).toEqual([])
    expect(clean.issues.filter((i) => i.ruleId === 'color.contrast')).toEqual([])
  })

  it('scores the broken fixture lower than the clean system', () => {
    expect(broken.scores.overall).toBeLessThan(clean.scores.overall)
    expect(broken.counts.critical).toBeGreaterThan(clean.counts.critical)
  })
})
