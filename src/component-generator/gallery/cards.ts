/** Card styles. The variant owns the surface; content nodes inherit or carry their own token colours. */
import type { ComponentNode, StateOverrides, StyleProps } from '../types/component.types'
import type { VariantInput } from '../engine/componentFactory'
import { createNode } from '../engine/componentComposer'
import { childButtonStates, childButtonStyle, PANEL_SIZES } from '../templates/buttonTemplates'
import { FOCUS, fromTemplate, mix, style } from './shared'
import type { GalleryItem } from './types'

interface Copy { title: string; body: string; action: string }

/** Title, supporting copy and one action. `inherit` makes the text follow the card's own colour (gradient cards). */
function content(copy: Copy, opts: { inherit?: boolean; button?: StyleProps; buttonStates?: StateOverrides } = {}): ComponentNode[] {
  const heading = createNode('heading', { name: 'Title', content: { title: copy.title, level: 3 }, style: { typography: 'h4', color: opts.inherit ? 'inherit' : '{color.text.primary}' } })
  const body = createNode('text', { name: 'Body', content: { description: copy.body }, style: { typography: 'body-sm', margin: '0', color: opts.inherit ? 'inherit' : '{color.text.secondary}' } })
  const action = createNode('button', { name: 'Action', content: { label: copy.action, icon: 'arrow-right', iconPlacement: 'right' }, style: opts.button ?? childButtonStyle('secondary'), states: opts.buttonStates ?? childButtonStates('secondary') })
  const footer = createNode('stack', { name: 'Footer', style: { direction: 'row', justify: 'start', gap: '{spacing.2}' }, children: [action] })
  return [heading, body, footer]
}

const card = (name: string, children: ComponentNode[], styleOverride: StyleProps = {}) => createNode('card', { name, style: { width: '100%', maxWidth: 'calc({container.sm} / 1.6)', ...styleOverride }, children })

const surface = (copy: Copy, variants: VariantInput[], description: string, tags: string[], opts: Parameters<typeof content>[1] = {}) => () => ({
  root: card('Card', content(copy, opts)), variants, sizes: PANEL_SIZES, composition: true, tags: ['card', ...tags], description,
})

const gradient = (stops: string[], type: 'linear' | 'radial' = 'linear') => ({ type, ...(type === 'linear' ? { angle: 135 } : {}), stops: stops.map((color) => ({ color })) })
const GLASS: StyleProps = { backdropFilter: 'blur(16px) saturate(160%)', borderWidth: '{border.hairline}', shadow: '{shadow.lg}' }
const ON_GRADIENT: StyleProps = { color: '{color.text.on-primary}', borderWidth: '0', borderColor: 'transparent', shadow: '{shadow.md}' }

export const cardGallery: GalleryItem[] = [
  style('card-minimal', 'Minimal', 'cards', 'No border and no shadow; spacing does the grouping.', surface({ title: 'Weekly summary', body: 'Twelve tasks closed and three new ones opened since Monday.', action: 'Open report' }, [
    { name: 'Plain', description: 'Transparent, sits directly on the page', style: { background: 'transparent', borderColor: 'transparent', shadow: 'none' } },
    { name: 'Subtle', description: 'Tinted block without an edge', style: { background: '{color.background.subtle}', borderColor: 'transparent', shadow: 'none' } },
  ], 'Quiet card for content that should not compete with its surroundings.', ['minimal', 'flat'])),
  style('card-bordered', 'Bordered', 'cards', 'Flat surface with a visible edge for dense layouts.', surface({ title: 'Billing address', body: 'Used on invoices and receipts for this workspace.', action: 'Edit address' }, [
    { name: 'Default', style: { shadow: 'none', borderColor: '{color.border.default}' } },
    { name: 'Strong', description: 'Heavier edge for emphasis', style: { shadow: 'none', borderColor: '{color.border.strong}', borderWidth: '{border.strong}' } },
    { name: 'Dashed', description: 'Placeholder or drop target', style: { shadow: 'none', borderColor: '{color.border.strong}', borderStyle: 'dashed' } },
  ], 'Outlined card. The border carries the grouping, so it works inside other surfaces.', ['bordered', 'outline'])),
  style('card-elevated', 'Elevated', 'cards', 'Lifted off the page with a shadow token instead of a border.', surface({ title: 'Team plan', body: 'Unlimited projects, shared libraries and priority support.', action: 'Compare plans' }, [
    { name: 'Raised', style: { borderColor: 'transparent', shadow: '{shadow.md}' } },
    { name: 'Floating', description: 'Highest elevation, for popovers and featured items', style: { borderColor: 'transparent', shadow: '{shadow.xl}', background: '{color.surface.raised}' } },
  ], 'Elevated card. Elevation comes from the shadow scale, so it stays consistent with menus and dialogs.', ['elevated', 'shadow'])),
  style('card-glass', 'Glass', 'cards', 'Translucent surface that blurs whatever is behind it.', surface({ title: 'Now playing', body: 'Ambient focus mix, 42 minutes remaining.', action: 'Open player' }, [
    { name: 'Frosted', style: { ...GLASS, background: mix('color.surface.default', 60), borderColor: mix('color.text.primary', 14) } },
    { name: 'Tinted', description: 'Brand tint over the backdrop', style: { ...GLASS, background: mix('color.interactive.primary', 16), borderColor: mix('color.interactive.primary', 36) } },
  ], 'Glass card for use over imagery or colour. Text contrast depends on the backdrop, so test it where it will be used.', ['glass', 'blur'], { button: { ...childButtonStyle('outline'), background: mix('color.surface.default', 70) } }), { backdrop: 'mesh' }),
  style('card-gradient', 'Gradient', 'cards', 'Token gradient fill with text that follows the on-primary colour.', surface({ title: 'Go further with Pro', body: 'Automations, audit history and unlimited seats.', action: 'See what is included' }, [
    { name: 'Brand', style: { ...ON_GRADIENT, background: '{color.interactive.primary}', backgroundGradient: gradient(['{color.interactive.primary}', '{color.interactive.primary-active}']) } },
    { name: 'Duo', description: 'Primary into the secondary colour', style: { ...ON_GRADIENT, background: '{color.interactive.primary}', backgroundGradient: gradient(['{color.interactive.primary}', '{color.interactive.secondary}']) } },
    { name: 'Spotlight', description: 'Radial highlight', style: { ...ON_GRADIENT, background: '{color.interactive.primary}', backgroundGradient: gradient(['{color.interactive.primary-hover}', '{color.interactive.primary-active}'], 'radial') } },
  ], 'Promotional card with a gradient built from tokens. Title and body inherit the card colour so they stay readable when the stops change.', ['gradient', 'promo'], {
    inherit: true,
    button: { ...childButtonStyle('secondary'), background: '{color.surface.default}', color: '{color.text.primary}', borderColor: 'transparent' },
    buttonStates: { hover: { background: '{color.background.muted}' }, focus: FOCUS },
  })),
  style('card-interactive', 'Interactive', 'cards', 'Responds to hover with lift or a highlighted edge; the link inside is the keyboard target.', () => {
    const badge = createNode('badge', { name: 'Status', content: { label: 'In review', tone: 'info' }, style: { background: '{color.feedback.info-bg}', color: '{color.text.info}' } })
    const heading = createNode('heading', { name: 'Title', content: { title: 'Checkout redesign', level: 3 }, style: { typography: 'h4' } })
    const body = createNode('text', { name: 'Body', content: { description: 'Updated 2 hours ago by Priya. 4 open comments.' }, style: { typography: 'body-sm', margin: '0', color: '{color.text.secondary}' } })
    const link = createNode('link', { name: 'Open link', content: { label: 'Open project', href: '#', icon: 'arrow-right', iconPlacement: 'right' }, style: { typography: 'body-sm', fontWeight: '{text.label.weight}', textDecoration: 'none' }, states: { hover: { textDecoration: 'underline' }, focus: { ...FOCUS, radius: '{radius.sm}' } } })
    const top = createNode('stack', { name: 'Header', style: { direction: 'row', justify: 'start' }, children: [badge] })
    const motion = 'transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease'
    return {
      root: card('Interactive card', [top, heading, body, link], { cursor: 'pointer' }), sizes: PANEL_SIZES, composition: true,
      variants: [
        { name: 'Lift', description: 'Rises and deepens its shadow on hover', style: { shadow: '{shadow.sm}', transition: motion }, states: { hover: { shadow: '{shadow.lg}', transform: 'translateY(-2px)', borderColor: '{color.border.strong}' } } },
        { name: 'Highlight', description: 'Edge turns to the primary colour on hover', style: { shadow: 'none', transition: motion }, states: { hover: { borderColor: '{color.interactive.primary}', shadow: '0 0 0 1px {color.interactive.primary}' } } },
      ],
      tags: ['card', 'interactive', 'hover'], description: 'Clickable summary card. Hover feedback is decorative; the link is the focusable target and keeps a visible focus ring.',
    }
  }, { previewNote: 'Hover the card to see the response.' }),
  fromTemplate('card-statistic', 'statistic-card', 'Statistic cards', 'cards', 'A metric with its label and trend, for dashboards.'),
  fromTemplate('card-profile', 'profile-card', 'Profile cards', 'cards', 'Avatar, name, role and actions for a person or team.'),
]
