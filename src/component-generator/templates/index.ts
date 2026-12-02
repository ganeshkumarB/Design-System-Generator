/**
 * Template catalogue. Buttons, inputs, cards and navigation live in their own files;
 * the smaller data-display, feedback and layout templates are defined here.
 */
import type { StyleProps, TemplateDef } from '../types/component.types'
import { createNode, FOCUS_RING } from '../engine/componentComposer'
import { buttonTemplates, childButtonStates, childButtonStyle, GAP_SIZES, PANEL_SIZES, TEXT_SIZES, tpl } from './buttonTemplates'
import { cardTemplates } from './cardTemplates'
import { inputTemplates } from './inputTemplates'
import { navigationTemplates } from './navigationTemplates'

export { buttonTemplates, cardTemplates, inputTemplates, navigationTemplates, tpl, TEXT_SIZES, GAP_SIZES, PANEL_SIZES }

const tone = (name: 'neutral' | 'primary' | 'success' | 'warning' | 'error' | 'info'): StyleProps => {
  switch (name) {
    case 'neutral': return { background: '{color.background.muted}', color: '{color.text.secondary}' }
    case 'primary': return { background: '{color.interactive.primary-subtle}', color: '{color.text.link}' }
    default: return { background: `{color.feedback.${name}-bg}`, color: `{color.text.${name}}` }
  }
}

const placeholder = (label: string) => createNode('box', { name: label, style: { minHeight: 'calc({sizing.touch-target} * 2)', background: '{color.background.muted}', radius: '{radius.md}', borderWidth: '{border.default}', borderStyle: 'dashed', borderColor: '{color.border.default}' } })

export const dataDisplayTemplates: TemplateDef[] = [
  tpl('badge', 'Badge', 'data-display', 'Status or count label in six tones; colour never carries the meaning alone.', () => {
    const root = createNode('badge', { name: 'Badge', content: { label: 'Active', tone: 'success' } })
    return {
      root, sizes: TEXT_SIZES.map((s) => ({ ...s, style: { ...s.style, padding: s.name === 'xs' ? '0 {spacing.1}' : '0 {spacing.2}', minHeight: s.name === 'lg' || s.name === 'xl' ? 'calc({sizing.control-sm} - 8px)' : 'calc({sizing.control-sm} - 12px)' } })),
      variants: (['neutral', 'primary', 'success', 'warning', 'error', 'info'] as const).map((t) => ({ name: t[0].toUpperCase() + t.slice(1), style: { ...tone(t), radius: '{badge.radius}' } })),
      props: [{ name: 'label', type: 'string', default: 'Active', bind: `${root.id}.content.label`, description: 'Badge text' }],
      tags: ['badge', 'status'], description: 'Compact status label. Pair tone with text so the meaning survives without colour.',
    }
  }),
  tpl('avatar-status', 'Avatar with status', 'data-display', 'Avatar with initials fallback and a presence badge.', () => {
    const avatar = createNode('avatar', { name: 'Avatar', content: { initials: 'AK', alt: 'Amara Khan' } })
    const status = createNode('badge', { name: 'Presence', content: { label: 'Online', tone: 'success' }, style: { ...tone('success'), radius: '{badge.radius}' } })
    const root = createNode('stack', { name: 'Avatar with status', style: { direction: 'row', align: 'center', gap: '{spacing.2}', display: 'inline-flex' }, children: [avatar, status] })
    return { root, sizes: GAP_SIZES, variants: [{ name: 'Default', style: {} }, { name: 'Stacked', description: 'Badge below the avatar', style: { direction: 'column', gap: '{spacing.1}' } }], tags: ['avatar', 'people'], description: 'Identifies a person and their presence. The avatar carries the name as its accessible label.' }
  }),
  tpl('data-table', 'Data table', 'data-display', 'Semantic table with column headers and a caption.', () => {
    const root = createNode('table', { name: 'Table', content: { title: 'Recent deployments', items: ['Service', 'Environment', 'Status', 'Deployed'], rows: [['api-gateway', 'Production', 'Healthy', '2 min ago'], ['billing', 'Staging', 'Degraded', '14 min ago'], ['search', 'Production', 'Healthy', '1 h ago']] } })
    return { root, sizes: TEXT_SIZES, variants: [{ name: 'Default', style: {} }, { name: 'Borderless', description: 'No outer frame, for inside cards', style: { borderWidth: '0', radius: '0' } }], tags: ['table', 'data'], description: 'Rows of records with one unit per column. Column headers use scope="col".' }
  }),
]

export const feedbackTemplates: TemplateDef[] = [
  tpl('alert', 'Alert', 'feedback', 'Inline message with icon, title and description in four tones.', () => {
    const root = createNode('alert', { name: 'Alert', content: { title: 'Sync paused', description: 'Reconnect your data source to resume updates.', tone: 'warning', icon: 'alert-triangle', iconPlacement: 'left' } })
    const look = (t: 'info' | 'success' | 'warning' | 'error'): StyleProps => ({ background: `{color.feedback.${t}-bg}`, borderColor: `{color.feedback.${t}-border}`, color: '{color.text.primary}' })
    return {
      root, sizes: PANEL_SIZES.map((s) => ({ ...s, style: { padding: s.name === 'xs' ? '{spacing.2} {spacing.3}' : s.name === 'sm' ? '{spacing.3}' : s.name === 'md' ? '{spacing.3} {spacing.4}' : '{spacing.4} {spacing.5}', gap: s.style.gap } })),
      variants: [
        { name: 'Info', style: look('info') }, { name: 'Success', style: look('success') }, { name: 'Warning', style: look('warning') }, { name: 'Error', style: look('error') },
      ],
      props: [
        { name: 'title', type: 'string', default: 'Sync paused', bind: `${root.id}.content.title`, description: 'What happened' },
        { name: 'description', type: 'string', default: 'Reconnect your data source to resume updates.', bind: `${root.id}.content.description`, description: 'What the user can do' },
      ],
      tags: ['alert', 'message'], description: 'Information the user needs now, with the next step spelled out. Uses role="alert".',
    }
  }),
  tpl('toast', 'Toast', 'feedback', 'Brief confirmation on an inverse surface with an optional action.', () => {
    const action = createNode('button', { name: 'Undo', content: { label: 'Undo', iconPlacement: 'none' }, style: { ...childButtonStyle('ghost'), color: '{color.text.inverse}', flex: '0 0 auto' }, states: { hover: { background: '{color.interactive.neutral}' }, focus: { shadow: FOCUS_RING }, disabled: { color: '{color.disabled.text}' } } })
    const root = createNode('toast', { name: 'Toast', content: { title: 'Project archived', description: 'You can restore it from Settings.', tone: 'success', icon: 'circle-check', iconPlacement: 'left' }, style: { align: 'center' }, children: [action] })
    return {
      root, sizes: GAP_SIZES,
      variants: [
        { name: 'Default', style: { background: '{color.background.inverse}', color: '{color.text.inverse}' } },
        { name: 'Success', style: { background: '{color.feedback.success}', color: '{color.text.on-primary}' } },
        { name: 'Error', style: { background: '{color.feedback.error}', color: '{color.text.on-error}' } },
      ],
      props: [{ name: 'title', type: 'string', default: 'Project archived', bind: `${root.id}.content.title`, description: 'Confirmation text' }],
      tags: ['toast', 'notification'], description: 'Confirms an action and offers one way back. Announced politely through aria-live.',
    }
  }),
  tpl('progress', 'Progress bar', 'feedback', 'Determinate progress with an accessible value.', () => {
    const root = createNode('progress', { name: 'Progress', content: { label: 'Upload progress', number: 64, tone: 'primary' } })
    return {
      root,
      sizes: [{ name: 'xs', style: { height: '{spacing.1}' } }, { name: 'sm', style: { height: 'calc({spacing.1} * 1.5)' } }, { name: 'md', style: { height: '{spacing.2}' } }, { name: 'lg', style: { height: '{spacing.3}' } }, { name: 'xl', style: { height: '{spacing.4}' } }],
      variants: [
        { name: 'Primary', style: { color: '{color.interactive.primary}', background: '{color.background.muted}' } },
        { name: 'Success', style: { color: '{color.feedback.success}', background: '{color.feedback.success-bg}' } },
        { name: 'Warning', style: { color: '{color.feedback.warning}', background: '{color.feedback.warning-bg}' } },
        { name: 'Error', style: { color: '{color.feedback.error}', background: '{color.feedback.error-bg}' } },
      ],
      props: [{ name: 'value', type: 'number', default: 64, bind: `${root.id}.content.number`, description: 'Completion from 0 to 100' }],
      tags: ['progress', 'loading'], description: 'Shows how far a known-length task has come. The bar colour is `currentColor`, so the variant sets one token.',
    }
  }),
  tpl('empty-state', 'Empty state', 'feedback', 'Icon, heading, explanation and a recovery action for lists with nothing to show.', () => {
    const icon = createNode('icon', { name: 'Illustration', content: { icon: 'search' }, style: { iconSize: '{sizing.icon-lg}', color: '{color.text.tertiary}' } })
    const heading = createNode('heading', { name: 'Heading', content: { title: 'No results match your filters', level: 3 }, style: { typography: 'h4', textAlign: 'center' } })
    const body = createNode('text', { name: 'Explanation', content: { description: 'Try fewer filters or a broader date range.' }, style: { color: '{color.text.secondary}', typography: 'body-sm', textAlign: 'center', margin: '0' } })
    const action = createNode('button', { name: 'Recovery action', content: { label: 'Clear filters', iconPlacement: 'none' }, style: childButtonStyle('secondary'), states: childButtonStates('secondary') })
    const root = createNode('stack', { name: 'Empty state', style: { direction: 'column', align: 'center', justify: 'center', gap: '{spacing.3}', padding: '{spacing.8} {spacing.6}', textAlign: 'center', maxWidth: '{container.sm}' }, children: [icon, heading, body, action] })
    return {
      root, sizes: PANEL_SIZES,
      variants: [{ name: 'Default', style: {} }, { name: 'Framed', description: 'Dashed frame for drop zones and empty panels', style: { borderWidth: '{border.default}', borderStyle: 'dashed', borderColor: '{color.border.default}', radius: '{card.radius}' } }],
      props: [{ name: 'title', type: 'string', default: 'No results match your filters', bind: `${heading.id}.content.title`, description: 'What is missing' }, { name: 'description', type: 'string', default: 'Try fewer filters or a broader date range.', bind: `${body.id}.content.description`, description: 'How to recover' }],
      tags: ['empty', 'state', 'composition'], description: 'Explains why there is nothing here and how to change that.',
    }
  }, true),
]

export const layoutTemplates: TemplateDef[] = [
  tpl('stack', 'Stack', 'layout', 'Flex container that stacks children vertically or horizontally with a token gap.', () => {
    const root = createNode('stack', { name: 'Stack', style: { direction: 'column', gap: '{spacing.3}' }, children: [placeholder('Item 1'), placeholder('Item 2'), placeholder('Item 3')] })
    return { root, sizes: GAP_SIZES, variants: [{ name: 'Vertical', style: { direction: 'column', align: 'stretch' } }, { name: 'Horizontal', style: { direction: 'row', align: 'center', wrap: true } }], tags: ['layout', 'stack'], description: 'The basic layout primitive: one axis, one gap token.' }
  }),
  tpl('grid-3up', 'Grid 3-up', 'layout', 'One column on mobile, two from md and three from lg.', () => {
    const root = createNode('grid', { name: 'Grid', style: { base: { display: 'grid', gridColumns: 1, gap: '{spacing.4}' }, md: { gridColumns: 2 }, lg: { gridColumns: 3 } }, children: [placeholder('Cell 1'), placeholder('Cell 2'), placeholder('Cell 3')] })
    return { root, sizes: GAP_SIZES, variants: [{ name: 'Default', style: {} }, { name: 'Dense', description: 'Tighter gap for dashboards', style: { gap: '{spacing.2}' } }], tags: ['layout', 'grid', 'responsive'], description: 'Responsive card grid; the column count changes at the md and lg breakpoints from the system.' }
  }),
  tpl('section-header', 'Section header', 'layout', 'Title and description on the left, actions on the right; stacks on small screens.', () => {
    const heading = createNode('heading', { name: 'Title', content: { title: 'Team members', level: 2 }, style: { typography: 'h3' } })
    const description = createNode('text', { name: 'Description', content: { description: 'People with access to this workspace.' }, style: { color: '{color.text.secondary}', typography: 'body-sm', margin: '0' } })
    const copy = createNode('stack', { name: 'Copy', style: { direction: 'column', gap: '{spacing.1}', flex: '1 1 auto' }, children: [heading, description] })
    const secondary = createNode('button', { name: 'Secondary action', content: { label: 'Export', icon: 'download', iconPlacement: 'left' }, style: childButtonStyle('secondary'), states: childButtonStates('secondary') })
    const primary = createNode('button', { name: 'Primary action', content: { label: 'Invite', icon: 'plus', iconPlacement: 'left' }, style: childButtonStyle('primary'), states: childButtonStates('primary') })
    const actions = createNode('stack', { name: 'Actions', style: { direction: 'row', gap: '{spacing.2}', flex: '0 0 auto' }, children: [secondary, primary] })
    const root = createNode('stack', { name: 'Section header', style: { base: { direction: 'column', align: 'stretch', gap: '{spacing.3}', padding: '0 0 {spacing.4} 0', borderWidth: '0 0 {border.default} 0', borderStyle: 'solid', borderColor: '{color.border.subtle}' }, md: { direction: 'row', align: 'center', justify: 'space-between' } }, children: [copy, actions] })
    return {
      root, sizes: GAP_SIZES,
      variants: [{ name: 'Default', style: {} }, { name: 'Plain', description: 'No divider', style: { borderWidth: '0', padding: '0' } }],
      props: [{ name: 'title', type: 'string', default: 'Team members', bind: `${heading.id}.content.title`, description: 'Section title' }],
      tags: ['layout', 'header', 'composition'], description: 'Introduces a section and its actions. Stacks vertically below md so the actions stay reachable.',
    }
  }, true),
]

/** Every template in catalogue order */
export const TEMPLATES: TemplateDef[] = [...buttonTemplates, ...inputTemplates, ...cardTemplates, ...navigationTemplates, ...dataDisplayTemplates, ...feedbackTemplates, ...layoutTemplates]

/** Templates that nest several nodes into one component */
export const COMPOSITION_TEMPLATES: TemplateDef[] = TEMPLATES.filter((t) => t.composition)

export function templateById(id: string): TemplateDef | undefined {
  return TEMPLATES.find((t) => t.id === id)
}
