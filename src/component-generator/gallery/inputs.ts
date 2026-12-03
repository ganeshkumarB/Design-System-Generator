/** Input styles. Each root is a real labelled input; variants change the field treatment and its states. */
import type { StateOverrides, StyleProps } from '../types/component.types'
import type { SizeInput, VariantInput } from '../engine/componentFactory'
import { createNode, DISABLED_STYLE, FOCUS_RING } from '../engine/componentComposer'
import { FIELD_SIZES, fromTemplate, style } from './shared'
import type { GalleryItem } from './types'

const PRIMARY = '{color.interactive.primary}'
const ERROR = '{color.feedback.error}'
const ring = (border = PRIMARY): StateOverrides => ({ hover: { borderColor: '{color.border.strong}' }, focus: { borderColor: border, shadow: FOCUS_RING }, disabled: DISABLED_STYLE })
/** Underlined fields thicken the line in the primary colour instead of drawing a ring around nothing */
const underlineStates = (color = PRIMARY): StateOverrides => ({ hover: { borderColor: '{color.border.strong}' }, focus: { borderColor: color, shadow: `0 2px 0 0 ${color}` }, disabled: { color: '{color.disabled.text}', borderColor: '{color.disabled.border}', cursor: 'not-allowed' } })

const OUTLINED: StyleProps = { background: '{color.surface.default}', color: '{color.text.primary}', borderWidth: '{border.default}', borderStyle: 'solid', borderColor: '{color.border.default}', radius: '{input.radius}' }
const FILLED: StyleProps = { background: '{color.surface.sunken}', color: '{color.text.primary}', borderWidth: '0 0 {border.strong} 0', borderStyle: 'solid', borderColor: '{color.border.strong}', radius: '{input.radius} {input.radius} 0 0' }
const UNDERLINE: StyleProps = { background: 'transparent', color: '{color.text.primary}', borderWidth: '0 0 {border.default} 0', borderStyle: 'solid', borderColor: '{color.border.default}', radius: '0' }
const filledStates = (color = PRIMARY): StateOverrides => ({ hover: { background: '{color.background.muted}' }, focus: { borderColor: color, shadow: FOCUS_RING }, disabled: DISABLED_STYLE })

const field = (label: string, placeholder: string, variants: VariantInput[], description: string, tags: string[], padding = '0 {spacing.3}', sizes: SizeInput[] = FIELD_SIZES) => () => {
  const root = createNode('input', { name: 'Input', content: { label, placeholder }, style: { width: '100%', maxWidth: '{container.sm}', padding } })
  return {
    root, variants, sizes,
    props: [{ name: 'label', type: 'string' as const, default: label, bind: `${root.id}.content.label`, description: 'Visible field label' }, { name: 'placeholder', type: 'string' as const, default: placeholder, bind: `${root.id}.content.placeholder`, description: 'Example value shown while empty' }],
    tags: ['form', 'input', ...tags], description,
  }
}

export const inputGallery: GalleryItem[] = [
  style('input-outlined', 'Outlined', 'inputs', 'Full border on a clear surface; the safe default for forms.', field('Work email', 'name@company.com', [
    { name: 'Default', style: OUTLINED, states: ring() },
    { name: 'Invalid', description: 'Validation failed; pair with an error message', style: { ...OUTLINED, borderColor: ERROR }, states: ring(ERROR) },
    { name: 'Strong', description: 'Heavier border for low-contrast pages', style: { ...OUTLINED, borderWidth: '{border.strong}', borderColor: '{color.border.strong}' }, states: ring() },
  ], 'Outlined text field with a visible label, hover, focus ring and disabled state.', ['outlined'])),
  style('input-filled', 'Filled', 'inputs', 'Sunken fill with a bottom line; reads well on cards.', field('Company name', 'Acme Inc.', [
    { name: 'Default', style: FILLED, states: filledStates() },
    { name: 'Invalid', description: 'Validation failed', style: { ...FILLED, borderColor: ERROR }, states: filledStates(ERROR) },
  ], 'Filled text field. The fill separates it from the surface, the bottom line marks it as editable.', ['filled'])),
  style('input-underline', 'Underline', 'inputs', 'A single line under the text; minimal and compact.', field('Project name', 'Untitled project', [
    { name: 'Default', style: UNDERLINE, states: underlineStates() },
    { name: 'Invalid', description: 'Validation failed', style: { ...UNDERLINE, borderColor: ERROR }, states: underlineStates(ERROR) },
  ], 'Underlined text field. Focus thickens the line in the primary colour so it stays visible without a box.', ['underline', 'minimal'], '0 {spacing.1}')),
  style('input-floating', 'Floating labels', 'inputs', 'The label sits inside the field and moves up on focus or when filled.', () => {
    const root = createNode('input', { name: 'Input', content: { label: 'Email address', placeholder: '', labelMode: 'floating' }, style: { width: '100%', maxWidth: '{container.sm}', padding: '{spacing.4} {spacing.3} {spacing.1}', minHeight: 'calc({input.height-lg} + {spacing.2})' } })
    return {
      root,
      sizes: [{ name: 'md', style: { minHeight: 'calc({input.height-lg} + {spacing.2})', typography: 'body' } }, { name: 'lg', style: { minHeight: 'calc({input.height-lg} + {spacing.4})', typography: 'body-lg' } }],
      variants: [
        { name: 'Outlined', style: OUTLINED, states: ring() },
        { name: 'Filled', style: FILLED, states: filledStates() },
        { name: 'Underline', style: UNDERLINE, states: underlineStates() },
      ],
      props: [{ name: 'label', type: 'string' as const, default: 'Email address', bind: `${root.id}.content.label`, description: 'Label shown inside the field' }],
      tags: ['form', 'input', 'floating label'], description: 'Text field with a floating label. The label is a real label element, so it stays the accessible name in both positions.',
    }
  }, { previewNote: 'Focus the field to see the label move.' }),
  style('input-rounded', 'Rounded', 'inputs', 'Pill-shaped field for search bars and chat composers.', field('Message', 'Write a reply', [
    { name: 'Default', style: { ...OUTLINED, radius: '{radius.full}' }, states: ring() },
    { name: 'Filled', description: 'Tinted fill without a border', style: { ...OUTLINED, radius: '{radius.full}', background: '{color.surface.sunken}', borderColor: 'transparent' }, states: filledStates() },
  ], 'Fully rounded text field. Extra horizontal padding keeps the text clear of the curved ends.', ['rounded', 'pill'], '0 {spacing.4}')),
  fromTemplate('input-search', 'search-field', 'Search inputs', 'inputs', 'Leading search icon with an accessible name in place of a visible label.'),
]
