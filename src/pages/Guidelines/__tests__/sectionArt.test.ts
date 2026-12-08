import { describe, expect, it } from 'vitest'
import { defaultInput, generateWithDefaults } from '../../../workspace/defaults'
import { generateGuidelines } from '../../../engine/guidelines'
import { sectionArt } from '../sectionArt'

const ds = generateWithDefaults(defaultInput())
const noop = () => {}

describe('sectionArt', () => {
  it('draws every generated section', () => {
    for (const g of generateGuidelines(ds)) expect(sectionArt(g, ds, noop), g.id).not.toBeNull()
  })

  it("shows do's and don'ts in full, and everything else with text to open", () => {
    for (const g of generateGuidelines(ds)) expect(sectionArt(g, ds, noop)?.complete ?? false, g.id).toBe(g.id === 'dos-donts')
  })

  it('reads principles from the edited text', () => {
    const art = sectionArt({ id: 'principles', title: 'Design principles', content: 'Intro.\n\n1. **Fast**: no waiting\n2. **Calm**', edited: true }, ds, noop)
    expect(art?.caption).toBe('2 principles for every design decision')
  })

  it('falls back to the text when an edit no longer fits the picture', () => {
    expect(sectionArt({ id: 'principles', title: 'Design principles', content: 'Just a paragraph.', edited: true }, ds, noop)).toBeNull()
    expect(sectionArt({ id: 'dos-donts', title: "Do's and don'ts", content: '## Do\n\n- Use tokens\n\nA note that would be lost.\n\n## Don\'t\n\n- Hard-code hex', edited: true }, ds, noop)).toBeNull()
  })

  it('has no picture for custom sections', () => {
    expect(sectionArt({ id: 'motion', title: 'Motion', content: 'Keep it short.', edited: true }, ds, noop)).toBeNull()
  })
})
