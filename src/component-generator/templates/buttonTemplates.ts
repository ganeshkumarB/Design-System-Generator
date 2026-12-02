/**
 * Button templates plus the small helpers every template file shares
 * (size scales and the `TemplateDef` wrapper). Every value is a token reference.
 */
import type { ComponentDefinition, GenCategory, PropDef, StateOverrides, StyleProps, TemplateDef } from '../types/component.types'
import { createComponent, type CreateComponentInput, type SizeInput, type VariantInput } from '../engine/componentFactory'
import { createNode, DISABLED_STYLE, FOCUS_RING, LOADING_STYLE } from '../engine/componentComposer'

/** Sizes for text-led controls (checkbox rows, badges, toggles): type scale and gap only */
export const TEXT_SIZES: SizeInput[] = [
  { name: 'xs', style: { typography: 'caption', gap: '{spacing.1}' } },
  { name: 'sm', style: { typography: 'body-sm', gap: '{spacing.2}' } },
  { name: 'md', style: { typography: 'body', gap: '{spacing.2}' } },
  { name: 'lg', style: { typography: 'body-lg', gap: '{spacing.3}' } },
  { name: 'xl', style: { typography: 'body-lg', gap: '{spacing.4}' } },
]

/** Sizes for layout containers: gap only, so children keep their own padding */
export const GAP_SIZES: SizeInput[] = [
  { name: 'xs', style: { gap: '{spacing.1}' } },
  { name: 'sm', style: { gap: '{spacing.2}' } },
  { name: 'md', style: { gap: '{spacing.3}' } },
  { name: 'lg', style: { gap: '{spacing.4}' } },
  { name: 'xl', style: { gap: '{spacing.6}' } },
]

/** Sizes for cards and panels: padding and inner gap */
export const PANEL_SIZES: SizeInput[] = [
  { name: 'xs', style: { padding: '{spacing.3}', gap: '{spacing.2}' } },
  { name: 'sm', style: { padding: '{spacing.4}', gap: '{spacing.3}' } },
  { name: 'md', style: { padding: '{card.padding}', gap: '{spacing.4}' } },
  { name: 'lg', style: { padding: '{spacing.6}', gap: '{spacing.5}' } },
  { name: 'xl', style: { padding: '{spacing.8}', gap: '{spacing.6}' } },
]

/** Wrap a builder as a template; `build` stamps the template id onto the definition */
export function tpl(id: string, name: string, category: GenCategory, description: string, build: () => Omit<CreateComponentInput, 'name' | 'category'> & { name?: string }, composition = false): TemplateDef {
  const def: TemplateDef = {
    id, name, category, description,
    build: (): ComponentDefinition => {
      const input = build()
      return createComponent({ ...input, name: input.name ?? name, category, templateId: id, composition: composition || input.composition })
    },
  }
  if (composition) def.composition = true
  return def
}

const INTERACTIVE_STATES = (hover: StyleProps, active?: StyleProps): StateOverrides => ({ hover, active: active ?? hover, focus: { shadow: FOCUS_RING }, disabled: DISABLED_STYLE, loading: LOADING_STYLE })

const BUTTON_LOOK: StyleProps = { borderWidth: '{border.default}', borderStyle: 'solid', radius: '{button.radius}', fontWeight: '{text.label.weight}' }

/** The six button looks, reused by every template that embeds a button */
export const BUTTON_VARIANTS: VariantInput[] = [
  { name: 'Primary', description: 'The one main action on a view', style: { ...BUTTON_LOOK, background: '{color.interactive.primary}', color: '{color.text.on-primary}', borderColor: '{color.interactive.primary}' }, states: INTERACTIVE_STATES({ background: '{color.interactive.primary-hover}', borderColor: '{color.interactive.primary-hover}' }, { background: '{color.interactive.primary-active}', borderColor: '{color.interactive.primary-active}' }) },
  { name: 'Secondary', description: 'Supporting actions next to a primary', style: { ...BUTTON_LOOK, background: '{color.interactive.neutral}', color: '{color.text.primary}', borderColor: '{color.border.default}' }, states: INTERACTIVE_STATES({ background: '{color.interactive.neutral-hover}', borderColor: '{color.border.strong}' }) },
  { name: 'Tertiary', description: 'Low-emphasis action on a tinted fill', style: { ...BUTTON_LOOK, background: '{color.interactive.primary-subtle}', color: '{color.text.link}', borderColor: 'transparent' }, states: INTERACTIVE_STATES({ background: '{color.interactive.primary-subtle-hover}' }) },
  { name: 'Ghost', description: 'Toolbar and inline actions without a fill', style: { ...BUTTON_LOOK, background: 'transparent', color: '{color.text.primary}', borderColor: 'transparent' }, states: INTERACTIVE_STATES({ background: '{color.background.muted}' }) },
  { name: 'Destructive', description: 'Irreversible or dangerous actions', style: { ...BUTTON_LOOK, background: '{color.feedback.error}', color: '{color.text.on-error}', borderColor: '{color.feedback.error}' }, states: INTERACTIVE_STATES({ background: '{color.feedback.error-hover}', borderColor: '{color.feedback.error-hover}' }) },
  { name: 'Outline', description: 'Secondary emphasis on busy surfaces', style: { ...BUTTON_LOOK, background: '{color.surface.default}', color: '{color.text.primary}', borderColor: '{color.border.strong}' }, states: INTERACTIVE_STATES({ background: '{color.background.muted}' }) },
]

/** Node-level style for a button used as a child inside a composition (variants only reach the root) */
export const childButtonStyle = (look: 'primary' | 'secondary' | 'ghost' | 'outline'): StyleProps => {
  const base: Record<typeof look, StyleProps> = {
    primary: { background: '{color.interactive.primary}', color: '{color.text.on-primary}', borderColor: '{color.interactive.primary}' },
    secondary: { background: '{color.interactive.neutral}', color: '{color.text.primary}', borderColor: '{color.border.default}' },
    ghost: { background: 'transparent', color: '{color.text.primary}', borderColor: 'transparent' },
    outline: { background: '{color.surface.default}', color: '{color.text.primary}', borderColor: '{color.border.strong}' },
  }
  return { ...BUTTON_LOOK, minHeight: '{sizing.control-sm}', padding: '0 {spacing.3}', typography: 'body-sm', ...base[look] }
}
export const childButtonStates = (look: 'primary' | 'secondary' | 'ghost' | 'outline'): StateOverrides => {
  const hover: Record<typeof look, StyleProps> = {
    primary: { background: '{color.interactive.primary-hover}', borderColor: '{color.interactive.primary-hover}' },
    secondary: { background: '{color.interactive.neutral-hover}', borderColor: '{color.border.strong}' },
    ghost: { background: '{color.background.muted}' },
    outline: { background: '{color.background.muted}' },
  }
  return { hover: hover[look], focus: { shadow: FOCUS_RING }, disabled: DISABLED_STYLE }
}

const labelProp = (nodeId: string, defaultLabel: string, description = 'Visible label'): PropDef => ({ name: 'label', type: 'string', default: defaultLabel, bind: `${nodeId}.content.label`, description })

export const buttonTemplates: TemplateDef[] = [
  tpl('primary-button', 'Action button', 'buttons', 'Six emphasis levels from primary to destructive, five sizes, every state covered.', () => {
    const root = createNode('button', { name: 'Button', content: { label: 'Save changes', iconPlacement: 'none' } })
    return { root, variants: BUTTON_VARIANTS, props: [labelProp(root.id, 'Save changes')], tags: ['button', 'action', 'cta'], description: 'Triggers an action. Use the Primary variant once per view and lower-emphasis variants for everything else.' }
  }),
  tpl('icon-button', 'Icon button', 'buttons', 'Square control for a single, well-known action; the accessible label doubles as its tooltip.', () => {
    const root = createNode('icon-button', { name: 'Icon button', content: { icon: 'plus', iconPlacement: 'only' }, a11y: { label: 'Add item' } })
    const base: StyleProps = { borderWidth: '{border.default}', borderStyle: 'solid', radius: '{button.radius}' }
    return {
      root,
      variants: [
        { name: 'Neutral', style: { ...base, background: '{color.interactive.neutral}', color: '{color.text.primary}', borderColor: '{color.border.default}' }, states: INTERACTIVE_STATES({ background: '{color.interactive.neutral-hover}' }) },
        { name: 'Primary', style: { ...base, background: '{color.interactive.primary}', color: '{color.text.on-primary}', borderColor: '{color.interactive.primary}' }, states: INTERACTIVE_STATES({ background: '{color.interactive.primary-hover}' }) },
        { name: 'Ghost', style: { ...base, background: 'transparent', color: '{color.text.secondary}', borderColor: 'transparent' }, states: INTERACTIVE_STATES({ background: '{color.background.muted}', color: '{color.text.primary}' }) },
      ],
      sizes: [
        { name: 'xs', style: { width: 'calc({sizing.control-sm} - 4px)', height: 'calc({sizing.control-sm} - 4px)', iconSize: '{sizing.icon-sm}' } },
        { name: 'sm', style: { width: '{sizing.control-sm}', height: '{sizing.control-sm}', iconSize: '{sizing.icon-sm}' } },
        { name: 'md', style: { width: '{sizing.control-md}', height: '{sizing.control-md}', iconSize: '{sizing.icon-md}' } },
        { name: 'lg', style: { width: '{sizing.control-lg}', height: '{sizing.control-lg}', iconSize: '{sizing.icon-lg}' } },
        { name: 'xl', style: { width: 'calc({sizing.control-lg} + 8px)', height: 'calc({sizing.control-lg} + 8px)', iconSize: '{sizing.icon-lg}' } },
      ],
      tags: ['button', 'icon'], description: 'Icon-only action for toolbars and dense rows. The accessible label is required and shown as the tooltip.',
    }
  }),
  tpl('button-group', 'Button group', 'buttons', 'Primary, secondary and ghost buttons laid out as one action bar.', () => {
    const primary = createNode('button', { name: 'Primary action', content: { label: 'Publish', iconPlacement: 'none' }, style: childButtonStyle('primary'), states: childButtonStates('primary') })
    const secondary = createNode('button', { name: 'Secondary action', content: { label: 'Save draft', iconPlacement: 'none' }, style: childButtonStyle('secondary'), states: childButtonStates('secondary') })
    const ghost = createNode('button', { name: 'Tertiary action', content: { label: 'Cancel', iconPlacement: 'none' }, style: childButtonStyle('ghost'), states: childButtonStates('ghost') })
    const root = createNode('stack', { name: 'Action bar', style: { direction: 'row', align: 'center', gap: '{spacing.2}', wrap: true }, children: [ghost, secondary, primary] })
    return {
      root, sizes: GAP_SIZES,
      variants: [
        { name: 'End aligned', description: 'Primary action on the trailing edge (dialogs, forms)', style: { justify: 'end' } },
        { name: 'Start aligned', description: 'Primary action first (toolbars)', style: { justify: 'start', direction: 'row' } },
        { name: 'Stacked', description: 'Full-width stacked actions for narrow layouts', style: { direction: 'column', align: 'stretch' } },
      ],
      tags: ['button', 'group', 'actions'], description: 'Groups the actions of a form or dialog. Cancel sits furthest from the primary action so the eye lands on the primary last.',
    }
  }),
]
