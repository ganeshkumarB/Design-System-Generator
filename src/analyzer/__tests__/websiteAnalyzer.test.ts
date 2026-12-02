import { describe, expect, it } from 'vitest'
import { validateUrl } from '../engine/websiteAnalyzer'

describe('website URL validation', () => {
  it('accepts http(s) hosts and adds a scheme when missing', () => {
    expect(validateUrl('example.com').ok).toBe(true)
    expect(validateUrl('https://stripe.com/pricing').ok).toBe(true)
    expect(validateUrl('http://localhost:3000').ok).toBe(true)
  })
  it('rejects empty, non-http and malformed input', () => {
    expect(validateUrl('').ok).toBe(false)
    expect(validateUrl('ftp://files.example.com').ok).toBe(false)
    expect(validateUrl('not a url').ok).toBe(false)
  })
})
