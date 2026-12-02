import type { DesignSystem, Theme } from '../../types/designSystem'
import { flattenTokens } from '../../engine/resolve'

/** The theme that becomes `:root` in the CSS export; it can never be excluded */
export function baseTheme(ds: DesignSystem): Theme {
  return ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]
}

/** Shallow copy of the system with only the chosen themes, always keeping the base theme */
export function withThemes(ds: DesignSystem, includeIds: ReadonlySet<string>): DesignSystem {
  const base = baseTheme(ds)
  const themes = ds.themes.filter((t) => t.id === base.id || includeIds.has(t.id))
  const activeThemeId = themes.some((t) => t.id === ds.activeThemeId) ? ds.activeThemeId : base.id
  return { ...ds, themes, activeThemeId }
}

/** Colour scales and shared tokens once, plus each theme's semantic mapping */
export function countTokens(ds: DesignSystem): number {
  if (!ds.themes.length) return 0
  const first = flattenTokens(ds, ds.themes[0]).length
  const rest = ds.themes.slice(1).reduce((n, t) => n + Object.keys(t.semantic).length, 0)
  return first + rest
}

/* Theme selection shared by the three export pages for the length of the session */
const KEY = 'dsg.export.includeThemes'

export function loadIncluded(ds: DesignSystem): Set<string> {
  try {
    const raw = sessionStorage.getItem(`${KEY}.${ds.id}`)
    if (raw) {
      const ids = (JSON.parse(raw) as string[]).filter((id) => ds.themes.some((t) => t.id === id))
      return new Set([baseTheme(ds).id, ...ids])
    }
  } catch { /* fall through */ }
  return new Set(ds.themes.map((t) => t.id))
}

export function saveIncluded(ds: DesignSystem, ids: ReadonlySet<string>) {
  try { sessionStorage.setItem(`${KEY}.${ds.id}`, JSON.stringify(Array.from(ids))) } catch { /* storage unavailable: selection just won't persist */ }
}
