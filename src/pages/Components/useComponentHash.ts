import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_COMPONENT_ID, findComponent } from '../../components/ui-library'

function readParam(): string | null {
  const h = window.location.hash
  const q = h.indexOf('?')
  return q < 0 ? null : new URLSearchParams(h.slice(q + 1)).get('c')
}

function writeParam(route: string, id: string) {
  const base = window.location.hash.split('?')[0] || `#/${route}`
  // Never touch another page's URL: this hook can still be mounted for a moment while the app navigates away
  if (base !== `#/${route}`) return
  const next = `${base}?c=${encodeURIComponent(id)}`
  if (window.location.hash !== next) history.replaceState(null, '', next)
}

/**
 * Keeps the selected component in the hash query (`#/components?c=primary-button`)
 * so links are shareable. Only the part after `?` is touched; the router owns the path.
 * `fallback` wins over the default when the hash carries no component (e.g. a remembered choice).
 */
export function useComponentHash(route: 'components' | 'playground' = 'components', fallback?: string | null) {
  const [selected, setSelected] = useState(() => findComponent(readParam())?.id ?? findComponent(fallback)?.id ?? DEFAULT_COMPONENT_ID)

  const selectedRef = useRef(selected)
  selectedRef.current = selected

  useEffect(() => { writeParam(route, selected) }, [route, selected])

  useEffect(() => {
    const onHash = () => {
      const id = findComponent(readParam())?.id
      if (id) setSelected(id)
      // The sidebar re-navigates to a bare `#/<route>`; restore the query so the link stays shareable
      else if (window.location.hash.startsWith(`#/${route}`)) writeParam(route, selectedRef.current)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [route])

  const select = useCallback((id: string) => { if (findComponent(id)) setSelected(id) }, [])
  return { selected, select }
}
