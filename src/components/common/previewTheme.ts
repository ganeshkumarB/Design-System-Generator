import { useMemo, type CSSProperties } from 'react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { cssVariables, getTheme } from '../../engine/resolve'
import { DENSITY_SCALE } from '../../engine/tokens'
import { resolvedAppearance, usePrefs } from '../../workspace/prefs'

/**
 * The system theme a preview shows. A preview follows the app: when the app is dark it uses the system's
 * dark theme, so no light panel sits in a dark interface. Pinned previews, and systems without a theme
 * of that mode, keep the theme asked for. Nothing is saved; the system's selected theme is unchanged.
 */
export function usePreviewTheme(ds: DesignSystem, theme?: Theme, pinned = false): Theme {
  const appearance = resolvedAppearance(usePrefs())
  const t = theme ?? getTheme(ds)
  if (pinned || t.mode === appearance) return t
  return ds.themes.find((x) => x.mode === appearance) ?? t
}

/** Hook form for components that need the variables without a wrapper element */
export function useDsStyle(ds: DesignSystem, theme?: Theme, pinned = false): CSSProperties {
  const t = usePreviewTheme(ds, theme, pinned)
  return useMemo(() => {
    const vars = cssVariables(ds, t)
    const density = DENSITY_SCALE[ds.input.density]
    const sizing = (id: string, fallback: number) => `${ds.sizing?.find((s) => s.id === id)?.value ?? fallback}px`
    vars['--ds-control-h-sm'] = sizing('control-sm', density.controlHeight.sm)
    vars['--ds-control-h-md'] = sizing('control-md', density.controlHeight.md)
    vars['--ds-control-h-lg'] = sizing('control-lg', density.controlHeight.lg)
    vars['--ds-control-px'] = sizing('control-padding-x', density.paddingX)
    vars['--ds-gap'] = sizing('control-gap', density.gap)
    return vars as CSSProperties
  }, [ds, t])
}
