/** Form control templates. Labels are real nodes or `content.label` so every field has an accessible name. */
import type { StyleProps, TemplateDef } from '../types/component.types'
import { createNode, FOCUS_RING, DISABLED_STYLE } from '../engine/componentComposer'
import { GAP_SIZES, TEXT_SIZES, tpl } from './buttonTemplates'

const FIELD_SIZES = [
  { name: 'xs', style: { minHeight: 'calc({sizing.control-sm} - 4px)', padding: '0 {spacing.2}', typography: 'caption' } },
  { name: 'sm', style: { minHeight: '{input.height-sm}', padding: '0 {spacing.2}', typography: 'body-sm' } },
  { name: 'md', style: { minHeight: '{input.height-md}', padding: '0 {spacing.3}', typography: 'body' } },
  { name: 'lg', style: { minHeight: '{input.height-lg}', padding: '0 {spacing.4}', typography: 'body-lg' } },
  { name: 'xl', style: { minHeight: 'calc({input.height-lg} + 8px)', padding: '0 {spacing.5}', typography: 'body-lg' } },
]

const fieldLook: StyleProps = { background: '{color.surface.default}', color: '{color.text.primary}', borderWidth: '{border.default}', borderStyle: 'solid', borderColor: '{color.border.default}', radius: '{input.radius}' }
const fieldStates = (border = '{color.interactive.primary}') => ({ hover: { borderColor: '{color.border.strong}' }, focus: { borderColor: border, shadow: FOCUS_RING }, disabled: DISABLED_STYLE })

const FIELD_VARIANTS = [
  { name: 'Default', style: fieldLook, states: fieldStates() },
  { name: 'Invalid', description: 'Validation failed; pair with an error message below the field', style: { ...fieldLook, borderColor: '{color.feedback.error}' }, states: fieldStates('{color.feedback.error}') },
  { name: 'Filled', description: 'Sunken fill for forms on cards', style: { ...fieldLook, background: '{color.surface.sunken}', borderColor: 'transparent' }, states: { hover: { background: '{color.background.muted}' }, focus: { borderColor: '{color.interactive.primary}', shadow: FOCUS_RING }, disabled: DISABLED_STYLE } },
]

export const inputTemplates: TemplateDef[] = [
  tpl('text-field', 'Text field', 'inputs', 'Label, input and hint as separate nodes; the input stays labelled on its own.', () => {
    const input = createNode('input', { name: 'Input', content: { label: 'Email address', placeholder: 'name@company.com' } })
    const hint = createNode('text', { name: 'Hint', content: { description: 'We only use this for account notices.' }, style: { color: '{color.text.tertiary}', typography: 'caption', margin: '0' } })
    const root = createNode('stack', { name: 'Field', style: { direction: 'column', gap: '{spacing.1}', align: 'stretch', width: '100%', maxWidth: '{container.sm}' }, children: [input, hint] })
    return {
      root, sizes: GAP_SIZES,
      variants: [{ name: 'Default', style: {} }, { name: 'Compact', description: 'Tighter rhythm for dense forms', style: { gap: '0' } }],
      props: [
        { name: 'label', type: 'string', default: 'Email address', bind: `${input.id}.content.label`, description: 'Visible field label' },
        { name: 'placeholder', type: 'string', default: 'name@company.com', bind: `${input.id}.content.placeholder`, description: 'Example value shown while empty' },
        { name: 'hint', type: 'string', default: 'We only use this for account notices.', bind: `${hint.id}.content.description`, description: 'Helper text under the field' },
      ],
      tags: ['form', 'input', 'text'], description: 'Single-line text entry with a visible label and helper text.',
    }
  }),
  tpl('search-field', 'Search field', 'inputs', 'Input with a leading search icon and an accessible label in place of a visible one.', () => {
    const root = createNode('input', { name: 'Search', content: { placeholder: 'Search…', icon: 'search', iconPlacement: 'left' }, a11y: { label: 'Search' }, style: { width: '100%', maxWidth: '{container.sm}' } })
    return { root, variants: FIELD_VARIANTS, sizes: FIELD_SIZES, props: [{ name: 'placeholder', type: 'string', default: 'Search…', bind: `${root.id}.content.placeholder`, description: 'Prompt shown while empty' }], tags: ['form', 'search'], description: 'Search input for lists and tables. The placeholder is a prompt; the accessible name is "Search".' }
  }),
  tpl('select-field', 'Select', 'inputs', 'Native select with a label, for 5 to 15 options.', () => {
    const root = createNode('select', { name: 'Select', content: { label: 'Region', items: ['Europe', 'North America', 'Asia Pacific', 'Latin America'] }, style: { width: '100%', maxWidth: '{container.sm}' } })
    return { root, variants: FIELD_VARIANTS, sizes: FIELD_SIZES, tags: ['form', 'select'], description: 'Single choice from a short list using the native select, so it works on every platform and with every assistive technology.' }
  }),
  tpl('textarea-field', 'Textarea', 'inputs', 'Multi-line text entry sized for a few sentences.', () => {
    const root = createNode('textarea', { name: 'Textarea', content: { label: 'Notes', placeholder: 'Add context for the reviewer' }, style: { width: '100%', maxWidth: '{container.sm}' } })
    return {
      root, variants: FIELD_VARIANTS,
      sizes: FIELD_SIZES.map((s) => ({ ...s, style: { ...s.style, minHeight: `calc(${s.style.minHeight} * 2.5)`, padding: '{spacing.2} {spacing.3}' } })),
      tags: ['form', 'textarea'], description: 'Free text for comments and notes. Height suggests the expected length of the answer.',
    }
  }),
  tpl('checkbox-row', 'Checkbox row', 'inputs', 'Checkbox with its label in one clickable row.', () => {
    const root = createNode('checkbox', { name: 'Checkbox', content: { label: 'Email me a weekly summary', value: false } })
    return {
      root, sizes: TEXT_SIZES,
      variants: [
        { name: 'Default', style: { color: '{color.text.primary}' }, states: { hover: { color: '{color.text.primary}' }, focus: { shadow: FOCUS_RING, radius: '{radius.sm}' }, disabled: { color: '{color.disabled.text}', cursor: 'not-allowed' } } },
        { name: 'Card', description: 'Bordered option for choice lists', style: { color: '{color.text.primary}', padding: '{spacing.3}', borderWidth: '{border.default}', borderStyle: 'solid', borderColor: '{color.border.default}', radius: '{radius.md}', width: '100%' }, states: { hover: { borderColor: '{color.border.strong}' }, focus: { shadow: FOCUS_RING }, disabled: { color: '{color.disabled.text}', cursor: 'not-allowed' } } },
      ],
      props: [{ name: 'label', type: 'string', default: 'Email me a weekly summary', bind: `${root.id}.content.label`, description: 'Label stating the positive case' }],
      tags: ['form', 'checkbox'], description: 'Independent on/off choice that applies on submit. The whole row is the hit target.',
    }
  }),
  tpl('toggle-row', 'Toggle row', 'inputs', 'Switch with its label, for settings that apply immediately.', () => {
    const root = createNode('toggle', { name: 'Toggle', content: { label: 'Dark mode', value: false } })
    return {
      root, sizes: TEXT_SIZES,
      variants: [
        { name: 'Default', style: { color: '{color.text.primary}' }, states: { hover: { color: '{color.text.primary}' }, focus: { shadow: FOCUS_RING, radius: '{radius.full}' }, disabled: { color: '{color.disabled.text}', cursor: 'not-allowed' } } },
        { name: 'Row', description: 'Label first, switch at the end, for settings lists', style: { color: '{color.text.primary}', direction: 'row', justify: 'space-between', width: '100%', padding: '{spacing.3} 0', borderWidth: '0 0 {border.default} 0', borderStyle: 'solid', borderColor: '{color.border.subtle}', display: 'flex' }, states: { hover: {}, focus: { shadow: FOCUS_RING }, disabled: { color: '{color.disabled.text}', cursor: 'not-allowed' } } },
      ],
      props: [{ name: 'label', type: 'string', default: 'Dark mode', bind: `${root.id}.content.label`, description: 'Name of the setting, not its state' }],
      tags: ['form', 'toggle', 'switch'], description: 'Immediate on/off setting rendered as role="switch" with aria-checked.',
    }
  }),
]
