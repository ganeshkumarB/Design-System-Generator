import { describe, expect, it } from 'vitest'
import { scanFiles } from '../../codebase/engine'
import { classifyScan } from '../../codebase/classify'
import { IMPORT_FIXTURE } from '../../codebase/__tests__/importFixture'
import { previewPlan } from './previewPlan'

const scan = (await scanFiles(IMPORT_FIXTURE, { source: { kind: 'sample', label: 'acme' } })).result
const classes = classifyScan(scan)
const comp = (n: string) => scan.components.find((c) => c.name === n)!

describe('inventory preview plan', () => {
  it('draws a component whose own styles describe its surface, and says where each value came from', () => {
    const plan = previewPlan(comp('Button'), classes.get(comp('Button').id))
    expect(plan.draw).toBe(true)
    if (!plan.draw) return
    expect(plan.fromCode.find((f) => f.key === 'radius')?.value).toBe('6px')
    expect(plan.fromCode.every((f) => f.file.endsWith('.css') || f.file.endsWith('.tsx'))).toBe(true)
  })

  it('does not draw a low-confidence guess', () => {
    const c = comp('Button')
    const k = classes.get(c.id)!
    const plan = previewPlan(c, { ...k, confidence: { score: 0.41, label: 'low' } })
    expect(plan).toMatchObject({ draw: false })
    expect(!plan.draw && plan.reason).toMatch(/low-confidence guess \(41%\)/)
  })

  it('draws a low-confidence category once a person has set it', () => {
    const c = comp('Button')
    const k = classes.get(c.id)!
    expect(previewPlan(c, { ...k, confidence: { score: 0.41, label: 'low' }, manual: true }).draw).toBe(true)
  })

})
