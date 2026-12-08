import type { RuleDef } from '../types/audit.types'

export const TOKEN_RULES: RuleDef[] = [
  {
    id: 'tokens.unused', title: 'Unused tokens', category: 'tokens', severity: 'warning', enabled: true,
    params: { primitiveSeverity: 'suggestion' },
    description: 'Tokens nothing in the component stylesheet, the component registry or another token reads. Colour shades, fonts, opacity, z-index, borders, breakpoints and layout are excluded because no visible consumer reads them.',
    whyItMatters: 'Unused purpose and component tokens are contract surface nobody honours; unused core values are a consolidation prompt, since product code the engine cannot see may still use them.',
  },
  {
    id: 'tokens.broken-reference', title: 'Broken token reference', category: 'tokens', severity: 'critical', enabled: true, params: {},
    description: 'A `{path}` or `family.shade` reference points at a token that does not exist.',
    whyItMatters: 'The alias resolves to nothing (or to the magenta fallback) in every export and preview.',
  },
  {
    id: 'tokens.duplicate-text-mapping', title: 'Text hierarchy collapses', category: 'tokens', severity: 'warning', enabled: true,
    params: { tokens: ['text.primary', 'text.secondary', 'text.tertiary', 'text.disabled'] },
    description: 'Two or more text hierarchy tokens resolve to the same colour in a theme.',
    whyItMatters: 'Primary, secondary and tertiary text exist to rank information; when they share a colour the ranking disappears.',
  },
  {
    id: 'tokens.naming', title: 'Inconsistent token naming', category: 'tokens', severity: 'suggestion', enabled: true,
    params: { pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*(?:\\.[a-z0-9]+(?:-[a-z0-9]+)*)+$' },
    description: 'A custom or component token name is not lower-case, kebab-case, dot-separated.',
    whyItMatters: 'Names become CSS variables and export keys; mixed casing produces two spellings of one token downstream.',
  },
  {
    id: 'tokens.hardcoded-value', title: 'Literal value where a token exists', category: 'tokens', severity: 'warning', enabled: true, params: {},
    description: 'A purpose, component or custom token stores a literal that is identical to an existing core value.',
    whyItMatters: 'The literal will not follow the core value when it changes; referencing it keeps the system to one source of truth.',
  },
]
