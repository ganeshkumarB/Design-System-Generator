import type { RuleDef } from '../types/audit.types'

export const TYPOGRAPHY_RULES: RuleDef[] = [
  {
    id: 'type.hierarchy-inversion', title: 'Type hierarchy inversion', category: 'typography', severity: 'warning', enabled: true,
    params: { order: ['display', 'h1', 'h2', 'h3', 'h4', 'body-lg', 'body'] },
    description: 'A larger role (display, h1…h4, body) is not bigger than the role below it.',
    whyItMatters: 'Readers infer structure from size; a heading that is not larger than the next level flattens the page outline and confuses screen-magnifier users.',
  },
  {
    id: 'type.off-scale-size', title: 'Size off the modular scale', category: 'typography', severity: 'warning', enabled: true,
    params: { tolerancePx: 1 },
    description: 'A style size is more than the tolerance away from the size the base size and ratio imply for its step.',
    whyItMatters: 'A modular scale keeps vertical rhythm predictable; one arbitrary size breaks alignment wherever the style meets its neighbours.',
  },
  {
    id: 'type.missing-line-height', title: 'Missing line height', category: 'typography', severity: 'critical', enabled: true,
    params: { headingDefault: 1.2, bodyDefault: 1.5 },
    description: 'A style has a line height of zero or less.',
    whyItMatters: 'A zero line height collapses the line box so wrapped text overlaps; the style is unusable until it is fixed.',
  },
  {
    id: 'type.weight-inconsistency', title: 'Inconsistent font weights', category: 'typography', severity: 'warning', enabled: true,
    params: { maxDistinctWeights: 4 },
    description: 'More distinct weights than the limit, or a heading lighter than body text.',
    whyItMatters: 'Each weight is another font file and another decision; headings lighter than body invert emphasis.',
  },
  {
    id: 'type.duplicate-style', title: 'Duplicate type styles', category: 'typography', severity: 'suggestion', enabled: true, params: {},
    description: 'Two styles share size, weight and line height.',
    whyItMatters: 'Two names for one appearance is a consolidation opportunity; it also hides which one components should use.',
  },
  {
    id: 'type.body-readability', title: 'Body text readability', category: 'typography', severity: 'warning', enabled: true,
    params: { minBodyPx: 14, minBodyLineHeight: 1.4, minCaptionPx: 12 },
    description: 'Body text below the minimum size or line height, or caption text below the legibility floor.',
    whyItMatters: 'Enterprise users read dense screens for hours; small or tight body text raises error rates and fails WCAG 1.4.12 spacing expectations.',
  },
  // The three below report engine/typeScale.ts typeIssues(), the same checks the Typography page shows
  {
    id: 'type.line-height-grid', title: 'Line height off the 4px grid', category: 'typography', severity: 'suggestion', enabled: true, params: {},
    description: 'A style\u2019s line box in px is not a multiple of 4.',
    whyItMatters: 'Spacing runs on 4px; text whose line box does not lands components a fraction of a pixel off, and stacks drift.',
  },
  {
    id: 'type.missing-weight', title: 'Weight the font does not have', category: 'typography', severity: 'warning', enabled: true, params: {},
    description: 'A style asks for a weight its font family does not ship.',
    whyItMatters: 'The browser fakes the weight or substitutes the nearest one, so the screen does not match the design.',
  },
  {
    id: 'type.heading-step', title: 'Heading levels too close', category: 'typography', severity: 'warning', enabled: true, params: {},
    description: 'Two adjacent heading levels are less than 1.125\u00d7 apart.',
    whyItMatters: 'Levels that close read as one, so the page outline collapses.',
  },
]
