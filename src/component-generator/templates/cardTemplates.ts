/** Card templates. The compositions nest stack/grid nodes and demonstrate alignment and gap tokens. */
import type { StyleProps, TemplateDef } from '../types/component.types'
import { createNode } from '../engine/componentComposer'
import { childButtonStates, childButtonStyle, PANEL_SIZES, tpl } from './buttonTemplates'

const cardLook: StyleProps = { background: '{color.surface.default}', color: '{color.text.primary}', borderWidth: '{border.default}', borderStyle: 'solid', borderColor: '{color.border.default}', radius: '{card.radius}', shadow: '{card.shadow}' }

export const CARD_VARIANTS = [
  { name: 'Default', description: 'Resting card on the canvas', style: cardLook, states: { hover: {} } },
  { name: 'Raised', description: 'Lifted card for clickable summaries', style: { ...cardLook, shadow: '{shadow.md}', borderColor: 'transparent' }, states: { hover: { shadow: '{shadow.lg}' } } },
  { name: 'Outlined', description: 'Flat card inside dense layouts', style: { ...cardLook, shadow: 'none' }, states: {} },
  { name: 'Subtle', description: 'Tinted section without a border', style: { ...cardLook, background: '{color.background.subtle}', borderColor: 'transparent', shadow: 'none' }, states: {} },
]

const muted: StyleProps = { color: '{color.text.secondary}', typography: 'body-sm', margin: '0' }

export const cardTemplates: TemplateDef[] = [
  tpl('basic-card', 'Basic card', 'cards', 'Title, body copy and one action, in four surface treatments.', () => {
    const heading = createNode('heading', { name: 'Title', content: { title: 'Card title', level: 3 }, style: { typography: 'h4' } })
    const body = createNode('text', { name: 'Body', content: { description: 'Supporting copy that explains what this card is about and what the reader can do next.' }, style: muted })
    const action = createNode('button', { name: 'Action', content: { label: 'Learn more', icon: 'arrow-right', iconPlacement: 'right' }, style: childButtonStyle('secondary'), states: childButtonStates('secondary') })
    const footer = createNode('stack', { name: 'Footer', style: { direction: 'row', justify: 'end', gap: '{spacing.2}' }, children: [action] })
    const root = createNode('card', { name: 'Card', style: { maxWidth: '{container.sm}' }, children: [heading, body, footer] })
    return {
      root, variants: CARD_VARIANTS, sizes: PANEL_SIZES,
      props: [
        { name: 'title', type: 'string', default: 'Card title', bind: `${heading.id}.content.title`, description: 'Card heading' },
        { name: 'body', type: 'string', default: body.content.description as string, bind: `${body.id}.content.description`, description: 'Body copy' },
      ],
      tags: ['card', 'container'], description: 'Groups related content and the single action that belongs to it.',
    }
  }),
  tpl('profile-card', 'Profile card', 'cards', 'Avatar, name, role, status badge and a contact action.', () => {
    const avatar = createNode('avatar', { name: 'Avatar', content: { initials: 'JD', alt: 'Jordan Diaz' }, style: { width: 'calc({sizing.touch-target} + 4px)', height: 'calc({sizing.touch-target} + 4px)', typography: 'body' } })
    const name = createNode('heading', { name: 'Name', content: { title: 'Jordan Diaz', level: 3 }, style: { typography: 'h4' } })
    const role = createNode('text', { name: 'Role', content: { label: 'Operations lead · Berlin' }, style: muted })
    const identity = createNode('stack', { name: 'Identity', style: { direction: 'column', gap: '{spacing.1}', flex: '1 1 auto' }, children: [name, role] })
    const status = createNode('badge', { name: 'Status', content: { label: 'Available', tone: 'success' }, style: { background: '{color.feedback.success-bg}', color: '{color.text.success}', flex: '0 0 auto' } })
    const header = createNode('stack', { name: 'Header', style: { direction: 'row', align: 'center', gap: '{spacing.3}' }, children: [avatar, identity, status] })
    const message = createNode('button', { name: 'Message', content: { label: 'Message', icon: 'mail', iconPlacement: 'left' }, style: childButtonStyle('primary'), states: childButtonStates('primary') })
    const profile = createNode('button', { name: 'View profile', content: { label: 'View profile', iconPlacement: 'none' }, style: childButtonStyle('ghost'), states: childButtonStates('ghost') })
    const actions = createNode('stack', { name: 'Actions', style: { direction: 'row', gap: '{spacing.2}', justify: 'end' }, children: [profile, message] })
    const root = createNode('card', { name: 'Profile card', style: { maxWidth: '{container.sm}' }, children: [header, actions] })
    return {
      root, variants: CARD_VARIANTS, sizes: PANEL_SIZES,
      props: [
        { name: 'name', type: 'string', default: 'Jordan Diaz', bind: `${name.id}.content.title`, description: 'Full name' },
        { name: 'role', type: 'string', default: 'Operations lead · Berlin', bind: `${role.id}.content.label`, description: 'Role and location' },
        { name: 'status', type: 'string', default: 'Available', bind: `${status.id}.content.label`, description: 'Presence or account status' },
      ],
      tags: ['card', 'people', 'composition'], description: 'Summarises a person: identity on the left, status on the right, actions below.',
    }
  }, true),
  tpl('product-card', 'Product card', 'cards', 'Image, title, description, price and an add-to-cart action.', () => {
    const image = createNode('image', { name: 'Image', content: { src: '', alt: 'Product photo' }, style: { minHeight: 'calc({sizing.touch-target} * 4)', radius: '{radius.md}' } })
    const title = createNode('heading', { name: 'Title', content: { title: 'Ergonomic desk chair', level: 3 }, style: { typography: 'h4' } })
    const description = createNode('text', { name: 'Description', content: { description: 'Breathable mesh back, adjustable lumbar support, 10-year warranty.' }, style: muted })
    const copy = createNode('stack', { name: 'Copy', style: { direction: 'column', gap: '{spacing.1}' }, children: [title, description] })
    const price = createNode('text', { name: 'Price', content: { label: '$349' }, style: { typography: 'h4', color: '{color.text.primary}', fontWeight: '{text.h3.weight}' } })
    const add = createNode('button', { name: 'Add to cart', content: { label: 'Add to cart', icon: 'shopping-cart', iconPlacement: 'left' }, style: childButtonStyle('primary'), states: childButtonStates('primary') })
    const footer = createNode('stack', { name: 'Footer', style: { direction: 'row', align: 'center', justify: 'space-between', gap: '{spacing.3}' }, children: [price, add] })
    const root = createNode('card', { name: 'Product card', style: { maxWidth: '{container.sm}' }, children: [image, copy, footer] })
    return {
      root, variants: CARD_VARIANTS, sizes: PANEL_SIZES,
      props: [
        { name: 'title', type: 'string', default: 'Ergonomic desk chair', bind: `${title.id}.content.title`, description: 'Product name' },
        { name: 'price', type: 'string', default: '$349', bind: `${price.id}.content.label`, description: 'Formatted price' },
        { name: 'imageAlt', type: 'string', default: 'Product photo', bind: `${image.id}.content.alt`, description: 'Alternative text for the photo' },
      ],
      tags: ['card', 'commerce', 'composition'], description: 'Catalogue item with the price and primary action on one line so they read together.',
    }
  }, true),
  tpl('statistic-card', 'Statistic card', 'cards', 'Metric label, value, trend badge and comparison text.', () => {
    const label = createNode('text', { name: 'Label', content: { label: 'Monthly active users' }, style: { ...muted, typography: 'label', color: '{color.text.secondary}' } })
    const value = createNode('heading', { name: 'Value', content: { title: '12,480', level: 2 }, style: { typography: 'h2', margin: '0' } })
    const trendIcon = createNode('icon', { name: 'Trend icon', content: { icon: 'trending-up' }, style: { color: '{color.text.success}', iconSize: '{sizing.icon-sm}' } })
    const trend = createNode('badge', { name: 'Trend', content: { label: '+8.2%', tone: 'success' }, style: { background: '{color.feedback.success-bg}', color: '{color.text.success}' } })
    const compare = createNode('text', { name: 'Comparison', content: { label: 'vs. previous 30 days' }, style: { ...muted, typography: 'caption' } })
    const trendRow = createNode('stack', { name: 'Trend row', style: { direction: 'row', align: 'center', gap: '{spacing.2}' }, children: [trendIcon, trend, compare] })
    const root = createNode('card', { name: 'Statistic card', style: { gap: '{spacing.2}', maxWidth: 'calc({container.sm} / 2)' }, children: [label, value, trendRow] })
    return {
      root, variants: CARD_VARIANTS, sizes: PANEL_SIZES.map((s) => ({ ...s, style: { ...s.style, gap: '{spacing.2}' } })),
      props: [
        { name: 'label', type: 'string', default: 'Monthly active users', bind: `${label.id}.content.label`, description: 'What is measured' },
        { name: 'value', type: 'string', default: '12,480', bind: `${value.id}.content.title`, description: 'Formatted value' },
        { name: 'trend', type: 'string', default: '+8.2%', bind: `${trend.id}.content.label`, description: 'Change versus the comparison period' },
      ],
      tags: ['card', 'metric', 'dashboard', 'composition'], description: 'One KPI with its trend. The value carries the hierarchy; the badge and icon qualify it, never alone.',
    }
  }, true),
  tpl('pricing-card', 'Pricing card', 'cards', 'Plan name, price, feature list with check icons and a call to action.', () => {
    const plan = createNode('text', { name: 'Plan', content: { label: 'Team' }, style: { typography: 'label', color: '{color.text.secondary}' } })
    const price = createNode('heading', { name: 'Price', content: { title: '$29', level: 2 }, style: { typography: 'h1', margin: '0' } })
    const period = createNode('text', { name: 'Period', content: { label: 'per seat / month' }, style: muted })
    const priceRow = createNode('stack', { name: 'Price row', style: { direction: 'row', align: 'baseline', gap: '{spacing.2}' }, children: [price, period] })
    const feature = (text: string) => createNode('stack', { name: 'Feature', style: { direction: 'row', align: 'center', gap: '{spacing.2}' }, children: [
      createNode('icon', { name: 'Check', content: { icon: 'check' }, style: { color: '{color.text.success}', iconSize: '{sizing.icon-sm}' } }),
      createNode('text', { name: 'Feature text', content: { label: text }, style: { color: '{color.text.primary}', typography: 'body-sm' } }),
    ] })
    const features = createNode('stack', { name: 'Features', style: { direction: 'column', gap: '{spacing.2}' }, children: [feature('Unlimited projects'), feature('Shared component library'), feature('Priority support')] })
    const cta = createNode('button', { name: 'Call to action', content: { label: 'Start free trial', iconPlacement: 'none' }, style: { ...childButtonStyle('primary'), width: '100%', minHeight: '{sizing.control-md}', typography: 'body' }, states: childButtonStates('primary') })
    const root = createNode('card', { name: 'Pricing card', style: { maxWidth: 'calc({container.sm} / 2)' }, children: [plan, priceRow, createNode('divider'), features, cta] })
    return {
      root, sizes: PANEL_SIZES,
      variants: [
        ...CARD_VARIANTS.slice(0, 1),
        { name: 'Highlighted', description: 'Recommended plan', style: { ...cardLook, borderColor: '{color.interactive.primary}', borderWidth: '{border.strong}', shadow: '{shadow.md}' }, states: {} },
      ],
      props: [
        { name: 'plan', type: 'string', default: 'Team', bind: `${plan.id}.content.label`, description: 'Plan name' },
        { name: 'price', type: 'string', default: '$29', bind: `${price.id}.content.title`, description: 'Formatted price' },
        { name: 'ctaLabel', type: 'string', default: 'Start free trial', bind: `${cta.id}.content.label`, description: 'Call-to-action label' },
      ],
      tags: ['card', 'pricing', 'composition'], description: 'Plan comparison card. Highlight at most one plan per row.',
    }
  }, true),
]
