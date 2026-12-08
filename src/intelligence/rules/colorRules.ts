import type { RuleDef } from '../types/audit.types'

/** Colour palette and semantic-mapping rules. Thresholds live in `params` and can be overridden per run. */
export const COLOR_RULES: RuleDef[] = [
  {
    id: 'color.duplicate-shade', title: 'Duplicate colour shade', category: 'color', severity: 'warning', enabled: true, params: {},
    description: 'Two or more shades, in the same or different families, resolve to exactly the same hex.',
    whyItMatters: 'Identical values under different names split usage and make the palette look larger than it is; a change to one silently diverges from the other.',
  },
  {
    id: 'color.near-duplicate-shade', title: 'Near-duplicate colour shades', category: 'color', severity: 'warning', enabled: true,
    params: { threshold: 0.012 },
    description: 'Two shades of one family sit closer than the OKLab distance threshold, so they are not distinguishable in use.',
    whyItMatters: 'Steps that look the same give no usable contrast between states or layers and waste a slot in the scale.',
  },
  {
    id: 'color.missing-semantic-token', title: 'Missing purpose token', category: 'color', severity: 'critical', enabled: true, params: {},
    description: 'A theme is missing one of the purpose tokens every theme must define (SEMANTIC_TOKEN_DEFS).',
    whyItMatters: 'Components read every contract token through a CSS variable; a missing one falls back to nothing and renders unstyled in that theme.',
  },
  {
    id: 'color.scale-not-monotonic', title: 'Colour scale lightness is not monotonic', category: 'color', severity: 'warning', enabled: true,
    params: { tolerance: 0.005 },
    description: 'Lightness does not decrease steadily from 50 to 950 in a family.',
    whyItMatters: 'Designers pick shades by number expecting a predictable light-to-dark order; an inversion makes hover and active states step the wrong way.',
  },
  {
    id: 'color.semantic-mapping', title: 'Suspicious purpose mapping', category: 'color', severity: 'warning', enabled: true, params: {},
    description: 'A purpose token maps to a value that contradicts its role (text lighter than the canvas in a light theme, a status colour from the wrong family).',
    whyItMatters: 'Purpose token names carry meaning; a status token that is not red, or body text that is lighter than the page, breaks what every component assumes.',
  },
  {
    id: 'color.contrast', title: 'Insufficient contrast', category: 'accessibility', severity: 'critical', enabled: true,
    params: { textMin: 4.5, uiMin: 3, uiSeverity: 'warning' },
    description: 'A purpose colour does not reach the WCAG floor against the token it is judged with (4.5:1 for text, 3:1 for UI boundaries).',
    whyItMatters: 'WCAG 1.4.3 and 1.4.11 are the legal baseline for most enterprise buyers; a failing pair ships to every screen that uses the token.',
  },
  {
    id: 'color.missing-interactive-state', title: 'Interactive state equals its base', category: 'color', severity: 'warning', enabled: true, params: {},
    description: 'A hover or active token resolves to the same colour as its resting state.',
    whyItMatters: 'Users rely on a visible change to know a control responds; identical states remove that feedback for every component using the token.',
  },
  {
    id: 'color.brand-unused', title: 'Primary family unused', category: 'color', severity: 'suggestion', enabled: true, params: {},
    description: 'No purpose token other than the focus ring maps to the primary colour family in a theme.',
    whyItMatters: 'The primary family exists to carry the brand through interactive elements; a theme that ignores it drifts from the brand.',
  },
]
