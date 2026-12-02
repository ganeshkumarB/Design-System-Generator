import { useMemo, type CSSProperties, type HTMLAttributes } from 'react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { cssVariables, getTheme } from '../../engine/resolve'
import { DENSITY_SCALE } from '../../engine/tokens'
import { useFontLoader } from '../../hooks/useFontLoader'
import { cx } from '../../utils/format'

export interface DsPreviewProps extends HTMLAttributes<HTMLDivElement> {
  ds: DesignSystem
  /** Override the theme; defaults to the system's active theme */
  theme?: Theme
  themeId?: string
  /** Render transparent so the parent decides the surface */
  bare?: boolean
}

/** Hook form for components that need the variables without a wrapper element */
export function useDsStyle(ds: DesignSystem, theme?: Theme): CSSProperties {
  const t = theme ?? getTheme(ds)
  return useMemo(() => {
    const vars = cssVariables(ds, t)
    const density = DENSITY_SCALE[ds.input.density]
    vars['--ds-control-h-sm'] = `${density.controlHeight.sm}px`
    vars['--ds-control-h-md'] = `${density.controlHeight.md}px`
    vars['--ds-control-h-lg'] = `${density.controlHeight.lg}px`
    vars['--ds-control-px'] = `${density.paddingX}px`
    vars['--ds-gap'] = `${density.gap}px`
    return vars as CSSProperties
  }, [ds, t])
}

/**
 * Scopes a generated design system onto a subtree as CSS custom properties.
 * Everything inside reads `var(--ds-*)`, so no preview colour is ever hard-coded.
 */
export function DsPreview({ ds, theme, themeId, bare, className, style, children, ...rest }: DsPreviewProps) {
  const resolved = theme ?? getTheme(ds, themeId)
  const vars = useDsStyle(ds, resolved)
  useFontLoader(ds.typography)
  return (
    <div
      data-ds-theme={resolved.mode}
      className={cx('ds-preview', bare && '!bg-transparent', className)}
      style={{ ...vars, ...style }}
      {...rest}
    >
      {children}
    </div>
  )
}
