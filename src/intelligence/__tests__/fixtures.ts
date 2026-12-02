/// <reference types="node" />
import { readFileSync } from 'node:fs'
import type { DesignSystem } from '../../types/designSystem'
import { createExampleSystem } from '../../engine/generator'
import type { AuditOptions } from '../types/audit.types'

/** Vitest stubs CSS modules (including `?raw`), so tests hand the stylesheet source to the engine */
export const previewCss = readFileSync(new URL('../../styles/preview.css', import.meta.url), 'utf8')
export const options: AuditOptions = { css: previewCss }

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** Nudge every channel of a hex colour by `delta` (clamped) so two shades become near-identical */
export function nudge(hex: string, delta: number): string {
  const n = hex.replace('#', '')
  const ch = (i: number) => Math.max(0, Math.min(255, parseInt(n.slice(i, i + 2), 16) + delta)).toString(16).padStart(2, '0')
  return `#${ch(0)}${ch(2)}${ch(4)}`
}

/** The generator's example system, deliberately made inconsistent in ten known ways */
export function brokenSystem(): DesignSystem {
  const ds = clone(createExampleSystem())
  const family = (id: string) => ds.colors.find((c) => c.id === id)!
  const theme = (id: string) => ds.themes.find((t) => t.id === id)!

  // 1. an exact duplicate shade across families
  family('secondary').scale['500'] = family('primary').scale['500']
  // 2. two near-identical neutral shades
  family('neutral').scale['400'] = nudge(family('neutral').scale['500'], 2)
  // 3. tertiary text that fails 4.5:1 on the dark canvas
  theme('dark').semantic['text.tertiary'] = 'neutral.700'
  // 4. a hover state equal to its base
  theme('light').semantic['interactive.primary-hover'] = theme('light').semantic['interactive.primary']
  // 5. a 13px spacing token
  ds.spacing.push({ id: 'space-13', name: '3.25', value: 13 })
  // 6. a duplicate radius
  ds.radius.push({ id: 'xxl', name: 'XXL', value: ds.radius.find((r) => r.id === 'xl')!.value })
  // 7. a component token pointing at nothing
  ds.componentTokens.find((c) => c.name === 'button.radius')!.value = '{radius.nope}'
  // 8. a custom token holding a literal that equals an existing shade, plus a badly named one
  ds.customTokens.push({ id: 'ct-accent', name: 'brand.accent', value: family('primary').scale['600'], type: 'color', category: 'Brand' })
  ds.customTokens.push({ id: 'ct-hero', name: 'Brand_Hero', value: '15px', type: 'dimension', category: 'Brand' })
  // 9. a heading smaller than body
  ds.typography.styles.find((s) => s.id === 'h3')!.fontSize = 12
  // 10. a style with no line height
  ds.typography.styles.find((s) => s.id === 'caption')!.lineHeight = 0
  // 11. a contract token missing from a theme, and a collapsed text hierarchy
  delete theme('dark').semantic['focus.ring']
  theme('light').semantic['text.secondary'] = theme('light').semantic['text.primary']
  return ds
}
