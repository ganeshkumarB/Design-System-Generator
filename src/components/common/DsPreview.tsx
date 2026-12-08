import type { HTMLAttributes } from 'react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { getTheme } from '../../engine/resolve'
import { useFontLoader } from '../../hooks/useFontLoader'
import { useDsStyle, usePreviewTheme } from './previewTheme'
import { cx } from '../../utils/format'

export interface DsPreviewProps extends HTMLAttributes<HTMLDivElement> {
  ds: DesignSystem
  /** Override the theme; defaults to the system's active theme */
  theme?: Theme
  themeId?: string
  /** Render transparent so the parent decides the surface */
  bare?: boolean
  /** Show exactly this theme, for views where the user picked one; otherwise the preview follows the app's light or dark appearance */
  pinned?: boolean
}

/**
 * Scopes a generated design system onto a subtree as CSS custom properties.
 * Everything inside reads `var(--ds-*)`, so no preview colour is ever hard-coded.
 */
export function DsPreview({ ds, theme, themeId, bare, pinned, className, style, children, ...rest }: DsPreviewProps) {
  const resolved = usePreviewTheme(ds, theme ?? getTheme(ds, themeId), pinned)
  const vars = useDsStyle(ds, resolved, true)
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
