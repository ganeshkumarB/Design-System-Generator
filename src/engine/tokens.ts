import type { Density, DesignStyle, LayoutConfig, RadiusToken, ShadowToken, SpacingToken } from '../types/designSystem'
import { withAlpha } from './color'

export const SPACING_VALUES = [4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96]

export function generateSpacing(): SpacingToken[] {
  return SPACING_VALUES.map((v) => ({ id: `space-${v}`, name: String(v / 4), value: v }))
}

const RADIUS_BY_STYLE: Record<DesignStyle, number[]> = {
  minimal: [0, 2, 4, 6, 10],
  corporate: [0, 2, 4, 8, 12],
  modern: [0, 4, 8, 12, 16],
  bold: [0, 4, 8, 12, 20],
  playful: [0, 6, 12, 16, 24],
  editorial: [0, 2, 4, 6, 8],
}

export const RADIUS_NAMES: { id: string; name: string }[] = [
  { id: 'none', name: 'None' },
  { id: 'sm', name: 'Small' },
  { id: 'md', name: 'Medium' },
  { id: 'lg', name: 'Large' },
  { id: 'xl', name: 'Extra Large' },
  { id: 'full', name: 'Full' },
]

export function generateRadius(style: DesignStyle): RadiusToken[] {
  const values = [...RADIUS_BY_STYLE[style], 9999]
  return RADIUS_NAMES.map((r, i) => ({ id: r.id, name: r.name, value: values[i] }))
}

const SHADOW_INTENSITY: Record<DesignStyle, number> = {
  minimal: 0.6,
  corporate: 0.8,
  modern: 1,
  bold: 1.2,
  playful: 1.1,
  editorial: 0.7,
}

/**
 * Elevation ramp. The shadow colour is the system's darkest neutral so shadows
 * carry the brand tint instead of flat black.
 */
export function generateShadows(shadowColor: string, style: DesignStyle): ShadowToken[] {
  const k = SHADOW_INTENSITY[style]
  const a = (v: number) => withAlpha(shadowColor, Number((v * k).toFixed(3)))
  return [
    { id: 'xs', name: 'Shadow XS', value: `0 1px 2px 0 ${a(0.05)}` },
    { id: 'sm', name: 'Shadow SM', value: `0 1px 3px 0 ${a(0.1)}, 0 1px 2px -1px ${a(0.1)}` },
    { id: 'md', name: 'Shadow MD', value: `0 4px 6px -1px ${a(0.1)}, 0 2px 4px -2px ${a(0.1)}` },
    { id: 'lg', name: 'Shadow LG', value: `0 10px 15px -3px ${a(0.1)}, 0 4px 6px -4px ${a(0.1)}` },
    { id: 'xl', name: 'Shadow XL', value: `0 20px 25px -5px ${a(0.1)}, 0 8px 10px -6px ${a(0.1)}` },
  ]
}

export function generateLayout(density: Density): LayoutConfig {
  const gutter = density === 'compact' ? 16 : density === 'spacious' ? 32 : 24
  return {
    gridColumns: 12,
    gutter,
    margin: gutter,
    containers: [
      { id: 'sm', name: 'sm', value: 640 },
      { id: 'md', name: 'md', value: 768 },
      { id: 'lg', name: 'lg', value: 1024 },
      { id: 'xl', name: 'xl', value: 1280 },
      { id: '2xl', name: '2xl', value: 1536 },
    ],
    breakpoints: [
      { id: 'sm', name: 'sm', value: 640 },
      { id: 'md', name: 'md', value: 768 },
      { id: 'lg', name: 'lg', value: 1024 },
      { id: 'xl', name: 'xl', value: 1280 },
      { id: '2xl', name: '2xl', value: 1536 },
    ],
  }
}

/** Component sizing derived from density; used by the component library previews */
export const DENSITY_SCALE: Record<Density, { controlHeight: { sm: number; md: number; lg: number }; paddingX: number; gap: number }> = {
  compact: { controlHeight: { sm: 28, md: 32, lg: 36 }, paddingX: 10, gap: 6 },
  comfortable: { controlHeight: { sm: 32, md: 40, lg: 48 }, paddingX: 14, gap: 8 },
  spacious: { controlHeight: { sm: 36, md: 44, lg: 52 }, paddingX: 18, gap: 10 },
}
