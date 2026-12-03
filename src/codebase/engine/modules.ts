/**
 * Module detection from folder structure. Heuristic, documented and deterministic:
 *
 * 1. Source root: a workspace prefix (`packages/x`, `apps/x`, `libs/x`) if present, then everything up to
 *    and including the first `src` segment.
 * 2. Below the root, the first folder named `pages|routes|views|screens|app` (route markers) or
 *    `features|modules` (feature markers) makes each direct child folder or file its own module.
 *    Files directly inside `app`, and `index.*` files directly inside any marker, belong to the marker folder.
 *    Next.js route groups `(group)` are skipped.
 * 3. Otherwise, when the first folder below the root is named `components|ui|shared|common|lib|design-system|
 *    hooks|utils|…`, that folder is one `shared` module. A `components` folder nested inside another folder
 *    (`src/analyzer/components`) stays with that folder's module.
 * 4. Otherwise the first folder below the root is a module (kind `feature`, upgraded to `route` when routes
 *    are declared in it); files directly in the root form the `root` module.
 */
import type { ModuleKind } from '../types'
import { humanize } from './util'

const ROUTE_MARKERS = new Set(['pages', 'routes', 'views', 'screens', 'app'])
const FEATURE_MARKERS = new Set(['features', 'modules'])
const SHARED_MARKERS = new Set([
  'components', 'ui', 'shared', 'common', 'lib', 'libs', 'design-system', 'hooks', 'utils', 'helpers', 'layouts', 'icons', 'styles',
  'theme', 'types', 'constants', 'contexts', 'providers',
])
const WORKSPACE_DIRS = new Set(['packages', 'apps', 'libs'])

export interface ModuleRef { id: string; name: string; path: string; kind: ModuleKind; /** True when the kind came from rule 4 and may be upgraded */ fallback?: boolean }

export function moduleOf(filePath: string): ModuleRef {
  const ref = locate(filePath)
  const parts = filePath.split('/')
  // Inside a workspace, say which package the module belongs to
  if (parts.length > 2 && WORKSPACE_DIRS.has(parts[0]) && ref.kind !== 'root') ref.name = `${humanize(parts[1])} / ${ref.name}`
  return ref
}

function locate(filePath: string): ModuleRef {
  const parts = filePath.split('/')
  const dirs = parts.slice(0, -1)
  const file = parts[parts.length - 1]
  let rootLen = 0
  if (dirs.length >= 2 && WORKSPACE_DIRS.has(dirs[0])) rootLen = 2
  const srcAt = dirs.indexOf('src', rootLen)
  // `src` counts as the root only when no marker folder comes before it
  if (srcAt >= 0 && !dirs.slice(rootLen, srcAt).some((d) => ROUTE_MARKERS.has(d) || FEATURE_MARKERS.has(d) || SHARED_MARKERS.has(d))) rootLen = srcAt + 1
  const rootPath = dirs.slice(0, rootLen).join('/')
  const below = dirs.slice(rootLen)

  for (let i = 0; i < below.length; i++) {
    const seg = below[i]
    const route = ROUTE_MARKERS.has(seg)
    if (route || FEATURE_MARKERS.has(seg)) {
      const markerPath = [...dirs.slice(0, rootLen), ...below.slice(0, i + 1)].join('/')
      const kind: ModuleKind = route ? 'route' : 'feature'
      let j = i + 1
      while (j < below.length && /^\(.*\)$/.test(below[j])) j++
      if (j < below.length) {
        const path = [...dirs.slice(0, rootLen), ...below.slice(0, j + 1)].join('/')
        return { id: path, name: humanize(below[j]), path, kind }
      }
      const stem = file.replace(/(\.(test|spec|stories|story|module|page))*\.[^.]+$/i, '')
      if (seg === 'app' || /^(index|_app|_document|_error|layout|types|constants|utils|routes)$/i.test(stem) || stem.startsWith('_')) {
        return { id: markerPath, name: humanize(seg), path: markerPath, kind }
      }
      const path = `${markerPath}/${stem}`
      return { id: path, name: humanize(stem), path, kind }
    }
    if (i === 0 && SHARED_MARKERS.has(seg)) {
      const path = [...dirs.slice(0, rootLen), ...below.slice(0, i + 1)].join('/')
      return { id: path, name: humanize(seg), path, kind: 'shared' }
    }
  }
  if (below.length) {
    const path = [...dirs.slice(0, rootLen), below[0]].join('/')
    return { id: path, name: humanize(below[0]), path, kind: 'feature', fallback: true }
  }
  if (!rootPath) return { id: 'root', name: 'Project Root', path: '', kind: 'root' }
  const owner = dirs[rootLen - 1] === 'src' ? dirs[rootLen - 2] : dirs[rootLen - 1]
  return { id: rootPath, name: owner ? humanize(owner) : 'Root', path: rootPath, kind: 'root' }
}
