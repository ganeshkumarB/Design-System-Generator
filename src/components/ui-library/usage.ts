import { COMPONENTS } from './registry'
import type { TokenUsage } from './types'

/** `TokenUsage.token` → token-index path (`interactive.primary` → `color.interactive.primary`, `control.h.md` → `sizing.control-md`) */
export function usagePath(u: TokenUsage): string {
  if (u.kind === 'color') return `color.${u.token}`
  const m = /^control\.h\.(sm|md|lg)$/.exec(u.token)
  if (m) return `sizing.control-${m[1]}`
  return u.token
}

export interface UsingComponent { id: string; name: string }

/** Token path → studio components that read it */
export function componentUsageMap(): Map<string, UsingComponent[]> {
  const map = new Map<string, UsingComponent[]>()
  for (const def of COMPONENTS) {
    const seen = new Set<string>()
    for (const u of def.tokens) {
      const p = usagePath(u)
      if (seen.has(p)) continue
      seen.add(p)
      const list = map.get(p) ?? []
      list.push({ id: def.id, name: def.name })
      map.set(p, list)
    }
  }
  return map
}
