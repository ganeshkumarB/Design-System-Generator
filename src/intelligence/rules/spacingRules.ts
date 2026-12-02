import type { RuleDef } from '../types/audit.types'

/** Spacing, radius and elevation scale rules */
export const SPACING_RULES: RuleDef[] = [
  {
    id: 'spacing.off-grid', title: 'Spacing off the grid', category: 'spacing', severity: 'warning', enabled: true,
    params: { gridPx: 4 },
    description: 'A spacing value is not a multiple of the base grid.',
    whyItMatters: 'Off-grid values create half-pixel misalignments between components laid out with the rest of the scale.',
  },
  {
    id: 'spacing.duplicate', title: 'Duplicate spacing values', category: 'spacing', severity: 'warning', enabled: true, params: {},
    description: 'Two spacing tokens have the same value.',
    whyItMatters: 'Duplicates split usage between names and make the scale look richer than it is.',
  },
  {
    id: 'spacing.unused', title: 'Unused spacing tokens', category: 'spacing', severity: 'suggestion', enabled: true, params: {},
    description: 'Spacing tokens no component stylesheet rule or component token reads.',
    whyItMatters: 'Product code the engine cannot see may use them, so this is a consolidation prompt rather than a defect; a twelve-step scale is rarely all needed.',
  },
  {
    id: 'spacing.arbitrary-value', title: 'Arbitrary spacing value', category: 'spacing', severity: 'warning', enabled: true, params: {},
    description: 'A value breaks the otherwise consistent progression of the scale; removing it restores the progression.',
    whyItMatters: 'A one-off step is usually a component-specific fix promoted into the system; it invites more exceptions.',
  },
  {
    id: 'spacing.inconsistent-progression', title: 'Inconsistent spacing progression', category: 'spacing', severity: 'warning', enabled: true, params: {},
    description: 'Step sizes shrink and grow along the scale with no single value responsible.',
    whyItMatters: 'A scale whose steps are not monotonic is hard to reason about; designers cannot predict the next size.',
  },
  {
    id: 'spacing.missing-scale', title: 'Spacing scale too small', category: 'spacing', severity: 'warning', enabled: true,
    params: { minSteps: 6 },
    description: 'Fewer spacing steps than the minimum a layout system needs.',
    whyItMatters: 'With too few steps, teams hard-code the gaps the scale lacks.',
  },
  {
    id: 'radius.duplicate', title: 'Duplicate radius values', category: 'radius-elevation', severity: 'warning', enabled: true, params: {},
    description: 'Two radius tokens have the same value.',
    whyItMatters: 'Two names for one radius makes component tokens ambiguous and the scale harder to learn.',
  },
  {
    id: 'radius.excessive-variation', title: 'Too many radius values', category: 'radius-elevation', severity: 'suggestion', enabled: true,
    params: { maxDistinct: 7, pillValue: 9999 },
    description: 'More distinct non-pill radii than the limit.',
    whyItMatters: 'Radius is one of the strongest shape cues; more than a handful of values reads as inconsistent.',
  },
  {
    id: 'shadow.not-increasing', title: 'Elevation does not increase', category: 'radius-elevation', severity: 'warning', enabled: true, params: {},
    description: 'A shadow token is not larger (blur or y-offset) than the one before it in the ramp.',
    whyItMatters: 'Elevation communicates layering; a ramp that does not grow makes a raised card look the same as a dialog.',
  },
  {
    id: 'shadow.missing-hierarchy', title: 'Elevation hierarchy too shallow', category: 'radius-elevation', severity: 'warning', enabled: true,
    params: { minLevels: 3 },
    description: 'Fewer shadow levels than needed to separate resting, raised and overlay surfaces.',
    whyItMatters: 'Cards, menus and dialogs need distinct elevations or they collapse into one visual layer.',
  },
]
