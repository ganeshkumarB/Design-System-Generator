import { useCallback, useEffect, useRef, useState } from 'react'
import { prefsStore } from '../workspace/prefs'
import { readText, writeText } from '../workspace/storage'

export type RouteId =
  | 'home' | 'templates' | 'activity'
  | 'generate' | 'overview' | 'colors' | 'typography' | 'spacing' | 'components' | 'playground' | 'themes' | 'guidelines'
  | 'accessibility' | 'intelligence'
  | 'handoff' | 'tokens' | 'css' | 'json' | 'tailwind' | 'code' | 'docs'
  | 'systems' | 'project' | 'settings'
  | 'analyze-web' | 'analyze-image' | 'analysis' | 'analyses' | 'extracted'
  | 'cg-gallery' | 'cg-builder' | 'cg-library' | 'cg-composition' | 'cg-export' | 'code-studio'
  | 'figma-overview' | 'figma-import' | 'figma-export' | 'figma-variables' | 'figma-components' | 'figma-sync' | 'figma-history' | 'figma-handoff'
  | 'cb-sources' | 'cb-inventory' | 'cb-modules' | 'cb-dependencies' | 'cb-reports' | 'cb-compare' | 'cb-intelligence'
  | 'gv-health' | 'gv-drift' | 'gv-tokens' | 'gv-consolidate' | 'gv-duplicates' | 'gv-impact' | 'gv-rules' | 'gv-versions' | 'gv-changes' | 'gv-reports'
  | 'copilot'

export const ROUTE_IDS: RouteId[] = ['home', 'templates', 'activity', 'generate', 'overview', 'colors', 'typography', 'spacing', 'components', 'playground', 'themes', 'guidelines', 'accessibility', 'intelligence', 'handoff', 'tokens', 'css', 'json', 'tailwind', 'code', 'docs', 'systems', 'project', 'settings', 'analyze-web', 'analyze-image', 'analysis', 'analyses', 'extracted', 'cg-builder', 'cg-library', 'cg-composition', 'cg-export', 'figma-overview', 'figma-import', 'figma-export', 'figma-variables', 'figma-components', 'figma-sync', 'figma-history', 'figma-handoff', 'cg-gallery', 'cb-sources', 'cb-inventory', 'cb-modules', 'cb-dependencies', 'cb-reports', 'cb-compare', 'cb-intelligence', 'gv-health', 'gv-drift', 'gv-tokens', 'gv-consolidate', 'gv-duplicates', 'gv-impact', 'gv-rules', 'gv-versions', 'gv-changes', 'gv-reports', 'copilot', 'code-studio']

const LAST_ROUTE_KEY = 'dsg.lastRoute'
const isRoute = (v: string | null): v is RouteId => !!v && (ROUTE_IDS as string[]).includes(v)

/** Where the app opens when the URL names no page: the landing preference from Settings */
export function landingRoute(): RouteId {
  const landing = prefsStore.get().general.landing
  if (landing !== 'last') return landing
  const last = readText(LAST_ROUTE_KEY)
  // Result pages need an id in the URL, so they are not somewhere to land
  return isRoute(last) && last !== 'analysis' ? last : 'home'
}

function parse(): RouteId {
  const h = window.location.hash.replace(/^#\/?/, '').split(/[?/]/)[0]
  // Component Templates was removed; the builder's side panel lists the same templates
  if (h === 'cg-templates') return 'cg-builder'
  return isRoute(h) ? h : landingRoute()
}

/** The page body scrolls inside <main>, not the window, so reset that element on route change */
function scrollContentToTop() {
  document.getElementById('main')?.scrollTo({ top: 0 })
  window.scrollTo({ top: 0 })
}

export function useHashRoute() {
  const [route, setRoute] = useState<RouteId>(parse)
  /** Bumped by `go` so a deep link to the page already on screen remounts it and its one-shot parameters are read */
  const [visit, setVisit] = useState(0)
  const pendingVisit = useRef(false)
  useEffect(() => {
    let last = parse()
    const onChange = () => {
      const next = parse()
      if (next !== last) scrollContentToTop()
      last = next
      setRoute(next)
      // The remount for a deep link happens together with the route change. Bumping it earlier would remount the
      // page being left, and that page would write its own query parameters over the link being followed.
      if (pendingVisit.current) { pendingVisit.current = false; setVisit((v) => v + 1) }
      writeText(LAST_ROUTE_KEY, next)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  const navigate = useCallback((id: RouteId) => {
    if (window.location.hash !== `#/${id}`) window.location.hash = `#/${id}`
    else scrollContentToTop()
  }, [])
  /** Follow a full hash link such as `#/tokens?t=color.primary.500` */
  const go = useCallback((href: string) => {
    const target = href.startsWith('#') ? href : `#/${href}`
    if (window.location.hash !== target) { pendingVisit.current = true; window.location.hash = target }
    else setVisit((v) => v + 1)
    scrollContentToTop()
  }, [])
  return { route, navigate, go, visit }
}

export const routeHref = (id: RouteId) => `#/${id}`
