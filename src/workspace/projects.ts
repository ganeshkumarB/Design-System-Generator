/** Project-level facts and list operations shared by Home, project settings and search */
import type { DesignSystem, ProjectStatus } from '../types/designSystem'
import { CATEGORIES, STYLES } from '../engine/options'
import { countTokens } from '../pages/Export/exportHelpers'
import type { ProjectSort } from './prefs'

export const isArchived = (ds: DesignSystem) => !!ds.meta?.archivedAt

export type StatusId = ProjectStatus | 'archived'

export const STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'in-review', label: 'In review' },
  { value: 'published', label: 'Published' },
]

/** Archived wins over the status the user set, because an archived project is out of circulation whatever its state was */
export function projectStatus(ds: DesignSystem): { id: StatusId; label: string; tone: 'neutral' | 'info' | 'success' | 'warning' } {
  if (isArchived(ds)) return { id: 'archived', label: 'Archived', tone: 'warning' }
  const status = ds.meta?.status ?? 'draft'
  if (status === 'published') return { id: status, label: 'Published', tone: 'success' }
  if (status === 'in-review') return { id: status, label: 'In review', tone: 'info' }
  return { id: 'draft', label: 'Draft', tone: 'neutral' }
}

export const categoryName = (ds: DesignSystem) => CATEGORIES.find((c) => c.id === ds.input.category)?.name ?? 'Product'
export const styleName = (ds: DesignSystem) => STYLES.find((s) => s.id === ds.input.style)?.name ?? ''
export const primaryOf = (ds: DesignSystem) => ds.colors.find((c) => c.role === 'primary')?.base ?? ds.input.primaryColor
export const openedAt = (ds: DesignSystem) => ds.meta?.lastOpenedAt ?? ds.updatedAt

/** Counting tokens walks the whole system, so the result is remembered until the system changes */
const tokenCache = new Map<string, { stamp: string; count: number }>()
export function tokenCount(ds: DesignSystem): number {
  const stamp = `${ds.updatedAt}:${ds.themes.length}`
  const hit = tokenCache.get(ds.id)
  if (hit && hit.stamp === stamp) return hit.count
  // Same rule as the export pages and Systems: shared tokens once, plus each further theme's semantic mapping
  const count = countTokens(ds)
  tokenCache.set(ds.id, { stamp, count })
  return count
}

export function themeSummary(ds: DesignSystem): string {
  const names = ds.themes.map((t) => t.name)
  return names.length <= 3 ? names.join(', ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`
}

export function sortProjects(list: DesignSystem[], sort: ProjectSort): DesignSystem[] {
  const by: Record<ProjectSort, (a: DesignSystem, b: DesignSystem) => number> = {
    opened: (a, b) => openedAt(b).localeCompare(openedAt(a)),
    modified: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    created: (a, b) => b.createdAt.localeCompare(a.createdAt),
    name: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  }
  // Favourites lead in every order; that is what marking one is for
  return [...list].sort((a, b) => Number(!!b.meta?.favorite) - Number(!!a.meta?.favorite) || by[sort](a, b))
}

export type ProjectScope = 'open' | 'favorites' | 'archived'

export interface ProjectFilter { query: string; scope: ProjectScope; status: ProjectStatus | 'any' }

export function filterProjects(list: DesignSystem[], f: ProjectFilter): DesignSystem[] {
  const terms = f.query.toLowerCase().split(/\s+/).filter(Boolean)
  return list.filter((ds) => {
    if (f.scope === 'archived' ? !isArchived(ds) : isArchived(ds)) return false
    if (f.scope === 'favorites' && !ds.meta?.favorite) return false
    if (f.status !== 'any' && f.scope !== 'archived' && (ds.meta?.status ?? 'draft') !== f.status) return false
    if (!terms.length) return true
    const hay = `${ds.name} ${ds.description} ${categoryName(ds)} ${styleName(ds)} ${ds.input.primaryColor}`.toLowerCase()
    return terms.every((t) => hay.includes(t))
  })
}

/** Semantic version in the form the project settings accept: 1.0.0, optionally with a pre-release tag */
export const isSemver = (v: string) => /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(v.trim())
