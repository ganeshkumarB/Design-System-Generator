import { useCallback, useEffect, useState } from 'react'

function read(key: string): string | null {
  const h = window.location.hash
  const q = h.indexOf('?')
  return q < 0 ? null : new URLSearchParams(h.slice(q + 1)).get(key)
}

function write(route: string, key: string, value: string | null) {
  const h = window.location.hash
  const q = h.indexOf('?')
  const base = (q < 0 ? h : h.slice(0, q)) || `#/${route}`
  const params = new URLSearchParams(q < 0 ? '' : h.slice(q + 1))
  if (value === null) params.delete(key); else params.set(key, value)
  const qs = params.toString()
  const next = qs ? `${base}?${qs}` : base
  if (window.location.hash !== next) history.replaceState(null, '', next)
}

/** A string kept in the hash query (`#/route?key=value`) so views are linkable; the router owns the path */
export function useQueryParam<T extends string>(route: string, key: string, fallback: T, valid?: readonly T[]): [T, (v: T) => void] {
  const coerce = useCallback((v: string | null): T => (v && (!valid || (valid as readonly string[]).includes(v)) ? (v as T) : fallback), [fallback, valid])
  const [value, setValue] = useState<T>(() => coerce(read(key)))
  useEffect(() => { write(route, key, value === fallback ? null : value) }, [route, key, value, fallback])
  useEffect(() => {
    const onHash = () => { if (window.location.hash.startsWith(`#/${route}`)) setValue(coerce(read(key))) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [route, key, coerce])
  return [value, setValue]
}

/** One-shot read of a hash query parameter (for deep links that should not stick) */
export function readQueryParamOnce(key: string): string | null {
  const v = read(key)
  if (v !== null) {
    const h = window.location.hash
    const q = h.indexOf('?')
    const params = new URLSearchParams(h.slice(q + 1))
    params.delete(key)
    const qs = params.toString()
    history.replaceState(null, '', qs ? `${h.slice(0, q)}?${qs}` : h.slice(0, q))
  }
  return v
}
