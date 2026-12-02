import { useCallback, useEffect, useState } from 'react'

export type RouteId =
  | 'generate' | 'overview' | 'colors' | 'typography' | 'spacing' | 'components' | 'playground' | 'themes' | 'guidelines'
  | 'accessibility' | 'intelligence'
  | 'handoff' | 'tokens' | 'css' | 'json' | 'tailwind' | 'code' | 'docs'
  | 'systems'
  | 'analyze-web' | 'analyze-image' | 'analysis' | 'analyses' | 'extracted'
  | 'cg-builder' | 'cg-library' | 'cg-templates' | 'cg-composition' | 'cg-export'
  | 'figma-overview' | 'figma-import' | 'figma-export' | 'figma-variables' | 'figma-components' | 'figma-sync' | 'figma-history' | 'figma-handoff'

export const ROUTE_IDS: RouteId[] = ['generate', 'overview', 'colors', 'typography', 'spacing', 'components', 'playground', 'themes', 'guidelines', 'accessibility', 'intelligence', 'handoff', 'tokens', 'css', 'json', 'tailwind', 'code', 'docs', 'systems', 'analyze-web', 'analyze-image', 'analysis', 'analyses', 'extracted', 'cg-builder', 'cg-library', 'cg-templates', 'cg-composition', 'cg-export', 'figma-overview', 'figma-import', 'figma-export', 'figma-variables', 'figma-components', 'figma-sync', 'figma-history', 'figma-handoff']

function parse(): RouteId {
  const h = window.location.hash.replace(/^#\/?/, '').split(/[?/]/)[0]
  return (ROUTE_IDS as string[]).includes(h) ? (h as RouteId) : 'generate'
}

/** The page body scrolls inside <main>, not the window, so reset that element on route change */
function scrollContentToTop() {
  document.getElementById('main')?.scrollTo({ top: 0 })
  window.scrollTo({ top: 0 })
}

export function useHashRoute() {
  const [route, setRoute] = useState<RouteId>(parse)
  useEffect(() => {
    let last = parse()
    const onChange = () => {
      const next = parse()
      if (next !== last) scrollContentToTop()
      last = next
      setRoute(next)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  const navigate = useCallback((id: RouteId) => {
    if (window.location.hash !== `#/${id}`) window.location.hash = `#/${id}`
    else scrollContentToTop()
  }, [])
  return { route, navigate }
}

export const routeHref = (id: RouteId) => `#/${id}`
