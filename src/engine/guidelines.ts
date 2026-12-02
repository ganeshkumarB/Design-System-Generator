import type { DesignSystem, GuidelineSection } from '../types/designSystem'
import { contrastLevel, contrastRatio } from './color'
import { resolveTokenValue } from './resolve'
import { CATEGORIES, STYLES } from './options'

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
  const radius = ds.radius.map((r) => `${r.name} ${r.value === 9999 ? 'pill' : `${r.value}px`}`).join(' · ')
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
    `## Radius and elevation`,
    ``,
    `${radius}. Inner elements use one step smaller than their container. Elevation XS–SM for cards at rest, MD for hover and menus, LG–XL for dialogs. Shadows carry a tint of the darkest neutral so they sit naturally on brand backgrounds.`,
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

export function generateGuidelines(ds: DesignSystem): GuidelineSection[] {
  const cat = CATEGORIES.find((c) => c.id === ds.input.category)
  const principles = PRINCIPLES[ds.input.category] ?? PRINCIPLES.saas
  return [
    {
      id: 'principles', title: 'Brand principles', edited: false,
      content: [
        `${ds.name} is a ${STYLES.find((s) => s.id === ds.input.style)?.name.toLowerCase()} system for ${cat?.name ?? 'product'} experiences${ds.input.prompt ? `: ${ds.input.prompt.trim()}` : '.'}`,
        ``,
        ...principles.map((p, i) => `${i + 1}. **${p.split(':')[0]}**${p.includes(':') ? `:${p.split(':').slice(1).join(':')}` : ''}`),
      ].join('\n'),
    },
    { id: 'color', title: 'Colour usage', content: colorUsage(ds), edited: false },
    { id: 'typography', title: 'Typography rules', content: typographyRules(ds), edited: false },
    { id: 'spacing', title: 'Spacing & layout rules', content: spacingRules(ds), edited: false },
    { id: 'components', title: 'Component guidelines', content: componentRules(ds), edited: false },
    { id: 'accessibility', title: 'Accessibility', content: accessibilityRules(ds), edited: false },
    { id: 'dos-donts', title: "Do's and don'ts", content: dosDonts(ds), edited: false },
  ]
}
