import { describe, expect, it } from 'vitest'
import { nextAction } from '../nextAction'
import type { SystemStats } from '../../../engine/systemStats'

const stats = (over: Partial<SystemStats> = {}): SystemStats => ({
  tokens: { total: 10, primitive: 6, semantic: 3, component: 1, custom: 0 },
  components: 12,
  contrast: { pass: 90, warn: 0, fail: 0, total: 90, target: 'AA' },
  issues: 0,
  ...over,
})

describe('Overview next action', () => {
  it('asks to fix failing contrast first, even with no components chosen', () => {
    const a = nextAction(stats({ issues: 2, components: 0, contrast: { pass: 88, warn: 0, fail: 2, total: 90, target: 'AA' } }))
    expect(a.title).toBe('Fix 2 contrast issues, then ship')
    expect(a.primary.to).toBe('accessibility')
  })

  it('says issue in the singular for one', () => {
    expect(nextAction(stats({ issues: 1 })).title).toBe('Fix 1 contrast issue, then ship')
  })

  it('asks to choose components when contrast passes but none are chosen', () => {
    expect(nextAction(stats({ components: 0 })).primary.to).toBe('components')
  })

  it('offers to ship when nothing is open, and mentions warnings', () => {
    const a = nextAction(stats({ contrast: { pass: 87, warn: 3, fail: 0, total: 90, target: 'AA' } }))
    expect(a.title).toBe('Ready to ship')
    expect(a.primary.to).toBe('figma-export')
    expect(a.secondary?.to).toBe('handoff')
    expect(a.detail).toContain('3 warnings')
  })
})
