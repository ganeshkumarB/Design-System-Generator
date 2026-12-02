import { describe, expect, it } from 'vitest'
import { buildSystemFromMapping, proposeMapping } from '../generateFromAnalysis'
import { EMPTY_EDITS, type AnalysisRecord } from '../types/analyzer.types'

const base: AnalysisRecord = {
  id: 'an_test', name: 'Acme site', sourceType: 'website', sourceLabel: 'https://acme.example', createdAt: '2026-12-02T00:00:00Z', updatedAt: '2026-12-02T00:00:00Z',
  images: [], result: null, manual: null, edits: { ...EMPTY_EDITS }, generatedSystemId: null,
  website: {
    url: 'https://acme.example', title: 'Acme', themeColor: '#0f766e',
    colors: [{ value: '#ffffff', count: 40, source: 'stylesheet' }, { value: '#0f766e', count: 12, source: 'stylesheet' }, { value: '#f59e0b', count: 5, source: 'stylesheet' }],
    fontFamilies: [{ value: 'Manrope', count: 6 }, { value: 'Inter', count: 4 }, { value: 'sans-serif', count: 10 }],
    fontSizesPx: [{ value: 16, count: 9 }], radiiPx: [{ value: 12, count: 4 }], shadows: [], maxWidthsPx: [{ value: 1200, count: 2 }],
    stylesheets: { found: 2, fetched: 2, blocked: 0 }, computed: false, fetchedAt: '2026-12-02T00:00:00Z',
  },
}

describe('generation from analysis', () => {
  it('maps a website inspection: theme-color becomes primary, generic families are skipped', () => {
    const m = proposeMapping(base)
    expect(m.primary).toBe('#0f766e')
    expect(m.secondary).toBe('#f59e0b')
    expect(m.headingFont).toBe('Manrope')
    expect(m.bodyFont).toBe('Inter')
  })
  it('builds a complete system with provenance and the real fonts', () => {
    const m = proposeMapping(base)
    const ds = buildSystemFromMapping(base, m, false)
    expect(ds.colors.find((c) => c.role === 'primary')?.base).toBe('#0f766e')
    expect(ds.typography.heading.family).toBe('Manrope')
    expect(ds.typography.body.family).toBe('Inter')
    expect(ds.source).toMatchObject({ kind: 'analysis', analysisId: 'an_test' })
    expect(ds.themes.length).toBe(2)
    expect(ds.spacing.length).toBeGreaterThan(0)
  })
  it('manual details win and a measured radius shifts the scale', () => {
    const rec: AnalysisRecord = { ...base, sourceType: 'manual', website: null, manual: { brandName: 'Zed', primary: '#dc2626', headingFont: 'Playfair Display' } }
    const m = { ...proposeMapping(rec), radius: 16 }
    const ds = buildSystemFromMapping(rec, m, false)
    expect(ds.colors[0].base).toBe('#dc2626')
    expect(ds.typography.heading.category).toBe('serif')
    expect(ds.radius.find((r) => r.id === 'md')?.value).toBe(16)
    expect(ds.radius.find((r) => r.id === 'full')?.value).toBe(9999)
  })
  it('falls back honestly when no primary is known', () => {
    const rec: AnalysisRecord = { ...base, website: { ...base.website!, themeColor: null, colors: [] } }
    const m = proposeMapping(rec)
    expect(m.notes.some((n) => /default violet/i.test(n))).toBe(true)
  })
})
