import type { DesignSystem, GuidelineSection } from '../types/designSystem'
import { contrastLevel, contrastRatio } from './color'
import { resolveTokenValue } from './resolve'
import { CATEGORIES, STYLES } from './options'
import { componentCatalog } from './componentCatalog'
import { SEMANTIC_TOKEN_DEFS } from './themes'

const PRINCIPLES: Record<string, string[]> = {
  saas: ['Clarity over decoration: every pixel serves the task.', 'Dense when it helps, airy when it guides.', 'Predictable patterns so experts move fast.'],
  fintech: ['Trust is the product: calm colour, precise numbers, no surprises.', 'Status must be unambiguous, never colour alone.', 'Confirm the irreversible.'],
  healthcare: ['Calm and legible under stress.', 'Accessibility is non-negotiable.', 'Hierarchy guides attention to what matters now.'],
  ecommerce: ['Product first, chrome second.', 'Momentum: clear paths to the next step.', 'Consistent feedback at every commit point.'],
  'developer-tools': ['Information density with sharp hierarchy.', 'Monospace where precision matters.', 'Dark surfaces that stay readable for hours.'],
  education: ['Friendly without being childish.', 'Progress is always visible.', 'One primary action per screen.'],
  media: ['Typography carries the brand.', 'Content leads, UI recedes.', 'Rhythm and whitespace set the pace.'],
  productivity: ['Fast, keyboard-friendly, forgiving.', 'Reduce steps, not capability.', 'Quiet states, loud confirmations.'],
  consumer: ['Delight with restraint.', 'Large touch targets, clear affordances.', 'Personality through colour and motion, not clutter.'],
}

function colorUsage(ds: DesignSystem): string {
  const light = ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]
  const fill = resolveTokenValue(light.semantic['interactive.primary'], ds.colors)
  const onFill = resolveTokenValue(light.semantic['text.on-primary'], ds.colors)
  const text = resolveTokenValue(light.semantic['text.primary'], ds.colors)
  const canvas = resolveTokenValue(light.semantic['background.canvas'], ds.colors)
  const fillRatio = contrastRatio(fill, onFill)
  const textRatio = contrastRatio(text, canvas)
  const primary = ds.colors.find((c) => c.role === 'primary')!
  const secondary = ds.colors.find((c) => c.role === 'secondary')!
  return [
    `## Palette roles`,
    ``,
    `- **Primary (${primary.base})** drives interactive elements: buttons, links, selected states, focus rings. Use shade 500–700 for fills in light mode and 400–500 on dark surfaces.`,
    `- **Secondary (${secondary.base})** is an accent for data visualisation, highlights and illustration. It should never compete with primary on the same control.`,
    `- **Neutral** carries 90% of every screen: text, backgrounds, borders. Shades 50–200 are surfaces, 300–400 borders and disabled states, 500–700 secondary text, 800–950 primary text and inverse surfaces.`,
    `- **Success, Warning, Error, Info** communicate status only. Never use them decoratively, and always pair them with an icon or label.`,
    ``,
    `## Contrast`,
    ``,
    `- Primary fill \`${fill}\` with label \`${onFill}\`: ${fillRatio.toFixed(2)}:1 (${contrastLevel(fillRatio)}).`,
    `- Body text \`${text}\` on canvas \`${canvas}\`: ${textRatio.toFixed(2)}:1 (${contrastLevel(textRatio)}).`,
    `- Target: WCAG 2.2 ${ds.input.accessibility.toUpperCase()} for text (${ds.input.accessibility === 'aaa' ? '7:1' : '4.5:1'}), 3:1 for UI boundaries and large text.`,
    ``,
    `## Rules`,
    ``,
    `- Reference semantic tokens (\`text.primary\`, \`surface.default\`) in components, never raw shades. Themes swap the mapping; components stay untouched.`,
    `- One primary action per view. Secondary actions use neutral or tinted fills.`,
    `- Tinted backgrounds (shade 50–100) need text from shade 700+ of the same family.`,
  ].join('\n')
}

function typographyRules(ds: DesignSystem): string {
  const t = ds.typography
  const rows = t.styles.map((s) => `| ${s.name} | ${s.fontSize}px / ${s.lineHeight} | ${s.fontWeight} | ${s.letterSpacing}em | ${s.font} |`)
  return [
    `## Families`,
    ``,
    `- **Headings:** ${t.heading.family}`,
    `- **Body:** ${t.body.family}`,
    `- **Code & numbers:** ${t.mono.family}`,
    ``,
    `## Scale`,
    ``,
    `Base ${t.baseSize}px, ratio ${t.scaleRatio}. Sizes are derived; change the base or ratio rather than individual sizes.`,
    ``,
    `| Style | Size / leading | Weight | Tracking | Family |`,
    `|---|---|---|---|---|`,
    ...rows,
    ``,
    `## Rules`,
    ``,
    `- One Display or H1 per page. Headings descend without skipping levels.`,
    `- Body copy stays between 45 and 75 characters per line.`,
    `- Use Label for form labels, table headers and tabs. Use Caption for metadata and helper text, never for anything the user must act on.`,
    `- Tabular numerals (\`font-variant-numeric: tabular-nums\`) in tables and dashboards.`,
  ].join('\n')
}

function spacingRules(ds: DesignSystem): string {
  const values = ds.spacing.map((s) => `${s.value}`).join(', ')
  return [
    `## Scale`,
    ``,
    `Spacing runs on a 4px grid: ${values}. Token names are the value divided by 4 (\`spacing-4\` = 16px).`,
    ``,
    `- **4–8px:** gaps inside a control (icon to label, chips in a row).`,
    `- **12–16px:** padding inside cards and inputs, gaps between related fields.`,
    `- **24–32px:** between groups and sections inside a page.`,
    `- **48–96px:** between page regions and around hero content.`,
    ``,
    `## Layout`,
    ``,
    `${ds.layout.gridColumns}-column grid, ${ds.layout.gutter}px gutter, ${ds.layout.margin}px outer margin. Containers: ${ds.layout.containers.map((c) => `${c.name} ${c.value}px`).join(', ')}.`,
    ``,
    `## Breakpoints`,
    ``,
    `${ds.layout.breakpoints.map((b) => `${b.name} ${b.value}px`).join(' · ')}. Radius and elevation have their own section.`,
  ].join('\n')
}

function componentRules(ds: DesignSystem): string {
  const density = ds.input.density
  return [
    `## Buttons`,
    ``,
    `- Primary: one per view, \`interactive.primary\` fill with \`text.on-primary\`.`,
    `- Secondary: \`interactive.neutral\` fill or outlined with \`border.default\`.`,
    `- Tertiary and Ghost: text only, \`text.link\` or \`text.primary\`, hover gets \`interactive.primary-subtle\`.`,
    `- Destructive: \`feedback.error\` fill. Requires confirmation when the action cannot be undone.`,
    `- Sizes: ${density === 'compact' ? '28 / 32 / 36px' : density === 'spacious' ? '36 / 44 / 52px' : '32 / 40 / 48px'} heights. Minimum touch target 44px on touch devices.`,
    ``,
    `## Inputs`,
    ``,
    `- Labels sit above the field and are always visible; placeholders are examples, never labels.`,
    `- States: default, hover (\`border.strong\`), focus (\`focus.ring\`), error (\`feedback.error\` border + message), disabled (\`disabled.*\`).`,
    `- Validate on blur, re-validate on change once a field has errored.`,
    ``,
    `## Feedback`,
    ``,
    `- Alerts for persistent page-level status; toasts for transient confirmations (auto-dismiss 5s, pause on hover).`,
    `- Dialogs confirm destructive or irreversible actions and name the consequence in the title.`,
    `- Skeletons mirror the layout they replace; progress bars show determinate progress when known.`,
    ``,
    `## Data display`,
    ``,
    `- Tables: ${density === 'compact' ? '36px' : '44px'} rows, right-aligned numbers, sticky header, zebra striping only beyond 10 rows.`,
    `- Badges use \`feedback.*-bg\` with matching \`text.*\`; never more than one colour per status.`,
  ].join('\n')
}

function accessibilityRules(ds: DesignSystem): string {
  return [
    `This system targets **WCAG 2.2 ${ds.input.accessibility.toUpperCase()}**.`,
    ``,
    `- Text contrast ≥ ${ds.input.accessibility === 'aaa' ? '7:1' : '4.5:1'}; large text and UI boundaries ≥ 3:1. Semantic tokens were generated to meet this in both themes; re-check after editing colours.`,
    `- Every interactive element is reachable and operable by keyboard, with a visible focus ring (\`focus.ring\`, 2px, offset 2px).`,
    `- Colour never carries meaning alone: pair status colours with icons and text.`,
    `- Minimum target size 24×24px (2.5.8), 44px recommended for touch.`,
    `- Respect \`prefers-reduced-motion\`: replace movement with opacity changes.`,
    `- Form errors are announced (\`aria-describedby\`), and inputs have persistent labels.`,
    `- Dialogs trap focus, restore it on close, and are dismissible with Escape.`,
  ].join('\n')
}

function dosDonts(ds: DesignSystem): string {
  const style = STYLES.find((s) => s.id === ds.input.style)?.name ?? 'the chosen'
  return [
    `## Do`,
    ``,
    `- Use semantic tokens so light and dark themes stay in sync.`,
    `- Keep the ${style.toLowerCase()} character: ${ds.input.style === 'minimal' || ds.input.style === 'editorial' ? 'restraint, sharp corners, low-noise shadows' : ds.input.style === 'bold' ? 'strong contrast and confident type' : 'balanced radii and measured colour'}.`,
    `- Let neutrals do the work; reserve primary for actions.`,
    `- Align everything to the 4px grid.`,
    ``,
    `## Don't`,
    ``,
    `- Don't introduce new hex values in components. Add a token first.`,
    `- Don't use status colours for decoration or branding.`,
    `- Don't stack gradients, shadows and borders on the same surface.`,
    `- Don't skip heading levels or shrink body text below ${Math.min(...ds.typography.styles.filter((s) => s.id.startsWith('body')).map((s) => s.fontSize))}px.`,
    `- Don't rely on hover alone: every hover affordance needs a focus and touch equivalent.`,
  ].join('\n')
}

/** Lower-cases a name for use mid-sentence, but keeps acronyms such as B2B SaaS intact */
const inSentence = (name: string) => (/[A-Z].*[A-Z]/.test(name) ? name : name.toLowerCase())

function introduction(ds: DesignSystem): string {
  const cat = CATEGORIES.find((c) => c.id === ds.input.category)?.name ?? 'product'
  const style = STYLES.find((s) => s.id === ds.input.style)?.name.toLowerCase() ?? 'modern'
  const semanticCount = Object.keys(ds.themes[0]?.semantic ?? {}).length
  return [
    `${ds.name} is a ${style} design system for ${inSentence(cat)} products. ${ds.description}`,
    ``,
    `It is made of ${ds.colors.length} colour families with 11 shades each, ${ds.typography.styles.length} type styles, a ${ds.spacing.length}-step spacing scale, ${ds.radius.length} radii, ${ds.shadows.length} elevation levels, ${semanticCount} semantic colour tokens per theme and ${ds.themes.length} themes (${ds.themes.map((t) => t.name).join(', ')}). Components read semantic and component tokens only, so a theme change or a token edit reaches every screen without touching component code.`,
    ``,
    `## How to use this document`,
    ``,
    `- Designers: start with Design principles, Colour system and Typography; the Components sections list every variant and state.`,
    `- Engineers: Developer implementation explains the exported files; the token reference at the end lists every value.`,
    `- Everyone: Accessibility and Theme guidelines are requirements, not suggestions.`,
    ``,
    `Version ${ds.version}, generated ${new Date(ds.updatedAt).toLocaleDateString()} from the stored tokens. Edited sections are marked in the app and preserved on regeneration.`,
  ].join('\n')
}

function brandIdentity(ds: DesignSystem): string {
  const primary = ds.colors.find((c) => c.role === 'primary')!
  const secondary = ds.colors.find((c) => c.role === 'secondary')!
  const neutral = ds.colors.find((c) => c.role === 'neutral')!
  const style = STYLES.find((s) => s.id === ds.input.style)
  const custom = ds.colors.filter((c) => c.role === 'custom')
  return [
    `## Palette`,
    ``,
    `| Role | Family | Seed | 500 |`,
    `|---|---|---|---|`,
    `| Primary | ${primary.name} | \`${primary.base}\` | \`${primary.scale['500']}\` |`,
    `| Secondary | ${secondary.name} | \`${secondary.base}\` | \`${secondary.scale['500']}\` |`,
    `| Neutral | ${neutral.name} | tinted from the primary hue | \`${neutral.scale['500']}\` |`,
    ...custom.map((c) => `| Custom | ${c.name} | \`${c.base}\` | \`${c.scale['500']}\` |`),
    ``,
    `## Voice of the system`,
    ``,
    `- **Style:** ${style?.name ?? 'Modern'}. ${style?.description ?? ''}`.trim(),
    `- **Typography:** ${ds.typography.heading.family} for headings, ${ds.typography.body.family} for body, ${ds.typography.mono.family} for code and numbers.`,
    `- **Shape:** radii from ${ds.radius.filter((r) => r.value < 9999).map((r) => `${r.value}px`).join(' to ')}; pills for badges and avatars.`,
    `- **Density:** ${ds.input.density}; controls are ${ds.sizing.find((s) => s.id === 'control-md')?.value ?? 40}px high by default.`,
    ``,
    `## Logo and imagery`,
    ``,
    `This document does not store brand assets. Place the logo on \`surface.default\` or \`background.canvas\` with at least \`spacing.6\` of clear space, and never recolour it with status colours.`,
  ].join('\n')
}

function elevationRules(ds: DesignSystem): string {
  return [
    `## Radius`,
    ``,
    `| Token | Value | Use |`,
    `|---|---|---|`,
    ...ds.radius.map((r) => `| \`radius.${r.id}\` | ${r.value === 9999 ? 'pill' : `${r.value}px`} | ${RADIUS_USE[r.id] ?? 'Custom'} |`),
    ``,
    `Component tokens alias these: ${ds.componentTokens.filter((c) => c.name.endsWith('.radius')).map((c) => `\`${c.name}\` → \`${c.value}\``).join(', ')}. Change the alias to reshape a component family; change the primitive to reshape everything.`,
    ``,
    `## Elevation`,
    ``,
    `| Token | Value | Use |`,
    `|---|---|---|`,
    ...ds.shadows.map((s) => `| \`shadow.${s.id}\` | \`${s.value}\` | ${SHADOW_USE[s.id] ?? 'Custom'} |`),
    ``,
    `Shadows are tinted with the darkest neutral so they sit naturally on brand backgrounds. In dark themes rely on \`surface.raised\` and \`surface.overlay\` for layering; shadows read weaker on dark canvases.`,
    ``,
    `## Borders`,
    ``,
    ...ds.borders.map((b) => `- \`border.${b.id}\`: ${b.value}px`),
    ``,
    `## Layering`,
    ``,
    ...ds.zIndex.map((z) => `- \`z.${z.id}\` (${z.value}): ${z.description ?? z.name}`),
  ].join('\n')
}

const RADIUS_USE: Record<string, string> = { none: 'Tables inside cards, code blocks', sm: 'Badges (square), checkboxes, tooltips', md: 'Buttons, inputs, menus', lg: 'Cards, tables, side navigation', xl: 'Dialogs', full: 'Pills, avatars, toggles' }
const SHADOW_USE: Record<string, string> = { xs: 'Buttons and inputs at rest', sm: 'Cards at rest', md: 'Hovered cards, tooltips', lg: 'Menus, toasts', xl: 'Dialogs' }

function componentVariants(): string {
  const catalog = componentCatalog()
  const lines = [`Every component the studio renders, with the variants, sizes and states it supports. Variants change meaning; sizes change density; states are forced in the studio so they can be reviewed without interaction.`, ``]
  const byCategory = new Map<string, typeof catalog>()
  for (const c of catalog) (byCategory.get(c.category) ?? byCategory.set(c.category, []).get(c.category)!).push(c)
  for (const [category, items] of byCategory) {
    lines.push(`## ${category}`, ``, `| Component | Variants | Sizes | States |`, `|---|---|---|---|`)
    for (const c of items) lines.push(`| ${c.name} | ${c.variants.length ? c.variants.join(', ') : '—'} | ${c.sizes.length ? c.sizes.join(' / ') : '—'} | ${c.states.length ? c.states.join(', ') : '—'} |`)
    lines.push('')
  }
  return lines.join('\n').trimEnd()
}

function themeGuidelines(ds: DesignSystem): string {
  const groups = Array.from(new Set(SEMANTIC_TOKEN_DEFS.map((d) => d.group)))
  return [
    `Themes are mappings from semantic tokens to colour shades. ${ds.themes.length} themes exist: ${ds.themes.map((t) => `**${t.name}** (${t.mode})`).join(', ')}. Components only ever read semantic tokens, so adding a theme never requires a component change.`,
    ``,
    `## Semantic groups`,
    ``,
    ...groups.map((g) => `- **${g}**: ${SEMANTIC_TOKEN_DEFS.filter((d) => d.group === g).map((d) => `\`${d.name}\``).join(', ')}`),
    ``,
    `## Rules`,
    ``,
    `- Map to shades (\`primary.600\`), not hex values, so palette edits flow through. Literal values are allowed only for pure white or transparent.`,
    `- Keep the pairings the audit checks: text on canvas and on surfaces at 4.5:1, \`text.on-primary\` on \`interactive.primary\` at 4.5:1, strong borders and focus rings at 3:1.`,
    `- Dark themes invert the neutral ramp (canvas 950, text 50) and move interactive fills one or two shades lighter so labels keep contrast.`,
    `- Hover and active fills must differ from the resting fill by at least one shade.`,
    `- Create a new theme by duplicating the closest one in the Theme Builder, then change only the tokens that need to differ. Reset returns any token to the generated mapping.`,
    ``,
    `## Switching themes`,
    ``,
    `Set \`data-theme="<id>"\` on \`<html>\` or a wrapper. The base theme (${(ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]).name}) lives on \`:root\`; the others are \`[data-theme]\` overrides of the semantic colours only.`,
  ].join('\n')
}

function developerImplementation(ds: DesignSystem): string {
  const slug = ds.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design-system'
  return [
    `## Files`,
    ``,
    `| File | Contents |`,
    `|---|---|`,
    `| \`${slug}-tokens.css\` | Every token as a CSS custom property; themes as \`[data-theme]\` overrides; \`.text-*\` type utilities |`,
    `| \`${slug}-components.css\` | The component stylesheet (\`.ds-btn\`, \`.ds-input\`, \`.ds-card\` …) reading only token variables |`,
    `| \`${slug}-tokens.json\` | W3C Design Tokens format with aliases and resolved values |`,
    `| \`${slug}-tokens.app.json\` | Flat application format with tiers, categories and references |`,
    `| \`${slug}-tailwind.css\` | Tailwind v4 \`@theme\` mapping utilities onto the variables |`,
    `| React sources | Button, Inputs, Card, Badge, Alert, Navigation, Dialog as TypeScript components |`,
    ``,
    `## Naming`,
    ``,
    `Token paths are dot-separated and map one-to-one to variables: \`color.text.primary\` → \`--color-text-primary\`, \`button.radius\` → \`--button-radius\`, \`spacing.4\` → \`--spacing-4\`. Tiers: primitives (scales), semantic (per theme), component aliases (\`{radius.md}\`), custom.`,
    ``,
    `## Using tokens`,
    ``,
    `- CSS: \`color: var(--color-text-primary); border-radius: var(--button-radius);\``,
    `- Tailwind v4: \`class="bg-interactive-primary text-text-on-primary rounded-md text-label"\``,
    `- React: import the components and wrap the app in \`<div class="ds-root" data-theme="${ds.activeThemeId}">\`.`,
    ``,
    `## Sizing and density`,
    ``,
    `Controls are ${ds.sizing.filter((s) => s.id.startsWith('control-') && !s.id.includes('padding') && !s.id.includes('gap')).map((s) => `${s.value}px`).join(' / ')} high (sm / md / lg) with ${ds.sizing.find((s) => s.id === 'control-padding-x')?.value ?? 14}px horizontal padding. These are \`sizing.*\` tokens; the \`button.height-*\` and \`input.height-*\` component tokens alias them.`,
    ``,
    `## Updating`,
    ``,
    `Edit tokens in the Token Explorer or Theme Builder, re-export, and replace the files. Component code never needs to change for a token edit. Keep a version snapshot before large palette changes so you can roll back.`,
  ].join('\n')
}

export function generateGuidelines(ds: DesignSystem): GuidelineSection[] {
  const cat = CATEGORIES.find((c) => c.id === ds.input.category)
  const principles = PRINCIPLES[ds.input.category] ?? PRINCIPLES.saas
  return [
    { id: 'introduction', title: 'Introduction', content: introduction(ds), edited: false },
    {
      id: 'principles', title: 'Design principles', edited: false,
      content: [
        `${ds.name} is a ${STYLES.find((s) => s.id === ds.input.style)?.name.toLowerCase()} system for ${cat?.name ?? 'product'} experiences${ds.input.prompt ? `: ${ds.input.prompt.trim()}` : '.'}`,
        ``,
        ...principles.map((p, i) => `${i + 1}. **${p.split(':')[0]}**${p.includes(':') ? `:${p.split(':').slice(1).join(':')}` : ''}`),
      ].join('\n'),
    },
    { id: 'brand', title: 'Brand identity', content: brandIdentity(ds), edited: false },
    { id: 'color', title: 'Colour system', content: colorUsage(ds), edited: false },
    { id: 'typography', title: 'Typography', content: typographyRules(ds), edited: false },
    { id: 'spacing', title: 'Spacing and layout', content: spacingRules(ds), edited: false },
    { id: 'elevation', title: 'Elevation and radius', content: elevationRules(ds), edited: false },
    { id: 'components', title: 'Components', content: componentRules(ds), edited: false },
    { id: 'component-variants', title: 'Component variants', content: componentVariants(), edited: false },
    { id: 'accessibility', title: 'Accessibility', content: accessibilityRules(ds), edited: false },
    { id: 'themes', title: 'Theme guidelines', content: themeGuidelines(ds), edited: false },
    { id: 'developer', title: 'Developer implementation', content: developerImplementation(ds), edited: false },
    { id: 'dos-donts', title: "Do's and don'ts", content: dosDonts(ds), edited: false },
  ]
}

/**
 * Sections as they should read right now: edited sections exactly as written,
 * unedited ones regenerated from the current tokens, custom sections kept.
 * Documentation therefore follows every token change without a manual step.
 */
export function effectiveGuidelines(ds: DesignSystem): GuidelineSection[] {
  const fresh = generateGuidelines(ds)
  const order = new Map(fresh.map((g, i) => [g.id, i]))
  const stored = ds.guidelines ?? []
  const out: GuidelineSection[] = []
  for (const g of fresh) {
    const s = stored.find((x) => x.id === g.id)
    out.push(s ? (s.edited ? s : g) : g)
  }
  for (const s of stored) if (!order.has(s.id)) out.push(s)
  return out
}
