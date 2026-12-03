/** Badges, dropdowns, tables, modals, alerts, avatars, tooltips and pagination. */
import type { StateOverrides, StyleProps } from '../types/component.types'
import type { VariantInput } from '../engine/componentFactory'
import { createNode, DISABLED_STYLE } from '../engine/componentComposer'
import { newId } from '../../utils/id'
import { childButtonStates, childButtonStyle, GAP_SIZES, PANEL_SIZES } from '../templates/buttonTemplates'
import { BADGE_SIZES, FOCUS, fromTemplate, interactive, style } from './shared'
import type { GalleryItem } from './types'

const badge = (name: string, look: StyleProps): VariantInput => ({ name, style: { radius: '{radius.full}', ...look } })
const alertRoot = (title: string, description: string, icon: 'info' | 'circle-check' | 'alert-triangle' | 'circle-x', tone: 'info' | 'success' | 'warning' | 'error') =>
  createNode('alert', { name: 'Alert', content: { title, description, tone, icon, iconPlacement: 'left' } })
const avatar = (initials: string, name: string, extra: StyleProps = {}) => createNode('avatar', { name, content: { initials, alt: name }, style: extra })
const pagerButton = (label: string, icon: 'arrow-left' | 'arrow-right', placement: 'left' | 'right') =>
  createNode('button', { name: label, content: { label, icon, iconPlacement: placement }, style: childButtonStyle('outline'), states: childButtonStates('outline') })

const ICON_BUTTON_VARIANTS: VariantInput[] = [
  { name: 'Neutral', style: { background: '{color.interactive.neutral}', color: '{color.text.primary}', borderColor: '{color.border.default}' }, states: interactive({ background: '{color.interactive.neutral-hover}' }) },
  { name: 'Ghost', style: { background: 'transparent', color: '{color.text.secondary}', borderColor: 'transparent' }, states: interactive({ background: '{color.background.muted}', color: '{color.text.primary}' }) },
]

export const otherGallery: GalleryItem[] = [
  // Badges
  fromTemplate('badge-soft', 'badge', 'Soft badges', 'other', 'Tinted status labels in six tones; text carries the meaning.', { group: 'Badges' }),
  style('badge-solid', 'Solid badges', 'other', 'High-contrast pills for counts and states that must stand out.', () => {
    const root = createNode('badge', { name: 'Badge', content: { label: 'New', tone: 'primary' } })
    return {
      root, sizes: BADGE_SIZES,
      variants: [
        badge('Primary', { background: '{color.interactive.primary}', color: '{color.text.on-primary}' }),
        badge('Success', { background: '{color.feedback.success}', color: '{color.text.on-primary}' }),
        badge('Error', { background: '{color.feedback.error}', color: '{color.text.on-error}' }),
        badge('Neutral', { background: '{color.background.inverse}', color: '{color.text.inverse}' }),
      ],
      props: [{ name: 'label', type: 'string' as const, default: 'New', bind: `${root.id}.content.label`, description: 'Badge text' }],
      tags: ['badge', 'solid', 'count'], description: 'Solid badge. Each fill is paired with the text token designed to sit on it.',
    }
  }, { group: 'Badges' }),
  style('badge-outline', 'Outline badges', 'other', 'Bordered labels for metadata that should stay quiet.', () => {
    const root = createNode('badge', { name: 'Badge', content: { label: 'Draft', tone: 'neutral' } })
    const outline = (name: string, text: string, border: string) => badge(name, { background: 'transparent', color: text, borderWidth: '{border.default}', borderStyle: 'solid', borderColor: border })
    return {
      root, sizes: BADGE_SIZES,
      variants: [outline('Neutral', '{color.text.secondary}', '{color.border.strong}'), outline('Primary', '{color.text.link}', '{color.interactive.primary}'), outline('Success', '{color.text.success}', '{color.feedback.success-border}'), outline('Error', '{color.text.error}', '{color.feedback.error-border}')],
      props: [{ name: 'label', type: 'string' as const, default: 'Draft', bind: `${root.id}.content.label`, description: 'Badge text' }],
      tags: ['badge', 'outline', 'tag'], description: 'Outlined badge for tags and secondary status.',
    }
  }, { group: 'Badges' }),

  // Dropdowns
  fromTemplate('dropdown-menu-button', 'dropdown-menu', 'Menu dropdown', 'other', 'Button that opens a menu of actions; exposes aria-expanded and aria-controls.', { group: 'Dropdowns', genCategory: 'navigation', previewNote: 'Press the button to open the menu.' }),
  fromTemplate('dropdown-select', 'select-field', 'Select dropdown', 'other', 'Native select with a label; works with every platform and assistive technology.', { group: 'Dropdowns' }),

  // Tables
  fromTemplate('table-data', 'data-table', 'Data table', 'other', 'Framed or borderless rows with column headers.', { group: 'Tables' }),

  // Modals
  style('modal-confirm', 'Confirmation modal', 'other', 'Native dialog with a title, a consequence and two actions.', () => {
    const body = createNode('text', { name: 'Body', content: { description: 'This removes the project and its 14 files for everyone. You cannot undo this.' }, style: { typography: 'body-sm', margin: '0', color: '{color.text.secondary}' } })
    const cancel = createNode('button', { name: 'Cancel', content: { label: 'Keep project', iconPlacement: 'none' }, style: childButtonStyle('secondary'), states: childButtonStates('secondary') })
    const confirm = createNode('button', { name: 'Confirm', content: { label: 'Delete project', iconPlacement: 'none' }, style: { ...childButtonStyle('primary'), background: '{color.feedback.error}', borderColor: '{color.feedback.error}', color: '{color.text.on-error}' }, states: { hover: { background: '{color.feedback.error-hover}', borderColor: '{color.feedback.error-hover}' }, focus: FOCUS, disabled: DISABLED_STYLE } })
    const actions = createNode('stack', { name: 'Actions', style: { direction: 'row', justify: 'end', gap: '{spacing.2}', wrap: true }, children: [cancel, confirm] })
    const dialog = createNode('dialog', { name: 'Dialog', content: { title: 'Delete this project?' }, style: { width: '100%', maxWidth: 'calc({container.sm} / 1.4)' }, children: [body, actions] })
    const trigger = createNode('button', { name: 'Trigger', content: { label: 'Delete project', iconPlacement: 'none' }, style: childButtonStyle('outline'), states: childButtonStates('outline'), interactions: [{ id: newId('ix'), trigger: 'click', type: 'open-dialog', target: dialog.id }] })
    const root = createNode('stack', { name: 'Confirmation modal', style: { display: 'inline-flex', direction: 'column', align: 'start', gap: '{spacing.2}' }, children: [trigger, dialog] })
    return {
      root, sizes: GAP_SIZES, composition: true,
      variants: [{ name: 'Default', style: {} }, { name: 'Centered trigger', description: 'Trigger centred in its container', style: { align: 'center', display: 'flex' } }],
      tags: ['modal', 'dialog', 'confirm'], description: 'Blocking confirmation built on the native dialog element: focus is trapped, Escape closes it and the title labels it.',
    }
  }, { group: 'Modals', genCategory: 'feedback', previewNote: 'Press the button to open the modal.' }),

  // Alerts
  fromTemplate('alert-soft', 'alert', 'Soft alerts', 'other', 'Tinted message with icon, title and next step in four tones.', { group: 'Alerts', genCategory: 'feedback' }),
  style('alert-accent', 'Accent alerts', 'other', 'Neutral surface with a coloured leading edge.', () => {
    const edge = (name: string, color: string): VariantInput => ({ name, style: { background: '{color.surface.default}', color: '{color.text.primary}', borderWidth: '{border.default} {border.default} {border.default} calc({border.strong} * 2)', borderStyle: 'solid', borderColor: color, radius: '{radius.sm}', shadow: '{shadow.xs}' } })
    return {
      root: alertRoot('Payment method expiring', 'Update the card on file before 1 March to avoid interruption.', 'alert-triangle', 'warning'), sizes: PANEL_SIZES.map((s) => ({ name: s.name, style: { padding: s.name === 'xs' ? '{spacing.2} {spacing.3}' : s.name === 'sm' ? '{spacing.3}' : '{spacing.3} {spacing.4}', gap: s.style.gap } })),
      variants: [edge('Warning', '{color.feedback.warning}'), edge('Info', '{color.feedback.info}'), edge('Success', '{color.feedback.success}'), edge('Error', '{color.feedback.error}')],
      tags: ['alert', 'accent', 'message'], description: 'Alert with a coloured edge. The icon and title state the severity, so the colour is a reinforcement, not the only signal.',
    }
  }, { group: 'Alerts', genCategory: 'feedback' }),
  style('alert-solid', 'Solid alerts', 'other', 'Filled banner for messages that cannot be missed.', () => {
    const solid = (name: string, bg: string, text: string): VariantInput => ({ name, style: { background: bg, color: text, borderColor: bg, radius: '{radius.md}' } })
    return {
      root: alertRoot('Changes published', 'The new pricing page is live for all visitors.', 'circle-check', 'success'), sizes: PANEL_SIZES.map((s) => ({ name: s.name, style: { padding: s.name === 'xs' ? '{spacing.2} {spacing.3}' : s.name === 'sm' ? '{spacing.3}' : '{spacing.3} {spacing.4}', gap: s.style.gap } })),
      variants: [solid('Success', '{color.feedback.success}', '{color.text.on-primary}'), solid('Error', '{color.feedback.error}', '{color.text.on-error}'), solid('Neutral', '{color.background.inverse}', '{color.text.inverse}')],
      tags: ['alert', 'solid', 'banner'], description: 'Solid alert banner. Each fill uses the text token meant to sit on it.',
    }
  }, { group: 'Alerts', genCategory: 'feedback' }),

  // Avatars
  style('avatar-shapes', 'Avatar shapes', 'other', 'Initials avatar as a circle, rounded square or square.', () => {
    const root = avatar('PN', 'Priya Nair')
    const size = (name: string, box: string, typography: string) => ({ name, style: { width: box, height: box, typography } })
    return {
      root,
      sizes: [size('sm', '{sizing.control-sm}', 'caption'), size('md', '{sizing.touch-target}', 'label'), size('lg', 'calc({sizing.touch-target} + {spacing.3})', 'body-lg'), size('xl', 'calc({sizing.touch-target} + {spacing.6})', 'h4')],
      variants: [{ name: 'Circle', style: { radius: '{radius.full}' } }, { name: 'Rounded', style: { radius: '{radius.lg}' } }, { name: 'Square', style: { radius: '{radius.sm}' } }, { name: 'Solid', description: 'Filled with the primary colour', style: { radius: '{radius.full}', background: '{color.interactive.primary}', color: '{color.text.on-primary}' } }],
      props: [{ name: 'initials', type: 'string' as const, default: 'PN', bind: `${root.id}.content.initials`, description: 'One or two letters' }],
      tags: ['avatar', 'people'], description: 'Avatar that falls back to initials. The person\'s name is the accessible label.',
    }
  }, { group: 'Avatars' }),
  style('avatar-group', 'Avatar group', 'other', 'Overlapping avatars with a count for the rest.', () => {
    const ring: StyleProps = { borderWidth: '{border.strong}', borderStyle: 'solid', borderColor: '{color.surface.default}' }
    const overlap: StyleProps = { ...ring, margin: '0 0 0 calc({spacing.2} * -1)' }
    const more = createNode('avatar', { name: 'More', content: { initials: '+4', alt: '4 more people' }, style: { ...overlap, background: '{color.background.muted}', color: '{color.text.secondary}' } })
    const root = createNode('stack', { name: 'Avatar group', a11y: { role: 'group', label: 'Project members' }, style: { display: 'inline-flex', direction: 'row', align: 'center', gap: '0' }, children: [avatar('PN', 'Priya Nair', ring), avatar('JL', 'Jonas Lindqvist', overlap), avatar('AO', 'Amara Okafor', overlap), more] })
    return {
      root, sizes: [{ name: 'md', style: {} }], composition: true,
      variants: [{ name: 'Overlapping', style: {} }, { name: 'Spaced', description: 'Side by side with a gap', style: { gap: '{spacing.3}' } }],
      tags: ['avatar', 'group', 'people'], description: 'Shows who is involved at a glance. Every avatar keeps its own name and the counter says how many are not shown.',
    }
  }, { group: 'Avatars' }),
  fromTemplate('avatar-status', 'avatar-status', 'Avatar with status', 'other', 'Avatar paired with a presence badge.', { group: 'Avatars' }),

  // Tooltips
  style('tooltip-icon', 'Icon tooltip', 'other', 'Names an icon-only button on hover and keyboard focus.', () => {
    const root = createNode('icon-button', { name: 'Icon button', content: { icon: 'star', iconPlacement: 'only', tooltip: 'Add to favourites', tooltipPlacement: 'top' }, a11y: { label: 'Add to favourites' } })
    delete root.states
    return {
      root, variants: ICON_BUTTON_VARIANTS,
      sizes: [{ name: 'sm', style: { width: '{sizing.control-sm}', height: '{sizing.control-sm}', iconSize: '{sizing.icon-sm}' } }, { name: 'md', style: { width: '{sizing.control-md}', height: '{sizing.control-md}', iconSize: '{sizing.icon-md}' } }, { name: 'lg', style: { width: '{sizing.control-lg}', height: '{sizing.control-lg}', iconSize: '{sizing.icon-lg}' } }],
      props: [{ name: 'tooltip', type: 'string' as const, default: 'Add to favourites', bind: `${root.id}.content.tooltip`, description: 'Tooltip text' }],
      tags: ['tooltip', 'icon', 'hint'], description: 'Tooltip on an icon button. It opens on hover and focus, closes with Escape and is linked through aria-describedby.',
    }
  }, { group: 'Tooltips', previewState: 'hover' }),
  style('tooltip-below', 'Tooltip below', 'other', 'Adds detail to a labelled button, placed under it.', () => {
    const root = createNode('button', { name: 'Button', content: { label: 'Export', icon: 'download', iconPlacement: 'left', tooltip: 'Download as CSV', tooltipPlacement: 'bottom' } })
    delete root.states
    const states = (hover: StyleProps): StateOverrides => interactive(hover)
    return {
      root,
      variants: [
        { name: 'Neutral', style: { background: '{color.interactive.neutral}', color: '{color.text.primary}', borderColor: '{color.border.default}' }, states: states({ background: '{color.interactive.neutral-hover}', borderColor: '{color.border.strong}' }) },
        { name: 'Primary', style: { background: '{color.interactive.primary}', color: '{color.text.on-primary}', borderColor: '{color.interactive.primary}' }, states: states({ background: '{color.interactive.primary-hover}', borderColor: '{color.interactive.primary-hover}' }) },
      ],
      props: [{ name: 'tooltip', type: 'string' as const, default: 'Download as CSV', bind: `${root.id}.content.tooltip`, description: 'Tooltip text' }],
      tags: ['tooltip', 'hint'], description: 'Tooltip that supplements a visible label. Keep essential information in the label; the tooltip is extra.',
    }
  }, { group: 'Tooltips', previewState: 'hover' }),

  // Pagination
  fromTemplate('pagination-numbered', 'pagination', 'Numbered pagination', 'other', 'Page numbers with previous and next; the current page is marked.', { group: 'Pagination', genCategory: 'navigation' }),
  style('pagination-simple', 'Previous and next', 'other', 'Two buttons and a position label, for long or unknown totals.', () => {
    const position = createNode('text', { name: 'Position', content: { label: 'Page 2 of 12' }, style: { typography: 'body-sm', color: '{color.text.secondary}', margin: '0' } })
    const root = createNode('stack', { name: 'Pagination', a11y: { role: 'navigation', label: 'Pagination' }, style: { display: 'inline-flex', direction: 'row', align: 'center', wrap: true, gap: '{spacing.3}' }, children: [pagerButton('Previous', 'arrow-left', 'left'), position, pagerButton('Next', 'arrow-right', 'right')] })
    return {
      root, sizes: GAP_SIZES, composition: true,
      variants: [{ name: 'Default', style: {} }, { name: 'Spread', description: 'Buttons pushed to the edges', style: { display: 'flex', justify: 'space-between', width: '100%' } }],
      tags: ['pagination', 'pager'], description: 'Simple pager. The position label tells screen reader and sighted users where they are.',
    }
  }, { group: 'Pagination', genCategory: 'navigation' }),
]
