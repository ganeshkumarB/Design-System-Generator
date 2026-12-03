/** Navigation styles. Link-based bars style every item as its own node, so each one is editable in the builder. */
import type { ComponentNode, StyleProps } from '../types/component.types'
import { createNode } from '../engine/componentComposer'
import { childButtonStates, childButtonStyle, GAP_SIZES, TEXT_SIZES } from '../templates/buttonTemplates'
import { FOCUS, fromTemplate, mix, style } from './shared'
import type { GalleryItem } from './types'

type Icon = 'star' | 'search' | 'bell' | 'user' | 'calendar' | 'settings'

const navLink = (label: string, current: boolean, look: StyleProps, currentLook: StyleProps, hover: StyleProps, icon?: Icon): ComponentNode =>
  createNode('link', {
    name: label, content: { label, href: '#', icon, iconPlacement: icon ? 'left' : 'none' },
    style: { display: 'inline-flex', align: 'center', gap: '{spacing.2}', typography: 'body-sm', fontWeight: '{text.label.weight}', textDecoration: 'none', color: '{color.text.secondary}', ...look, ...(current ? currentLook : {}) },
    states: { hover: current ? {} : hover, focus: FOCUS },
    a11y: current ? { label: `${label} (current page)` } : undefined,
  })

export const navigationGallery: GalleryItem[] = [
  style('nav-top', 'Top navigation', 'navigation', 'Horizontal app bar: brand, section links and one action.', () => {
    const brand = createNode('text', { name: 'Brand', content: { label: 'Northstar' }, style: { color: '{color.text.primary}', typography: 'label', margin: '0' } })
    const look: StyleProps = { padding: '{spacing.1} {spacing.2}', borderWidth: '0 0 {border.strong} 0', borderStyle: 'solid', borderColor: 'transparent' }
    const current: StyleProps = { color: '{color.text.primary}', borderColor: '{color.interactive.primary}' }
    const links = createNode('stack', { name: 'Links', style: { direction: 'row', align: 'center', gap: '{spacing.1}', flex: '1 1 auto', wrap: true }, children: ['Overview', 'Projects', 'Reports'].map((l, i) => navLink(l, i === 0, look, current, { color: '{color.text.primary}', borderColor: '{color.border.strong}' })) })
    const action = createNode('button', { name: 'Action', content: { label: 'Invite', iconPlacement: 'none' }, style: childButtonStyle('primary'), states: childButtonStates('primary') })
    const root = createNode('stack', { name: 'Top navigation', a11y: { role: 'navigation', label: 'Main' }, style: { direction: 'row', align: 'center', wrap: true, gap: '{spacing.4}', padding: '{spacing.2} {spacing.4}', width: '100%', background: '{color.surface.default}', borderWidth: '0 0 {border.default} 0', borderStyle: 'solid', borderColor: '{color.border.default}' }, children: [brand, links, action] })
    return {
      root, sizes: GAP_SIZES, composition: true,
      variants: [{ name: 'Bordered', description: 'Hairline under the bar', style: {} }, { name: 'Elevated', description: 'Shadow instead of a border', style: { borderColor: 'transparent', shadow: '{shadow.md}' } }, { name: 'Subtle', description: 'Tinted bar without a border', style: { background: '{color.background.subtle}', borderColor: 'transparent' } }],
      tags: ['navigation', 'header', 'app bar'], description: 'Primary navigation across the top of the app. The current section is underlined and announced as the current page.',
    }
  }),
  fromTemplate('nav-sidebar', 'sidebar-nav', 'Sidebar navigation', 'navigation', 'Vertical links with icons in a tinted panel; the current page is highlighted.'),
  style('nav-floating', 'Floating navigation', 'navigation', 'Detached pill bar that floats above the content.', () => {
    const look: StyleProps = { padding: '{spacing.1} {spacing.3}', radius: '{radius.full}', minHeight: '{sizing.control-sm}' }
    const current: StyleProps = { background: '{color.interactive.primary}', color: '{color.text.on-primary}' }
    const items: Array<[string, Icon]> = [['Home', 'star'], ['Search', 'search'], ['Inbox', 'bell'], ['You', 'user']]
    const root = createNode('stack', { name: 'Floating navigation', a11y: { role: 'navigation', label: 'Main' }, style: { display: 'inline-flex', direction: 'row', align: 'center', wrap: true, gap: '{spacing.1}', padding: '{spacing.1}', radius: '{radius.full}', background: '{color.surface.raised}', borderWidth: '{border.default}', borderStyle: 'solid', borderColor: '{color.border.default}', shadow: '{shadow.lg}' }, children: items.map(([l, icon], i) => navLink(l, i === 0, look, current, { background: '{color.background.muted}', color: '{color.text.primary}' }, icon)) })
    return {
      root, sizes: GAP_SIZES, composition: true,
      variants: [{ name: 'Solid', description: 'Opaque raised surface', style: {} }, { name: 'Glass', description: 'Translucent with background blur', style: { background: mix('color.surface.default', 60), backdropFilter: 'blur(14px) saturate(150%)', borderColor: mix('color.text.primary', 14) } }],
      tags: ['navigation', 'floating', 'dock'], description: 'Floating bar for a handful of top-level destinations. It sits above content, so the Glass variant needs enough backdrop contrast.',
    }
  }, { backdrop: 'mesh' }),
  style('nav-pill', 'Pill navigation', 'navigation', 'Row of links where the current one is a filled pill.', () => {
    const look: StyleProps = { padding: '{spacing.1} {spacing.3}', radius: '{radius.full}', minHeight: '{sizing.control-sm}' }
    const current: StyleProps = { background: '{color.interactive.primary}', color: '{color.text.on-primary}' }
    const root = createNode('stack', { name: 'Pill navigation', a11y: { role: 'navigation', label: 'Sections' }, style: { display: 'inline-flex', direction: 'row', align: 'center', wrap: true, gap: '{spacing.1}' }, children: ['All', 'Active', 'Archived', 'Drafts'].map((l, i) => navLink(l, i === 0, look, current, { background: '{color.background.muted}', color: '{color.text.primary}' })) })
    return {
      root, sizes: GAP_SIZES, composition: true,
      variants: [{ name: 'Default', style: {} }, { name: 'Contained', description: 'Pills inside a tinted track', style: { background: '{color.background.subtle}', padding: '{spacing.1}', radius: '{radius.full}' } }],
      tags: ['navigation', 'pills', 'filters'], description: 'Section links as pills. Each link is its own node, so the current and resting looks can be edited separately.',
    }
  }),
  fromTemplate('nav-underline-tabs', 'tabs', 'Underline tabs', 'navigation', 'Tab list with the selected tab underlined; arrow keys move between tabs.'),
  style('nav-segmented', 'Segmented tabs', 'navigation', 'Tabs inside a track; the selected segment is raised.', () => {
    const root = createNode('tabs', { name: 'Segmented tabs', content: { items: ['Day', 'Week', 'Month'], number: 1, tabStyle: 'segmented' }, a11y: { label: 'Date range' }, style: { display: 'inline-flex', gap: '{spacing.1}', padding: '{spacing.1}', background: '{color.background.muted}', radius: '{radius.md}', borderWidth: '0', color: '{color.text.secondary}' } })
    return {
      root, sizes: TEXT_SIZES,
      variants: [{ name: 'Muted', description: 'Tinted track', style: { background: '{color.background.muted}' }, states: {} }, { name: 'Sunken', description: 'Recessed track for use on cards', style: { background: '{color.surface.sunken}', borderWidth: '{border.default}', borderStyle: 'solid', borderColor: '{color.border.subtle}' }, states: {} }],
      tags: ['navigation', 'tabs', 'segmented'], description: 'Switches between a few views of the same data. Real tab semantics: one tab stop, arrow keys move the selection.',
    }
  }, { previewNote: 'Select a segment or use the arrow keys.' }),
  style('nav-vertical', 'Vertical navigation', 'navigation', 'Section list with a rail that marks the current page.', () => {
    const look: StyleProps = { display: 'flex', padding: '{spacing.1} {spacing.3}', margin: '0 0 0 calc({border.default} * -1)', borderWidth: '0 0 0 {border.strong}', borderStyle: 'solid', borderColor: 'transparent' }
    const current: StyleProps = { color: '{color.text.link}', borderColor: '{color.interactive.primary}' }
    const heading = createNode('text', { name: 'Section label', content: { label: 'Guides' }, style: { color: '{color.text.tertiary}', typography: 'caption', fontWeight: '{text.label.weight}', margin: '0' } })
    const list = createNode('stack', { name: 'Links', style: { direction: 'column', align: 'stretch', gap: '{spacing.1}', borderWidth: '0 0 0 {border.default}', borderStyle: 'solid', borderColor: '{color.border.subtle}' }, children: ['Getting started', 'Tokens', 'Components', 'Accessibility'].map((l, i) => navLink(l, i === 1, look, current, { color: '{color.text.primary}', borderColor: '{color.border.strong}' })) })
    const root = createNode('stack', { name: 'Vertical navigation', a11y: { role: 'navigation', label: 'Guides' }, style: { direction: 'column', align: 'stretch', gap: '{spacing.2}', width: '100%', maxWidth: 'calc({container.sm} / 2.5)' }, children: [heading, list] })
    return {
      root, sizes: GAP_SIZES, composition: true,
      variants: [{ name: 'Default', style: {} }, { name: 'Boxed', description: 'Inside a tinted panel', style: { padding: '{spacing.3}', background: '{color.background.subtle}', radius: '{radius.lg}' } }],
      tags: ['navigation', 'vertical', 'docs'], description: 'In-page or documentation navigation. The rail and the text colour both mark the current page, so it does not rely on colour alone.',
    }
  }),
]
