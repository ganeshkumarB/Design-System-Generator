import type { RuleDef } from '../types/audit.types'

export const COMPONENT_RULES: RuleDef[] = [
  {
    id: 'component.hardcoded-color', title: 'Hard-coded colour in component CSS', category: 'components', severity: 'warning', enabled: true, params: {},
    description: 'A `.ds-*` rule in the component stylesheet uses a colour literal instead of a semantic token.',
    whyItMatters: 'Literals ignore themes: the same white reads fine on a violet fill in light mode and disappears when a theme changes the fill.',
  },
  {
    id: 'component.missing-variants', title: 'Component without variants', category: 'components', severity: 'warning', enabled: true,
    params: { categoriesWithVariants: ['buttons'], idsWithVariants: ['badge', 'alert', 'card'] },
    description: 'A component in a category that normally offers variants declares no variant key.',
    whyItMatters: 'Without variants teams fork the component to get emphasis levels, and the forks drift.',
  },
  {
    id: 'component.missing-states', title: 'Missing disabled or focus state', category: 'components', severity: 'critical', enabled: true,
    params: { interactiveCategories: ['buttons', 'inputs', 'navigation'], required: ['disabled', 'focus'], disabledExempt: ['breadcrumb'] },
    description: 'An interactive component does not declare a disabled or focus state.',
    whyItMatters: 'Focus is how keyboard users see where they are (WCAG 2.4.7); disabled tells them why nothing happens. A breadcrumb is exempt from disabled because a link trail has no inactive form.',
  },
  {
    id: 'component.inconsistent-sizes', title: 'Non-standard size names', category: 'components', severity: 'warning', enabled: true,
    params: { allowedSizes: ['sm', 'md', 'lg'] },
    description: 'A component declares sizes outside the sm/md/lg vocabulary.',
    whyItMatters: 'One size vocabulary lets a size prop mean the same thing across components.',
  },
  {
    id: 'component.inconsistent-input-heights', title: 'Inputs disagree on control height', category: 'components', severity: 'warning', enabled: true, params: {},
    description: 'Input components reference different `control.h.*` heights.',
    whyItMatters: 'Inputs and buttons sit side by side in forms; mismatched heights misalign every toolbar and filter row.',
  },
  {
    id: 'component.focus-ring-undeclared', title: 'Focus ring not declared', category: 'components', severity: 'warning', enabled: true,
    params: { interactiveCategories: ['buttons', 'inputs', 'navigation'] },
    description: 'An interactive component does not list `focus.ring` among the tokens it reads.',
    whyItMatters: 'Accessibility attributes cannot be read from data, so the declared focus token is the engine\'s proxy for a visible focus indicator.',
  },
  {
    id: 'component.broken-token', title: 'Component reads a token that does not exist', category: 'components', severity: 'critical', enabled: true, params: {},
    description: 'A component declares a token path the system does not define.',
    whyItMatters: 'The component renders with a missing variable in every theme.',
  },
]
