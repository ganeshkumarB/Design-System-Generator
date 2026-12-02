import { useEffect } from 'react'
import type { Typography } from '../types/designSystem'

const loaded = new Set<string>()

/** Inject a Google Fonts stylesheet for any curated family the system uses. Falls back silently offline. */
export function useFontLoader(typography: Typography) {
  const queries = [typography.heading, typography.body, typography.mono].map((f) => f.googleQuery).filter((q): q is string => !!q)
  const key = queries.join('|')
  useEffect(() => {
    for (const q of queries) {
      if (loaded.has(q)) continue
      loaded.add(q)
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = `https://fonts.googleapis.com/css2?family=${q}&display=swap`
      link.dataset.dsgFont = q
      document.head.appendChild(link)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}

export function preloadFont(googleQuery?: string) {
  if (!googleQuery || loaded.has(googleQuery)) return
  loaded.add(googleQuery)
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = `https://fonts.googleapis.com/css2?family=${googleQuery}&display=swap`
  document.head.appendChild(link)
}
