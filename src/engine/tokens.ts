import type { ComponentToken, Density, DesignStyle, LayoutConfig, NamedSize, NumberToken, RadiusToken, ShadowToken, SpacingToken } from '../types/designSystem'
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

/** Sizing tokens derived from density. Components read these, so editing one re-sizes every control. */
export function generateSizing(density: Density): NamedSize[] {
  const d = DENSITY_SCALE[density]
  return [
    { id: 'control-sm', name: 'Control SM', value: d.controlHeight.sm },
    { id: 'control-md', name: 'Control MD', value: d.controlHeight.md },
    { id: 'control-lg', name: 'Control LG', value: d.controlHeight.lg },
    { id: 'control-padding-x', name: 'Control padding X', value: d.paddingX },
    { id: 'control-gap', name: 'Control gap', value: d.gap },
    { id: 'icon-sm', name: 'Icon SM', value: 16 },
    { id: 'icon-md', name: 'Icon MD', value: 20 },
    { id: 'icon-lg', name: 'Icon LG', value: 24 },
    { id: 'touch-target', name: 'Touch target', value: 44 },
  ]
}

export function generateBorders(): NamedSize[] {
  return [
    { id: 'hairline', name: 'Hairline', value: 1 },
    { id: 'default', name: 'Default', value: 1 },
    { id: 'strong', name: 'Strong', value: 2 },
    { id: 'focus', name: 'Focus ring', value: 2 },
  ]
}

export function generateOpacity(): NumberToken[] {
  return [
    { id: 'disabled', name: 'Disabled', value: 0.5, description: 'Disabled controls that keep their colour' },
    { id: 'hover', name: 'Hover overlay', value: 0.08, description: 'Hover tint laid over a surface' },
    { id: 'pressed', name: 'Pressed overlay', value: 0.12, description: 'Pressed tint laid over a surface' },
    { id: 'backdrop', name: 'Backdrop', value: 0.45, description: 'Scrim behind dialogs' },
    { id: 'skeleton', name: 'Skeleton shimmer', value: 0.6, description: 'Highlight sweeping across skeletons' },
  ]
}

export function generateZIndex(): NumberToken[] {
  return [
    { id: 'base', name: 'Base', value: 0, description: 'Page content' },
    { id: 'raised', name: 'Raised', value: 10, description: 'Sticky headers and raised cards' },
    { id: 'dropdown', name: 'Dropdown', value: 1000, description: 'Menus and selects' },
    { id: 'sticky', name: 'Sticky', value: 1100, description: 'Sticky toolbars' },
    { id: 'overlay', name: 'Overlay', value: 1200, description: 'Backdrops' },
    { id: 'modal', name: 'Modal', value: 1300, description: 'Dialogs' },
    { id: 'toast', name: 'Toast', value: 1400, description: 'Notifications' },
    { id: 'tooltip', name: 'Tooltip', value: 1500, description: 'Tooltips, above everything' },
  ]
}

/** Component tokens alias primitives so one change re-shapes a whole component family */
export function generateComponentTokens(): ComponentToken[] {
  const t = (name: string, value: string, description: string): ComponentToken => ({ id: name.replace(/\./g, '-'), name, value, description })
  return [
    t('button.radius', '{radius.md}', 'Corner radius of every button variant'),
    t('button.height-sm', '{sizing.control-sm}', 'Small button height'),
    t('button.height-md', '{sizing.control-md}', 'Default button height'),
    t('button.height-lg', '{sizing.control-lg}', 'Large button height'),
    t('button.padding-x', '{sizing.control-padding-x}', 'Horizontal padding at MD'),
    t('button.gap', '{sizing.control-gap}', 'Gap between icon and label'),
    t('input.radius', '{radius.md}', 'Corner radius of inputs, selects and textareas'),
    t('input.height-sm', '{sizing.control-sm}', 'Small input height'),
    t('input.height-md', '{sizing.control-md}', 'Default input height'),
    t('input.height-lg', '{sizing.control-lg}', 'Large input height'),
    t('card.radius', '{radius.lg}', 'Card corner radius'),
    t('card.padding', '{spacing.5}', 'Card body padding'),
    t('card.shadow', '{shadow.sm}', 'Resting card shadow'),
    t('badge.radius', '{radius.full}', 'Badge pill radius'),
    t('dialog.radius', '{radius.xl}', 'Dialog corner radius'),
    t('dialog.shadow', '{shadow.xl}', 'Dialog shadow'),
    t('menu.radius', '{radius.md}', 'Dropdown panel radius'),
    t('menu.shadow', '{shadow.lg}', 'Dropdown panel shadow'),
    t('tooltip.radius', '{radius.sm}', 'Tooltip radius'),
    t('table.radius', '{radius.lg}', 'Table outer radius'),
    t('table.row-height', '{sizing.control-md}', 'Table row height'),
    t('focus.ring-width', '{border.focus}', 'Width of the keyboard focus ring'),
  ]
}
