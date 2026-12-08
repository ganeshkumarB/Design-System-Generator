import type { CSSProperties } from 'react'
import type { DesignSystem, TypeStyle } from '../../types/designSystem'
import { lineHeightPx } from '../../engine/typeScale'

/** Inline CSS that draws a type style exactly as its tokens describe it */
export const textStyleCss = (ds: DesignSystem, s: TypeStyle): CSSProperties => ({
  fontFamily: ds.typography[s.font].stack,
  fontSize: s.fontSize,
  fontWeight: s.fontWeight,
  lineHeight: `${lineHeightPx(s)}px`,
  letterSpacing: `${s.letterSpacing}em`,
  textTransform: s.textTransform === 'uppercase' ? 'uppercase' : undefined,
  fontVariantNumeric: s.features?.includes('tnum') ? 'tabular-nums' : undefined,
})
