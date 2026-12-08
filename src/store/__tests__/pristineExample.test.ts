import { describe, expect, it } from 'vitest'
import { createExampleSystem, createBlankSystem } from '../../engine/generator'
import { isPristineExample } from '../designSystemStore'

describe('isPristineExample', () => {
  it('is true for the example as seeded', () => {
    expect(isPristineExample(createExampleSystem())).toBe(true)
  })
  it('is false once the example has been edited', () => {
    const ds = createExampleSystem()
    expect(isPristineExample({ ...ds, updatedAt: new Date(Date.parse(ds.createdAt) + 60_000).toISOString() })).toBe(false)
  })
  it('is false for any other project', () => {
    expect(isPristineExample(createBlankSystem())).toBe(false)
  })
})
