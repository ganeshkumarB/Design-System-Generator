import { describe, expect, it } from 'vitest'
import { DEFAULT_INPUT, generateDesignSystem } from '../generator'
import { systemStats, tokenStats } from '../systemStats'
import { auditAccessibility } from '../a11y'
import { buildTokenIndex } from '../tokenModel'

describe('system stats', () => {
  const ds = generateDesignSystem(DEFAULT_INPUT)

  it('counts each token once, with the tiers adding up to the total', () => {
    const t = tokenStats(ds)
    expect(t.total).toBe(t.primitive + t.semantic + t.component + t.custom)
    expect(t.total).toBe(buildTokenIndex(ds, ds.themes[0]).length)
  })

  it('does not count a second theme as new tokens', () => {
    expect(ds.themes.length).toBeGreaterThan(1)
    const one = { ...ds, themes: [ds.themes[0]] }
    expect(tokenStats(ds).total).toBe(tokenStats(one).total)
  })

  it('reports issues as the failing contrast checks of the shared audit', () => {
    const s = systemStats(ds)
    const { counts } = auditAccessibility(ds)
    expect(s.issues).toBe(counts.fail)
    expect(s.contrast.total).toBe(counts.pass + counts.warn + counts.fail)
  })

  it('returns the same object until the system changes', () => {
    expect(systemStats(ds)).toBe(systemStats(ds))
    expect(systemStats({ ...ds })).not.toBe(systemStats(ds))
  })
})
