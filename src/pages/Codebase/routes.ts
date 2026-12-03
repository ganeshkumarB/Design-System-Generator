import type { RouteId } from '../../hooks/useHashRoute'

/** Route ids of the Codebase pages. Cast through string so this compiles before and after the ids join `RouteId`. */
const route = (id: string) => id as RouteId
export const CB_ROUTE = {
  sources: route('cb-sources'),
  inventory: route('cb-inventory'),
  modules: route('cb-modules'),
  dependencies: route('cb-dependencies'),
  reports: route('cb-reports'),
  compare: route('cb-compare'),
}
