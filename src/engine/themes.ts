import { SHADE_KEYS, type AccessibilityTarget, type ColorFamily, type DesignStyle, type SemanticGroup, type ShadeKey, type Theme } from '../types/designSystem'
import { contrastRatio, firstShadeMeeting } from './color'

export interface SemanticTokenDef {
  name: string
  group: SemanticGroup
  description: string
}

/** Scalable `group.role[-modifier]` naming. The list is the contract for themes, previews and exports. */
export const SEMANTIC_TOKEN_DEFS: SemanticTokenDef[] = [
  { name: 'text.primary', group: 'text', description: 'Default text: headings, body copy, values' },
  { name: 'text.secondary', group: 'text', description: 'Supporting copy, descriptions, table headers' },
  { name: 'text.tertiary', group: 'text', description: 'Hints, metadata, placeholders' },
  { name: 'text.disabled', group: 'text', description: 'Text inside disabled controls' },
  { name: 'text.inverse', group: 'text', description: 'Text on inverse backgrounds and tooltips' },
  { name: 'text.link', group: 'text', description: 'Inline links and text buttons' },
  { name: 'text.on-primary', group: 'text', description: 'Text and icons on primary interactive fills' },
  { name: 'text.on-error', group: 'text', description: 'Text and icons on destructive fills' },
  { name: 'text.success', group: 'text', description: 'Positive status text' },
  { name: 'text.warning', group: 'text', description: 'Cautionary status text' },
  { name: 'text.error', group: 'text', description: 'Error and validation text' },
  { name: 'text.info', group: 'text', description: 'Informational status text' },

  { name: 'background.canvas', group: 'background', description: 'Page background' },
  { name: 'background.subtle', group: 'background', description: 'Section and sidebar backgrounds' },
  { name: 'background.muted', group: 'background', description: 'Hover rows, wells, striped tables' },
  { name: 'background.inverse', group: 'background', description: 'Tooltips, dark panels' },
  { name: 'background.brand', group: 'background', description: 'Tinted brand surfaces, selected states' },

  { name: 'surface.default', group: 'surface', description: 'Cards and panels on the canvas' },
  { name: 'surface.raised', group: 'surface', description: 'Popovers, menus, raised cards' },
  { name: 'surface.overlay', group: 'surface', description: 'Dialogs and modals' },
  { name: 'surface.sunken', group: 'surface', description: 'Inset areas such as code blocks and inputs on cards' },

  { name: 'border.subtle', group: 'border', description: 'Dividers inside components' },
  { name: 'border.default', group: 'border', description: 'Card edges, input borders' },
  { name: 'border.strong', group: 'border', description: 'Hovered inputs, emphasised separators' },
  { name: 'border.inverse', group: 'border', description: 'Borders on inverse backgrounds' },

  { name: 'interactive.primary', group: 'interactive', description: 'Primary buttons, active toggles, selected tabs' },
  { name: 'interactive.primary-hover', group: 'interactive', description: 'Primary hover fill' },
  { name: 'interactive.primary-active', group: 'interactive', description: 'Primary pressed fill' },
  { name: 'interactive.primary-subtle', group: 'interactive', description: 'Tinted fill for secondary emphasis and selection' },
  { name: 'interactive.primary-subtle-hover', group: 'interactive', description: 'Hover state for tinted fills' },
  { name: 'interactive.secondary', group: 'interactive', description: 'Secondary accent (charts, highlights, badges)' },
  { name: 'interactive.secondary-hover', group: 'interactive', description: 'Secondary accent hover' },
  { name: 'interactive.neutral', group: 'interactive', description: 'Neutral control fill (secondary buttons, chips)' },
  { name: 'interactive.neutral-hover', group: 'interactive', description: 'Neutral control hover' },

  { name: 'feedback.success', group: 'feedback', description: 'Success icon and progress fill' },
  { name: 'feedback.success-bg', group: 'feedback', description: 'Success alert and badge background' },
  { name: 'feedback.success-border', group: 'feedback', description: 'Success alert border' },
  { name: 'feedback.warning', group: 'feedback', description: 'Warning icon fill' },
  { name: 'feedback.warning-bg', group: 'feedback', description: 'Warning alert and badge background' },
  { name: 'feedback.warning-border', group: 'feedback', description: 'Warning alert border' },
  { name: 'feedback.error', group: 'feedback', description: 'Error icon, destructive button fill, invalid input border' },
  { name: 'feedback.error-hover', group: 'feedback', description: 'Destructive hover fill' },
  { name: 'feedback.error-bg', group: 'feedback', description: 'Error alert and badge background' },
  { name: 'feedback.error-border', group: 'feedback', description: 'Error alert border' },
  { name: 'feedback.info', group: 'feedback', description: 'Info icon fill' },
  { name: 'feedback.info-bg', group: 'feedback', description: 'Info alert and badge background' },
  { name: 'feedback.info-border', group: 'feedback', description: 'Info alert border' },

  { name: 'focus.ring', group: 'focus', description: 'Keyboard focus ring' },
  { name: 'focus.ring-offset', group: 'focus', description: 'Gap colour between the ring and the control' },

  { name: 'disabled.bg', group: 'disabled', description: 'Disabled control fill' },
  { name: 'disabled.text', group: 'disabled', description: 'Disabled control text and icons' },
  { name: 'disabled.border', group: 'disabled', description: 'Disabled control border' },
]

export const SEMANTIC_GROUPS: { id: SemanticGroup; name: string }[] = [
  { id: 'text', name: 'Text' },
  { id: 'background', name: 'Background' },
  { id: 'surface', name: 'Surface' },
  { id: 'border', name: 'Border' },
  { id: 'interactive', name: 'Interactive' },
  { id: 'feedback', name: 'Feedback' },
  { id: 'focus', name: 'Focus' },
  { id: 'disabled', name: 'Disabled' },
]

export function shadeStep(key: ShadeKey, offset: number): ShadeKey {
  const i = SHADE_KEYS.indexOf(key)
  return SHADE_KEYS[Math.min(SHADE_KEYS.length - 1, Math.max(0, i + offset))]
}

function familyByRole(colors: ColorFamily[], role: ColorFamily['role']): ColorFamily {
  const f = colors.find((c) => c.role === role)
  if (!f) throw new Error(`Design system is missing the ${role} colour family`)
  return f
}

/**
 * Choose the shade used for primary fills so that the label on it reaches the
 * requested contrast. Prefers the brand's own seed shade; falls back to the
 * lightest shade that works with white text.
 */
function pickFillShade(family: ColorFamily, darkText: string, min: number): { shade: ShadeKey; onFill: string } {
  const seed = (SHADE_KEYS.find((k) => family.scale[k] === family.base) ?? '600') as ShadeKey
  if (contrastRatio(family.scale[seed], '#ffffff') >= min) return { shade: seed, onFill: '#ffffff' }
  if (contrastRatio(family.scale[seed], darkText) >= min) return { shade: seed, onFill: darkText }
  return { shade: firstShadeMeeting(family.scale, '#ffffff', min, 'light'), onFill: '#ffffff' }
}

/**
 * How each style treats surfaces. This is what makes styles read differently at a glance:
 * minimal is flat white, corporate sets white panels on grey, playful tints the canvas with
 * the brand, bold strengthens lines and selection, editorial keeps paper-white with firm rules.
 * Values are `family.shade` references; `white` is #ffffff. Modern is the baseline.
 */
interface SurfaceRecipe { canvas: string; subtle: string; tint: ShadeKey; borderSubtle: ShadeKey; borderDefault: ShadeKey; textSecondary?: ShadeKey }
const LIGHT_SURFACES: Record<DesignStyle, SurfaceRecipe> = {
  minimal: { canvas: 'white', subtle: 'neutral.50', tint: '50', borderSubtle: '200', borderDefault: '200' },
  corporate: { canvas: 'neutral.100', subtle: 'white', tint: '50', borderSubtle: '200', borderDefault: '300' },
  modern: { canvas: 'neutral.50', subtle: 'neutral.100', tint: '50', borderSubtle: '200', borderDefault: '300' },
  bold: { canvas: 'neutral.50', subtle: 'neutral.100', tint: '100', borderSubtle: '300', borderDefault: '400', textSecondary: '700' },
  playful: { canvas: 'primary.50', subtle: 'primary.50', tint: '100', borderSubtle: '100', borderDefault: '200' },
  editorial: { canvas: 'white', subtle: 'white', tint: '50', borderSubtle: '200', borderDefault: '400', textSecondary: '700' },
}

export function generateTheme(mode: 'light' | 'dark', colors: ColorFamily[], accessibility: AccessibilityTarget, style: DesignStyle = 'modern'): Theme {
  const primary = familyByRole(colors, 'primary')
  const secondary = familyByRole(colors, 'secondary')
  const neutral = familyByRole(colors, 'neutral')
  const success = familyByRole(colors, 'success')
  const warning = familyByRole(colors, 'warning')
  const error = familyByRole(colors, 'error')
  const info = familyByRole(colors, 'info')
  const minText = accessibility === 'aaa' ? 7 : 4.5
  const ref = (f: ColorFamily, k: ShadeKey) => `${f.id}.${k}`

  if (mode === 'light') {
    const look = LIGHT_SURFACES[style]
    const surfaceRef = (r: string) => (r === 'white' ? '#ffffff' : r)
    const surfaceHex = (r: string) => (r === 'white' ? '#ffffff' : familyByRole(colors, r.split('.')[0] as ColorFamily['role']).scale[r.split('.')[1] as ShadeKey])
    const canvas = surfaceHex(look.canvas)
    const tintHover = shadeStep(look.tint, 1)
    // Secondary and tertiary text must pass on every surface the style uses, so a tinted or grey canvas darkens them
    const backgrounds = [canvas, surfaceHex(look.subtle), '#ffffff']
    const textShade = (from: ShadeKey): ShadeKey => {
      for (let i = SHADE_KEYS.indexOf(from); i < SHADE_KEYS.length; i++) {
        const k = SHADE_KEYS[i]
        if (backgrounds.every((bg) => contrastRatio(neutral.scale[k], bg) >= minText)) return k
      }
      return '900'
    }
    const fill = pickFillShade(primary, neutral.scale['950'], minText)
    const errorFill = pickFillShade(error, neutral.scale['950'], minText)
    // Links also sit on the tinted selection fill and its hover state, so the shade has to clear the darker of the two
    const linkOnCanvas = firstShadeMeeting(primary.scale, canvas, minText, 'light')
    const linkOnTint = firstShadeMeeting(primary.scale, primary.scale[tintHover], minText, 'light')
    const link = Number(linkOnTint) > Number(linkOnCanvas) ? linkOnTint : linkOnCanvas
    const statusText = (f: ColorFamily) => firstShadeMeeting(f.scale, f.scale['50'], minText, 'light')
    const semantic: Record<string, string> = {
      'text.primary': ref(neutral, '900'),
      'text.secondary': ref(neutral, textShade(accessibility === 'aaa' ? '700' : look.textSecondary ?? '600')),
      'text.tertiary': ref(neutral, textShade(accessibility === 'aaa' ? '600' : '500')),
      'text.disabled': ref(neutral, '400'),
      'text.inverse': ref(neutral, '50'),
      'text.link': ref(primary, link),
      'text.on-primary': fill.onFill === '#ffffff' ? '#ffffff' : ref(neutral, '950'),
      'text.on-error': errorFill.onFill === '#ffffff' ? '#ffffff' : ref(neutral, '950'),
      'text.success': ref(success, statusText(success)),
      'text.warning': ref(warning, statusText(warning)),
      'text.error': ref(error, statusText(error)),
      'text.info': ref(info, statusText(info)),
      'background.canvas': surfaceRef(look.canvas),
      'background.subtle': surfaceRef(look.subtle),
      'background.muted': ref(neutral, '200'),
      'background.inverse': ref(neutral, '900'),
      'background.brand': ref(primary, '50'),
      'surface.default': '#ffffff',
      'surface.raised': '#ffffff',
      'surface.overlay': '#ffffff',
      'surface.sunken': ref(neutral, '100'),
      'border.subtle': ref(neutral, look.borderSubtle),
      'border.default': ref(neutral, look.borderDefault),
      'border.strong': ref(neutral, '500'),
      'border.inverse': ref(neutral, '700'),
      'interactive.primary': ref(primary, fill.shade),
      // Hover and pressed move away from the label: darker under a white label, lighter under a dark one
      'interactive.primary-hover': ref(primary, shadeStep(fill.shade, fill.onFill === '#ffffff' ? 1 : -1)),
      'interactive.primary-active': ref(primary, shadeStep(fill.shade, fill.onFill === '#ffffff' ? 2 : -2)),
      'interactive.primary-subtle': ref(primary, look.tint),
      'interactive.primary-subtle-hover': ref(primary, tintHover),
      'interactive.secondary': ref(secondary, '600'),
      'interactive.secondary-hover': ref(secondary, '700'),
      'interactive.neutral': ref(neutral, '100'),
      'interactive.neutral-hover': ref(neutral, '200'),
      'feedback.success': ref(success, '600'),
      'feedback.success-bg': ref(success, '50'),
      'feedback.success-border': ref(success, '200'),
      'feedback.warning': ref(warning, '500'),
      'feedback.warning-bg': ref(warning, '50'),
      'feedback.warning-border': ref(warning, '200'),
      'feedback.error': ref(error, errorFill.shade),
      'feedback.error-hover': ref(error, shadeStep(errorFill.shade, errorFill.onFill === '#ffffff' ? 1 : -1)),
      'feedback.error-bg': ref(error, '50'),
      'feedback.error-border': ref(error, '200'),
      'feedback.info': ref(info, '600'),
      'feedback.info-bg': ref(info, '50'),
      'feedback.info-border': ref(info, '200'),
      'focus.ring': ref(primary, '500'),
      'focus.ring-offset': '#ffffff',
      'disabled.bg': ref(neutral, '100'),
      'disabled.text': ref(neutral, '400'),
      'disabled.border': ref(neutral, '200'),
    }
    return { id: 'light', name: 'Light', mode, semantic, removable: false }
  }

  const fill = pickFillShade(primary, neutral.scale['950'], minText)
  // On dark canvases a lighter fill usually reads better; move one step up if the label still passes
  const darkFill = contrastRatio(primary.scale[shadeStep(fill.shade, -1)], fill.onFill) >= minText ? shadeStep(fill.shade, -1) : fill.shade
  // Destructive fill: lightest error shade whose white label still passes; hover goes darker
  const errorShade = firstShadeMeeting(error.scale, '#ffffff', minText, 'light')
  // Links sit on the canvas and on the tinted hover fill (primary.900), so pick against the harder of the two
  const link = firstShadeMeeting(primary.scale, primary.scale['900'], minText, 'dark')
  const statusText = (f: ColorFamily) => firstShadeMeeting(f.scale, f.scale['950'], minText, 'dark')
  const semantic: Record<string, string> = {
    'text.primary': ref(neutral, '50'),
    'text.secondary': ref(neutral, '300'),
    'text.tertiary': ref(neutral, '400'),
    'text.disabled': ref(neutral, '600'),
    'text.inverse': ref(neutral, '900'),
    'text.link': ref(primary, link),
    'text.on-primary': fill.onFill === '#ffffff' ? '#ffffff' : ref(neutral, '950'),
    'text.on-error': '#ffffff',
    'text.success': ref(success, statusText(success)),
    'text.warning': ref(warning, statusText(warning)),
    'text.error': ref(error, statusText(error)),
    'text.info': ref(info, statusText(info)),
    'background.canvas': style === 'playful' ? ref(primary, '950') : ref(neutral, '950'),
    'background.subtle': ref(neutral, '900'),
    'background.muted': ref(neutral, '800'),
    'background.inverse': ref(neutral, '50'),
    'background.brand': ref(primary, '950'),
    'surface.default': ref(neutral, '900'),
    'surface.raised': ref(neutral, '800'),
    'surface.overlay': ref(neutral, '800'),
    'surface.sunken': ref(neutral, '950'),
    'border.subtle': ref(neutral, '800'),
    'border.default': ref(neutral, style === 'bold' || style === 'editorial' ? '600' : '700'),
    'border.strong': ref(neutral, '500'),
    'border.inverse': ref(neutral, '300'),
    'interactive.primary': ref(primary, darkFill),
    // Hover goes lighter only while the label still passes; pressed always goes darker, which never loses contrast
    'interactive.primary-hover': ref(primary, contrastRatio(primary.scale[shadeStep(darkFill, -1)], fill.onFill) >= minText ? shadeStep(darkFill, -1) : shadeStep(darkFill, 1)),
    'interactive.primary-active': ref(primary, shadeStep(darkFill, 1)),
    'interactive.primary-subtle': ref(primary, '950'),
    'interactive.primary-subtle-hover': ref(primary, '900'),
    'interactive.secondary': ref(secondary, '400'),
    'interactive.secondary-hover': ref(secondary, '300'),
    'interactive.neutral': ref(neutral, '800'),
    'interactive.neutral-hover': ref(neutral, '700'),
    'feedback.success': ref(success, '400'),
    'feedback.success-bg': ref(success, '950'),
    'feedback.success-border': ref(success, '800'),
    'feedback.warning': ref(warning, '400'),
    'feedback.warning-bg': ref(warning, '950'),
    'feedback.warning-border': ref(warning, '800'),
    'feedback.error': ref(error, errorShade),
    'feedback.error-hover': ref(error, shadeStep(errorShade, 1)),
    'feedback.error-bg': ref(error, '950'),
    'feedback.error-border': ref(error, '800'),
    'feedback.info': ref(info, '400'),
    'feedback.info-bg': ref(info, '950'),
    'feedback.info-border': ref(info, '800'),
    'focus.ring': ref(primary, '400'),
    'focus.ring-offset': ref(neutral, '950'),
    'disabled.bg': ref(neutral, '800'),
    'disabled.text': ref(neutral, '600'),
    'disabled.border': ref(neutral, '700'),
  }
  return { id: 'dark', name: 'Dark', mode, semantic, removable: false }
}
