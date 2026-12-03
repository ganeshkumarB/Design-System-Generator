/** Button styles: shapes, fills, effects and a few compositions. */
import type { StateOverrides, StyleProps } from '../types/component.types'
import type { VariantInput } from '../engine/componentFactory'
import { createNode, DISABLED_STYLE, FOCUS_RING } from '../engine/componentComposer'
import { newId } from '../../utils/id'
import { GAP_SIZES } from '../templates/buttonTemplates'
import { buttonRoot, FOCUS, fromTemplate, interactive, labelProp, mix, style } from './shared'
import type { GalleryItem } from './types'

const PRIMARY = '{color.interactive.primary}'
const PRIMARY_HOVER = '{color.interactive.primary-hover}'
const PRIMARY_ACTIVE = '{color.interactive.primary-active}'

/** Primary, neutral and outline fills in one shape */
const fills = (shape: StyleProps): VariantInput[] => [
  { name: 'Primary', description: 'Main action', style: { ...shape, background: PRIMARY, color: '{color.text.on-primary}', borderColor: PRIMARY }, states: interactive({ background: PRIMARY_HOVER, borderColor: PRIMARY_HOVER }, { background: PRIMARY_ACTIVE, borderColor: PRIMARY_ACTIVE }) },
  { name: 'Neutral', description: 'Supporting action', style: { ...shape, background: '{color.interactive.neutral}', color: '{color.text.primary}', borderColor: '{color.border.default}' }, states: interactive({ background: '{color.interactive.neutral-hover}', borderColor: '{color.border.strong}' }) },
  { name: 'Outline', description: 'Quiet action on busy surfaces', style: { ...shape, background: 'transparent', color: '{color.text.primary}', borderColor: '{color.border.strong}' }, states: interactive({ background: '{color.background.muted}' }) },
]

const simple = (label: string, variants: VariantInput[], description: string, tags: string[]) => () => {
  const root = buttonRoot(label)
  return { root, variants, props: [labelProp(root.id, label)], tags: ['button', ...tags], description }
}

const gradient = (stops: string[], type: 'linear' | 'radial' = 'linear') => ({ type, ...(type === 'linear' ? { angle: 135 } : {}), stops: stops.map((color) => ({ color })) })
const GRADIENT_LOOK: StyleProps = { color: '{color.text.on-primary}', borderWidth: '0', borderColor: 'transparent', transition: 'box-shadow 150ms ease' }
const gradientStates = (hover: string[], active: string[], type: 'linear' | 'radial' = 'linear'): StateOverrides => interactive({ backgroundGradient: gradient(hover, type), shadow: '{shadow.md}' }, { backgroundGradient: gradient(active, type), shadow: 'none' })

const glow = (token: string, strength: number, spread: string) => `0 0 0 1px ${mix(token, 40)}, ${spread} ${mix(token, strength)}`
const GLASS: StyleProps = { backdropFilter: 'blur(12px) saturate(140%)', borderWidth: '{border.hairline}', shadow: '{shadow.sm}', color: '{color.text.primary}' }

const soft = (name: string, bg: string, text: string, hover: StyleProps): VariantInput => ({ name, style: { background: bg, color: text, borderColor: 'transparent' }, states: interactive(hover) })
const quiet = (name: string, text: string, border: string, hoverBg: string): VariantInput => ({ name, style: { background: 'transparent', color: text, borderColor: border }, states: interactive({ background: hoverBg }) })

export const buttonGallery: GalleryItem[] = [
  style('btn-pill', 'Rounded (pill)', 'buttons', 'Fully rounded ends for friendly, high-emphasis actions.', simple('Get started', fills({ radius: '{radius.full}' }), 'Pill-shaped action button. The radius comes from the full-radius token, so it stays a pill at every size.', ['pill', 'rounded'])),
  style('btn-square', 'Rectangle', 'buttons', 'Square corners for dense, technical interfaces.', simple('Run query', fills({ radius: '{radius.none}' }), 'Square-cornered action button for tables, toolbars and data-heavy screens.', ['square', 'rectangle'])),
  fromTemplate('btn-rounded-rect', 'primary-button', 'Rounded rectangle', 'buttons', 'The system button radius with six emphasis levels and every state.'),
  style('btn-gradient', 'Gradient', 'buttons', 'Token-based gradient fill; every colour stop is a token.', simple('Upgrade plan', [
    { name: 'Brand', description: 'Primary into its pressed shade', style: { ...GRADIENT_LOOK, background: PRIMARY, backgroundGradient: gradient([PRIMARY, PRIMARY_ACTIVE]) }, states: gradientStates([PRIMARY_HOVER, PRIMARY_ACTIVE], [PRIMARY_ACTIVE, PRIMARY_ACTIVE]) },
    { name: 'Duo', description: 'Primary into the secondary colour', style: { ...GRADIENT_LOOK, background: PRIMARY, backgroundGradient: gradient([PRIMARY, '{color.interactive.secondary}']) }, states: gradientStates([PRIMARY_HOVER, '{color.interactive.secondary-hover}'], [PRIMARY_ACTIVE, '{color.interactive.secondary-hover}']) },
    { name: 'Spotlight', description: 'Radial highlight from the centre', style: { ...GRADIENT_LOOK, background: PRIMARY, backgroundGradient: gradient([PRIMARY_HOVER, PRIMARY_ACTIVE], 'radial') }, states: gradientStates([PRIMARY, PRIMARY_ACTIVE], [PRIMARY_ACTIVE, PRIMARY_ACTIVE], 'radial') },
  ], 'Gradient action button. The solid background underneath is the fallback and the disabled state replaces the gradient.', ['gradient'])),
  style('btn-glow', 'Glow', 'buttons', 'Coloured halo built from the fill token; stronger on hover.', simple('Launch', [
    { name: 'Primary', style: { background: PRIMARY, color: '{color.text.on-primary}', borderColor: PRIMARY, shadow: glow('color.interactive.primary', 55, '0 8px 24px -4px'), transition: 'box-shadow 200ms ease, background-color 150ms ease' }, states: interactive({ background: PRIMARY_HOVER, shadow: glow('color.interactive.primary', 70, '0 12px 32px -4px') }, { background: PRIMARY_ACTIVE, shadow: glow('color.interactive.primary', 45, '0 4px 12px -2px') }, { focus: { shadow: `${FOCUS_RING}, 0 8px 24px -4px ${mix('color.interactive.primary', 55)}` } }) },
    { name: 'Success', style: { background: '{color.feedback.success}', color: '{color.text.on-primary}', borderColor: '{color.feedback.success}', shadow: glow('color.feedback.success', 55, '0 8px 24px -4px'), transition: 'box-shadow 200ms ease' }, states: interactive({ shadow: glow('color.feedback.success', 70, '0 12px 32px -4px') }, { shadow: glow('color.feedback.success', 45, '0 4px 12px -2px') }) },
    { name: 'Outline glow', style: { background: 'transparent', color: '{color.text.link}', borderColor: PRIMARY, shadow: `0 0 16px -2px ${mix('color.interactive.primary', 50)}`, transition: 'box-shadow 200ms ease' }, states: interactive({ background: '{color.interactive.primary-subtle}', shadow: `0 0 24px -2px ${mix('color.interactive.primary', 70)}` }) },
  ], 'Button with a token-coloured glow. The halo is a box-shadow mixed from the fill token, so it follows theme changes.', ['glow', 'shadow'])),
  style('btn-glass', 'Glass', 'buttons', 'Translucent fill with background blur and a hairline edge.', simple('Preview', [
    { name: 'Frosted', style: { ...GLASS, background: mix('color.surface.default', 55), borderColor: mix('color.text.primary', 16) }, states: interactive({ background: mix('color.surface.default', 75) }, { background: mix('color.surface.default', 85) }) },
    { name: 'Tinted', style: { ...GLASS, background: mix('color.interactive.primary', 18), borderColor: mix('color.interactive.primary', 40) }, states: interactive({ background: mix('color.interactive.primary', 28) }, { background: mix('color.interactive.primary', 36) }) },
  ], 'Glass button for use over imagery or coloured surfaces. Check text contrast against the real backdrop it will sit on.', ['glass', 'blur']), { backdrop: 'mesh' }),
  style('btn-outline', 'Outline', 'buttons', 'Border only; the fill appears on hover.', simple('View details', [
    quiet('Primary', '{color.text.link}', PRIMARY, '{color.interactive.primary-subtle}'),
    quiet('Neutral', '{color.text.primary}', '{color.border.strong}', '{color.background.muted}'),
    quiet('Danger', '{color.text.error}', '{color.feedback.error}', '{color.feedback.error-bg}'),
  ], 'Outlined button for secondary actions that still need a clear boundary.', ['outline'])),
  style('btn-ghost', 'Ghost', 'buttons', 'No border or fill until hovered; for toolbars and inline actions.', simple('Cancel', [
    quiet('Neutral', '{color.text.primary}', 'transparent', '{color.background.muted}'),
    quiet('Primary', '{color.text.link}', 'transparent', '{color.interactive.primary-subtle}'),
    quiet('Danger', '{color.text.error}', 'transparent', '{color.feedback.error-bg}'),
  ], 'Ghost button with the lowest emphasis. The hover fill is the only affordance, so keep labels explicit.', ['ghost', 'text'])),
  fromTemplate('btn-icon', 'icon-button', 'Icon buttons', 'buttons', 'Square icon-only control in neutral, primary and ghost looks; the accessible label is required.'),
  style('btn-split', 'Split button', 'buttons', 'Main action joined to a menu of related actions.', () => {
    const look: StyleProps = { background: PRIMARY, color: '{color.text.on-primary}', borderColor: PRIMARY }
    const states: StateOverrides = { hover: { background: PRIMARY_HOVER, borderColor: PRIMARY_HOVER }, active: { background: PRIMARY_ACTIVE, borderColor: PRIMARY_ACTIVE }, focus: FOCUS, disabled: DISABLED_STYLE }
    const menu = createNode('menu', { name: 'Menu panel', content: { items: ['Save and close', 'Save as template', 'Save a copy'] }, a11y: { label: 'More save options' }, hidden: true, style: { minHeight: '0', width: '100%' } })
    const main = createNode('button', { name: 'Main action', content: { label: 'Save changes', iconPlacement: 'none' }, style: { ...look, radius: '{button.radius} 0 0 {button.radius}' }, states })
    const caret = createNode('icon-button', { name: 'Menu trigger', content: { icon: 'chevron-down', iconPlacement: 'only' }, a11y: { label: 'More save options' }, style: { ...look, radius: '0 {button.radius} {button.radius} 0', iconSize: '{sizing.icon-sm}' }, states, interactions: [{ id: newId('ix'), trigger: 'click', type: 'open-dropdown', target: menu.id }] })
    const row = createNode('stack', { name: 'Buttons', style: { display: 'inline-flex', direction: 'row', align: 'stretch', gap: '{border.default}' }, children: [main, caret] })
    const root = createNode('stack', { name: 'Split button', style: { display: 'inline-flex', direction: 'column', align: 'start', gap: '{spacing.1}' }, children: [row, menu] })
    return {
      root, sizes: GAP_SIZES, composition: true,
      variants: [{ name: 'Default', description: 'Menu opens under the leading edge', style: {} }, { name: 'End aligned', description: 'Menu hugs the trailing edge', style: { align: 'end' } }],
      tags: ['button', 'split', 'menu'], description: 'A default action plus a trigger that opens related actions. The trigger exposes aria-expanded and aria-controls.',
    }
  }, { previewNote: 'Press the arrow to open the menu.' }),
  style('btn-soft', 'Soft tonal', 'buttons', 'Tinted fill with coloured text; calmer than a solid button.', simple('Add filter', [
    soft('Primary', '{color.interactive.primary-subtle}', '{color.text.link}', { background: '{color.interactive.primary-subtle-hover}' }),
    soft('Success', '{color.feedback.success-bg}', '{color.text.success}', { borderColor: '{color.feedback.success-border}' }),
    soft('Warning', '{color.feedback.warning-bg}', '{color.text.warning}', { borderColor: '{color.feedback.warning-border}' }),
    soft('Danger', '{color.feedback.error-bg}', '{color.text.error}', { borderColor: '{color.feedback.error-border}' }),
  ], 'Tonal button that pairs a subtle fill with its matching text token.', ['soft', 'tonal'])),
  style('btn-raised', 'Raised', 'buttons', 'Hard bottom edge that lifts on hover and sinks when pressed.', simple('Continue', [
    { name: 'Primary', style: { background: PRIMARY, color: '{color.text.on-primary}', borderColor: PRIMARY, shadow: `0 2px 0 0 ${PRIMARY_ACTIVE}, {shadow.md}`, transition: 'transform 120ms ease, box-shadow 120ms ease' }, states: interactive({ background: PRIMARY_HOVER, transform: 'translateY(-1px)', shadow: `0 3px 0 0 ${PRIMARY_ACTIVE}, {shadow.lg}` }, { background: PRIMARY_ACTIVE, transform: 'translateY(2px)', shadow: '{shadow.xs}' }) },
    { name: 'Neutral', style: { background: '{color.surface.default}', color: '{color.text.primary}', borderColor: '{color.border.default}', shadow: '0 2px 0 0 {color.border.strong}, {shadow.sm}', transition: 'transform 120ms ease, box-shadow 120ms ease' }, states: interactive({ background: '{color.background.subtle}', transform: 'translateY(-1px)', shadow: '0 3px 0 0 {color.border.strong}, {shadow.md}' }, { background: '{color.background.muted}', transform: 'translateY(2px)', shadow: '{shadow.xs}' }) },
  ], 'Tactile button with a visible pressed state. Movement only runs when the user allows motion.', ['raised', '3d', 'pressed'])),
  style('btn-link', 'Text link button', 'buttons', 'Looks like a link, behaves like a button; underlines on hover.', simple('Learn more', [
    { name: 'Primary', style: { background: 'transparent', color: '{color.text.link}', borderColor: 'transparent', textDecoration: 'none' }, states: interactive({ color: PRIMARY_HOVER, textDecoration: 'underline' }) },
    { name: 'Neutral', style: { background: 'transparent', color: '{color.text.primary}', borderColor: 'transparent', textDecoration: 'none' }, states: interactive({ textDecoration: 'underline' }) },
  ], 'Text-only button for low-emphasis actions inside copy. Use a real link when it navigates.', ['text', 'link', 'underline'])),
]
