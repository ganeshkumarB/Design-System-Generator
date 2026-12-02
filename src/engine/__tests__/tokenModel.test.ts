import { describe, expect, it } from 'vitest'
import { createExampleSystem, migrateSystem } from '../generator'
import { buildTokenIndex, resolvePath } from '../tokenModel'
import { cssVariables, getTheme } from '../resolve'

describe('token index', () => {
  const ds = createExampleSystem()
  const theme = getTheme(ds)
  const index = buildTokenIndex(ds, theme)

  it('covers every tier and category', () => {
    const tiers = new Set(index.map((e) => e.tier))
    expect([...tiers].sort()).toEqual(['component', 'primitive', 'semantic'])
    for (const cat of ['Colors', 'Typography', 'Spacing', 'Sizing', 'Radius', 'Shadows', 'Borders', 'Opacity', 'Breakpoints', 'Z-index', 'Components']) {
      expect(index.some((e) => e.category === cat), cat).toBe(true)
    }
  })

  it('links semantic tokens to the shades they reference, both ways', () => {
    const primary = index.find((e) => e.path === 'color.interactive.primary')!
    expect(primary.references).toHaveLength(1)
    const target = index.find((e) => e.path === primary.references[0])!
    expect(target.referencedBy).toContain('color.interactive.primary')
  })

  it('resolves component aliases through to primitives', () => {
    const radius = index.find((e) => e.path === 'button.radius')!
    expect(radius.references).toEqual(['radius.md'])
    expect(radius.resolved).toBe(`${ds.radius.find((r) => r.id === 'md')!.value}px`)
    expect(resolvePath(ds, theme, 'button.height-md')?.resolved).toBe(`${ds.sizing.find((s) => s.id === 'control-md')!.value}px`)
    expect(resolvePath(ds, theme, 'nothing.here')).toBeNull()
  })

  it('emits component tokens as CSS variables with the exported prefix', () => {
    const vars = cssVariables(ds, theme, '--')
    expect(vars['--button-radius']).toBe(`${ds.radius.find((r) => r.id === 'md')!.value}px`)
    expect(vars['--sizing-control-md']).toBeDefined()
    expect(vars['--z-modal']).toBe('1300')
  })

  it('migrates systems saved before the new collections existed', () => {
    const old = { ...ds } as Record<string, unknown>
    delete old.sizing; delete old.borders; delete old.opacity; delete old.zIndex; delete old.componentTokens; delete old.customTokens
    const migrated = migrateSystem(old as never)
    expect(migrated.sizing.length).toBeGreaterThan(0)
    expect(migrated.componentTokens.length).toBeGreaterThan(0)
    expect(migrated.customTokens).toEqual([])
  })

  it('fills semantic tokens added to the contract after a system was saved', () => {
    const old = structuredClone(ds)
    for (const t of old.themes) delete t.semantic['text.on-error']
    const migrated = migrateSystem(old)
    for (const t of migrated.themes) expect(t.semantic['text.on-error']).toBeDefined()
    expect(migrated.themes[0].semantic['text.primary']).toBe(ds.themes[0].semantic['text.primary'])
    // An older system whose destructive fill is a dark shade must get a white label, not the generator's default
    const dark = structuredClone(ds)
    for (const t of dark.themes) { delete t.semantic['text.on-error']; t.semantic['feedback.error'] = 'error.700' }
    const fixed = migrateSystem(dark)
    expect(fixed.themes[0].semantic['text.on-error']).toBe('#ffffff')
  })
})
