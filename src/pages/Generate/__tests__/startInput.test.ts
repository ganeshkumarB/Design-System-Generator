import { describe, expect, it } from 'vitest'
import { asStartKind, editInput, readGenerateView, startInput } from '../startInput'
import { defaultInput } from '../../../workspace/defaults'

describe('setup view in the hash', () => {
  it('opens the start screen with no query', () => {
    expect(readGenerateView('#/generate')).toEqual({ kind: 'start' })
    expect(readGenerateView('#/generate?start=nonsense')).toEqual({ kind: 'start' })
  })
  it('reads a starting point, and the older ?mode= links from Home', () => {
    expect(readGenerateView('#/generate?start=screenshot')).toEqual({ kind: 'new', start: 'screenshot' })
    expect(readGenerateView('#/generate?mode=prompt')).toEqual({ kind: 'new', start: 'prompt' })
  })
  it('prefers editing a system over a starting point', () => {
    expect(readGenerateView('#/generate?edit=abc&start=prompt')).toEqual({ kind: 'edit', id: 'abc' })
  })
  it('folds the old Website mode into Brand', () => {
    expect(asStartKind('url')).toBe('brand')
    expect(editInput({ ...defaultInput(), mode: 'url', reference: 'https://x.dev' })).toMatchObject({ mode: 'brand', reference: 'https://x.dev' })
  })
  it('starts new systems from the defaults, with neutral values for Blank', () => {
    expect(startInput('brand')).toMatchObject({ mode: 'brand', brandName: defaultInput().brandName })
    expect(startInput('scratch')).toMatchObject({ mode: 'scratch', primaryColor: '#2563eb', style: 'minimal' })
  })
})
