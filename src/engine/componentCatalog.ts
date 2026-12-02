/** Data-only view of the studio component registry for documentation and audits */
import { CATEGORIES, COMPONENTS } from '../components/ui-library/registry'
import { STATE_LABELS } from '../components/ui-library/types'

export interface CatalogEntry {
  id: string
  name: string
  category: string
  description: string
  variants: string[]
  sizes: string[]
  states: string[]
  tokens: string[]
}

export function componentCatalog(): CatalogEntry[] {
  return COMPONENTS.map((c) => {
    const opt = c.variantKey ? c.options.find((o) => o.key === c.variantKey) : undefined
    const variants = opt && (opt.type === 'select' || opt.type === 'segmented') ? opt.options.map((o) => o.label) : []
    return {
      id: c.id,
      name: c.name,
      category: CATEGORIES.find((k) => k.id === c.category)?.name ?? c.category,
      description: c.description,
      variants,
      sizes: c.sizes?.map((s) => s.label) ?? [],
      states: c.states.map((s) => STATE_LABELS[s]),
      tokens: Array.from(new Set(c.tokens.map((t) => t.token))),
    }
  })
}
