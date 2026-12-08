import { useEffect, useState } from 'react'
import type { FontChoice } from '../types/designSystem'

export type FontStatus = 'ready' | 'loading' | 'failed' | 'offline' | 'system'

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false

/**
 * Whether each web font has actually loaded in this browser. System stacks are always ready;
 * web fonts load through useFontLoader, and offline they cannot, so the fallback stack shows instead.
 */
export function useFontStatus(fonts: FontChoice[]): Record<string, FontStatus> {
  const key = fonts.map((f) => f.family).join('|')
  const [isOnline, setOnline] = useState(online)
  const [status, setStatus] = useState<Record<string, FontStatus>>({})

  useEffect(() => {
    const update = () => setOnline(online())
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])

  useEffect(() => {
    let cancelled = false
    const set = (family: string, s: FontStatus) => { if (!cancelled) setStatus((prev) => (prev[family] === s ? prev : { ...prev, [family]: s })) }
    for (const f of fonts) {
      if (!f.googleQuery) { set(f.family, 'system'); continue }
      if (!isOnline) { set(f.family, 'offline'); continue }
      const spec = `400 16px "${f.family}"`
      if (document.fonts?.check(spec)) { set(f.family, 'ready'); continue }
      set(f.family, 'loading')
      const timeout = new Promise<FontFace[]>((resolve) => window.setTimeout(() => resolve([]), 6000))
      Promise.race([document.fonts.load(spec), timeout])
        .then((faces) => set(f.family, faces.length > 0 || document.fonts.check(spec) ? 'ready' : 'failed'))
        .catch(() => set(f.family, 'failed'))
    }
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, isOnline])

  return status
}
