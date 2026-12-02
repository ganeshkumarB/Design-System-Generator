/** Navigation templates: tabs, breadcrumb, pagination, dropdown menu button and sidebar navigation. */
import type { StyleProps, TemplateDef } from '../types/component.types'
import { createNode, FOCUS_RING } from '../engine/componentComposer'
import { newId } from '../../utils/id'
import { childButtonStates, childButtonStyle, GAP_SIZES, TEXT_SIZES, tpl } from './buttonTemplates'

const navStates = { hover: { color: '{color.text.primary}' }, focus: { shadow: FOCUS_RING }, disabled: { color: '{color.disabled.text}' } }

export const navigationTemplates: TemplateDef[] = [
  tpl('tabs', 'Tabs', 'navigation', 'Tab list with roving focus; arrow keys move between tabs.', () => {
    const root = createNode('tabs', { name: 'Tabs', content: { items: ['Overview', 'Activity', 'Members', 'Settings'], number: 0 }, a11y: { label: 'Project sections' } })
    return {
      root, sizes: TEXT_SIZES,
      variants: [
        { name: 'Underline', description: 'Default: selected tab underlined on the baseline', style: { color: '{color.text.secondary}' }, states: navStates },
        { name: 'Contained', description: 'Tabs inside a muted container', style: { color: '{color.text.secondary}', background: '{color.background.subtle}', padding: '{spacing.1}', radius: '{radius.md}', borderWidth: '0' }, states: navStates },
      ],
      tags: ['navigation', 'tabs'], description: 'Switches between views of the same object. Not for steps or page navigation.',
    }
  }),
  tpl('breadcrumb', 'Breadcrumb', 'navigation', 'Location trail; the last item is the current page.', () => {
    const root = createNode('breadcrumb', { name: 'Breadcrumb', content: { items: ['Workspace', 'Projects', 'Northstar', 'Settings'] } })
    return {
      root, sizes: TEXT_SIZES,
      variants: [{ name: 'Default', style: { color: '{color.text.secondary}' }, states: {} }, { name: 'Muted', description: 'Quieter trail for toolbars', style: { color: '{color.text.tertiary}', typography: 'caption' }, states: {} }],
      tags: ['navigation', 'breadcrumb'], description: 'Shows where the user is in the hierarchy and offers a way back up.',
    }
  }),
  tpl('pagination', 'Pagination', 'navigation', 'Numbered pages with previous and next controls.', () => {
    const root = createNode('pagination', { name: 'Pagination', content: { items: ['1', '2', '3', '4', '5'], number: 2 } })
    return {
      root, sizes: TEXT_SIZES,
      variants: [{ name: 'Default', style: { color: '{color.text.primary}' }, states: navStates }, { name: 'Compact', description: 'Smaller type for table footers', style: { color: '{color.text.secondary}', typography: 'caption', gap: '0' }, states: navStates }],
      tags: ['navigation', 'pagination', 'table'], description: 'Direct access to a page of results; the current page is marked with aria-current.',
    }
  }),
  tpl('dropdown-menu', 'Dropdown menu button', 'navigation', 'Button that toggles a hidden menu panel through the open-dropdown interaction.', () => {
    const menu = createNode('menu', { name: 'Menu panel', content: { items: ['Rename', 'Duplicate', 'Move to…', 'Delete'] }, a11y: { label: 'Project actions' }, hidden: true, style: { minHeight: '0', width: '100%', maxWidth: 'calc({container.sm} / 2.5)' } })
    const trigger = createNode('button', { name: 'Trigger', content: { label: 'Actions', icon: 'chevron-down', iconPlacement: 'right' }, style: childButtonStyle('secondary'), states: childButtonStates('secondary'), interactions: [{ id: newId('ix'), trigger: 'click', type: 'open-dropdown', target: menu.id }] })
    const root = createNode('stack', { name: 'Dropdown', style: { direction: 'column', align: 'start', gap: '{spacing.1}' }, children: [trigger, menu] })
    return {
      root, sizes: GAP_SIZES,
      variants: [{ name: 'Default', style: {} }, { name: 'End aligned', description: 'Panel hugs the trailing edge', style: { align: 'end' } }],
      tags: ['navigation', 'menu', 'dropdown'], description: 'A trigger and its menu. The panel starts hidden and the trigger exposes aria-expanded and aria-controls.',
    }
  }, true),
  tpl('sidebar-nav', 'Sidebar navigation', 'navigation', 'Vertical list of links with icons; the current page is highlighted.', () => {
    const link = (label: string, icon: 'star' | 'calendar' | 'bell' | 'settings' | 'user', current = false): ReturnType<typeof createNode> => {
      const base: StyleProps = { display: 'flex', align: 'center', gap: '{spacing.2}', width: '100%', minHeight: '{sizing.control-sm}', padding: '0 {spacing.3}', radius: '{radius.md}', color: current ? '{color.text.link}' : '{color.text.secondary}', background: current ? '{color.interactive.primary-subtle}' : 'transparent', typography: 'body-sm', fontWeight: '{text.label.weight}' }
      return createNode('link', { name: label, content: { label, icon, iconPlacement: 'left', href: '#' }, style: base, states: { hover: { background: current ? '{color.interactive.primary-subtle-hover}' : '{color.background.muted}', color: '{color.text.primary}' }, focus: { shadow: FOCUS_RING } }, a11y: current ? { label: `${label} (current page)` } : undefined })
    }
    const root = createNode('stack', { name: 'Sidebar', a11y: { role: 'navigation', label: 'Main' }, style: { direction: 'column', gap: '{spacing.1}', padding: '{spacing.3}', width: '100%', maxWidth: 'calc({container.sm} / 2.5)', background: '{color.background.subtle}', radius: '{radius.lg}' }, children: [link('Dashboard', 'star', true), link('Calendar', 'calendar'), link('Notifications', 'bell'), link('Team', 'user'), link('Settings', 'settings')] })
    return {
      root, sizes: GAP_SIZES,
      variants: [{ name: 'Default', style: {} }, { name: 'Plain', description: 'No panel background, for inside drawers', style: { background: 'transparent', padding: '0' } }],
      tags: ['navigation', 'sidebar'], description: 'Primary navigation for the app shell. One current item, visible focus and a hit area the full width of the panel.',
    }
  }),
]
