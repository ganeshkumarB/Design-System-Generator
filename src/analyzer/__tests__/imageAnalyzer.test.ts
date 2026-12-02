import { describe, expect, it } from 'vitest'
import { analyzeRaster, clusterColors, mergeAnalyses } from '../engine'
import type { AnalysisProgress, ImageAnalysisResult } from '../types/analyzer.types'
import { oklabDistance } from '../utils/colorConversion'
import { DARK, LIGHT, buildDarkScene, buildGradient, buildLightScene, downscale, drawTextLike, fillRect, makeRaster } from './rasterFixtures'

const near = (a: string, b: string, tol = 0.03) => oklabDistance(a, b) <= tol
const primaryOf = (r: ImageAnalysisResult) => r.palette.colors.find((c) => c.suggestions.some((s) => s.role === 'primary'))
const level = (r: ImageAnalysisResult, label: string) => r.typography.levels.find((l) => l.label === label)
const cardIds = (r: ImageAnalysisResult) => new Set(r.components.regions.filter((c) => c.kind === 'card').map((c) => c.id))

describe('light UI at scale 1', () => {
  const result = analyzeRaster(buildLightScene(1), { scale: 1 })

  it('finds the white background and the violet primary, not white', () => {
    expect(result.palette.background).not.toBeNull()
    expect(near(result.palette.background!, LIGHT.bg)).toBe(true)
    expect(result.palette.isDark).toBe(false)
    const primary = primaryOf(result)
    expect(primary).toBeDefined()
    expect(near(primary!.hex, LIGHT.violet, 0.05)).toBe(true)
    expect(primary!.suggestions.find((s) => s.role === 'primary')!.reason).toMatch(/not by frequency alone/)
    expect(result.palette.text).not.toBeNull()
    expect(near(result.palette.text!, LIGHT.text, 0.05)).toBe(true)
  })

  it('detects the navbar and three repeated cards with buttons inside', () => {
    const navbar = result.components.regions.find((r) => r.kind === 'navbar')
    expect(navbar).toBeDefined()
    expect(navbar!.rect.h).toBeGreaterThanOrEqual(60)
    expect(navbar!.rect.h).toBeLessThanOrEqual(68)
    const cards = result.components.regions.filter((r) => r.kind === 'card')
    expect(cards).toHaveLength(3)
    for (const c of cards) { expect(c.hasBorder).toBe(true); expect(c.rect.w).toBeGreaterThanOrEqual(296); expect(c.rect.w).toBeLessThanOrEqual(304) }
    const ids = cardIds(result)
    const repeatedCards = result.components.repeated.find((p) => p.regionIds.every((id) => ids.has(id)))
    expect(repeatedCards?.count).toBe(3)
    expect(result.components.regions.filter((r) => r.kind === 'button')).toHaveLength(3)
  })

  it('reads three columns with a 24px gutter and left alignment', () => {
    expect(result.layout.columns.count).toBe(3)
    expect(Math.abs(result.layout.columns.gutter - 24)).toBeLessThanOrEqual(4)
    expect(result.layout.alignment).toBe('left')
    expect(result.layout.container).not.toBeNull()
    expect(result.layout.verticalSpacing.scale).toContain(24)
  })

  it('estimates body at 16px and the heading at 32px', () => {
    const body = level(result, 'body')
    expect(body).toBeDefined()
    expect(Math.abs(body!.fontSizePx - 16)).toBeLessThanOrEqual(3)
    expect(body!.count).toBeGreaterThanOrEqual(5)
    expect(body!.samples.filter((l) => l.x === 40)).toHaveLength(5)
    expect(body!.lineHeight).not.toBeNull()
    expect(Math.abs(body!.lineHeight! - 1.5)).toBeLessThanOrEqual(0.2)
    const heading = result.typography.levels.find((l) => l.fontSizePx > body!.fontSizePx)
    expect(heading).toBeDefined()
    expect(Math.abs(heading!.fontSizePx - 32)).toBeLessThanOrEqual(5)
    expect(result.typography.appearance.family).not.toBe('unknown')
  })

  it('ranks a restrained style first and explains it', () => {
    expect(['minimal', 'modern', 'enterprise']).toContain(result.style.primary)
    expect(result.style.ranked[0].explanation.length).toBeGreaterThan(0)
    expect(result.insights.some((i) => i.kind === 'characteristic')).toBe(true)
  })

  it('reports progress stages in execution order', () => {
    const stages: AnalysisProgress['stage'][] = []
    analyzeRaster(buildLightScene(1), { scale: 1, onProgress: (p) => stages.push(p.stage) })
    expect(stages).toEqual(['colors', 'typography', 'components', 'layout', 'style', 'done'])
  })
})

describe('same scene downscaled to scale 0.5', () => {
  const original = buildLightScene(2)
  const raster = downscale(original, 2)
  const result = analyzeRaster(raster, { scale: 0.5 })

  it('returns sizes in original pixels', () => {
    expect(result.imageWidth).toBe(2000)
    expect(result.imageHeight).toBe(1400)
    expect(result.analysisScale).toBe(0.5)
    const topBand = result.components.regions.find((r) => r.rect.y === 0 && r.rect.w >= 1900)
    expect(topBand).toBeDefined()
    expect(Math.abs(topBand!.rect.h - 128)).toBeLessThanOrEqual(6)
    const cards = result.components.regions.filter((r) => r.kind === 'card')
    expect(cards).toHaveLength(3)
    expect(Math.abs(cards[0].rect.w - 600)).toBeLessThanOrEqual(8)
    expect(result.layout.columns.count).toBe(3)
    expect(Math.abs(result.layout.columns.gutter - 48)).toBeLessThanOrEqual(8)
    const body = level(result, 'body')
    expect(Math.abs(body!.fontSizePx - 32)).toBeLessThanOrEqual(6)
    expect(result.layout.verticalSpacing.scale).toContain(48)
  })
})

describe('dark dashboard', () => {
  const result = analyzeRaster(buildDarkScene(), { scale: 1 })

  it('is dark with a cyan primary and a surface colour', () => {
    expect(result.palette.isDark).toBe(true)
    expect(near(result.palette.background!, DARK.bg)).toBe(true)
    expect(result.palette.surface).not.toBeNull()
    expect(near(result.palette.surface!, DARK.surface)).toBe(true)
    const primary = primaryOf(result)
    expect(primary).toBeDefined()
    expect(near(primary!.hex, DARK.cyan, 0.06)).toBe(true)
  })

  it('finds the sidebar, six rounded cards and ranks dashboard or technical in the top two', () => {
    expect(result.components.regions.some((r) => r.kind === 'sidebar')).toBe(true)
    const cards = result.components.regions.filter((r) => r.kind === 'card')
    expect(cards).toHaveLength(6)
    for (const c of cards) { expect(c.borderRadius).not.toBeNull(); expect(c.borderRadius!).toBeGreaterThanOrEqual(7); expect(c.borderRadius!).toBeLessThanOrEqual(18) }
    const top2 = result.style.ranked.slice(0, 2).map((s) => s.category)
    expect(top2.some((c) => c === 'dashboard' || c === 'technical')).toBe(true)
  })

  it('places the content container beside the sidebar', () => {
    expect(result.layout.container).not.toBeNull()
    expect(result.layout.container!.x).toBeGreaterThanOrEqual(160)
    expect(result.layout.columns.count).toBe(3)
  })
})

describe('edge cases', () => {
  it('flags a gradient and lowers palette confidence without crashing', () => {
    const result = analyzeRaster(buildGradient(), { scale: 1 })
    expect(result.palette.gradientLikely).toBe(true)
    expect(['low', 'medium']).toContain(result.palette.confidence.label)
    expect(result.palette.colors.length).toBeGreaterThan(0)
  })

  it('handles a tiny 20×20 image with low confidence', () => {
    const img = makeRaster(20, 20, '#ffffff')
    fillRect(img, 2, 2, 10, 4, '#ff0000')
    drawTextLike(img, 2, 10, 16, 6, '#111111')
    const result = analyzeRaster(img, { scale: 1 })
    expect(result.imageWidth).toBe(20)
    expect(result.palette.confidence.label).toBe('low')
    expect(result.typography.confidence.score).toBeLessThan(0.75)
  })

  it('rejects an invalid scale', () => {
    expect(() => analyzeRaster(makeRaster(4, 4, '#fff'), { scale: 0 })).toThrow(RangeError)
  })
})

describe('clusterColors', () => {
  it('merges near-identical greys and keeps a distinct red', () => {
    const clusters = clusterColors([
      { hex: '#808080', count: 100 },
      { hex: '#828282', count: 50 },
      { hex: '#ff0000', count: 10 },
    ])
    expect(clusters).toHaveLength(2)
    expect(clusters[0].count).toBe(150)
    expect(clusters[0].merged).toEqual(expect.arrayContaining(['#808080', '#828282']))
    expect(clusters[1].hex).toBe('#ff0000')
  })
})

describe('mergeAnalyses', () => {
  it('keeps both backgrounds and counts cards across images', () => {
    const light = analyzeRaster(buildLightScene(1), { scale: 1, imageIndex: 0 })
    const dark = analyzeRaster(buildDarkScene(), { scale: 1, imageIndex: 1 })
    const merged = mergeAnalyses([light, dark])
    const hexes = merged.palette.colors.map((c) => c.hex)
    expect(hexes.some((h) => near(h, LIGHT.bg))).toBe(true)
    expect(hexes.some((h) => near(h, DARK.bg))).toBe(true)
    const darkBg = merged.palette.colors.find((c) => near(c.hex, DARK.bg))!
    expect(darkBg.groups).toContain('background')
    expect(merged.palette.text === null || !near(merged.palette.text, DARK.bg)).toBe(true)
    expect(merged.palette.text === null || !near(merged.palette.text, DARK.surface)).toBe(true)
    expect(merged.palette.accents.some((h) => near(h, DARK.cyan, 0.06))).toBe(true)
    expect(merged.palette.accents.some((h) => near(h, LIGHT.violet, 0.06))).toBe(true)
    const cards = merged.components.regions.filter((r) => r.kind === 'card')
    expect(cards).toHaveLength(9)
    expect(new Set(cards.map((c) => c.imageIndex))).toEqual(new Set([0, 1]))
    const ids = cardIds(merged)
    const repeatedCardCount = merged.components.repeated.filter((p) => p.regionIds.every((id) => ids.has(id))).reduce((n, p) => n + p.count, 0)
    expect(repeatedCardCount).toBe(9)
    expect(merged.typography.lines.length).toBe(light.typography.lines.length + dark.typography.lines.length)
    expect(merged.palette.confidence.reasons.length).toBe(2)
  })

  it('returns the single result untouched', () => {
    const one = analyzeRaster(buildDarkScene(), { scale: 1 })
    expect(mergeAnalyses([one])).toBe(one)
  })
})

describe('determinism and timing', () => {
  it('yields deep-equal results on repeated runs, apart from durationMs', () => {
    const a = analyzeRaster(buildLightScene(1), { scale: 1 })
    const b = analyzeRaster(buildLightScene(1), { scale: 1 })
    const strip = ({ durationMs, ...rest }: ImageAnalysisResult) => { void durationMs; return rest }
    expect(strip(a)).toEqual(strip(b))
  })

  it('analyses a 1000×700 raster well under two seconds', () => {
    const result = analyzeRaster(buildLightScene(1), { scale: 1 })
    expect(result.durationMs).toBeLessThan(2000)
  })
})
