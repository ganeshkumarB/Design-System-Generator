/**
 * Central data model for a generated design system.
 * Everything the UI renders and everything the exporters emit derives from this.
 */

export const SHADE_KEYS = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'] as const
export type ShadeKey = (typeof SHADE_KEYS)[number]
export type ColorScale = Record<ShadeKey, string>

export type ColorRole =
  | 'primary'
  | 'secondary'
  | 'neutral'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'custom'

export interface ColorFamily {
  /** Stable id used in token references, e.g. "primary" → `{primary.500}` */
  id: string
  name: string
  role: ColorRole
  /** The seed colour the scale was generated from (hex) */
  base: string
  scale: ColorScale
  /** Custom families can be deleted; core roles cannot */
  removable: boolean
}

export type FontSlot = 'heading' | 'body' | 'mono'

export interface TypeStyle {
  id: string
  name: string
  font: FontSlot
  /** px */
  fontSize: number
  fontWeight: number
  /** unitless */
  lineHeight: number
  /** em */
  letterSpacing: number
  /** Optional CSS text-transform for labels */
  textTransform?: 'none' | 'uppercase'
}

export interface FontChoice {
  /** Display name, e.g. "Inter" */
  family: string
  /** Full CSS stack */
  stack: string
  /** Google Fonts family parameter when available, e.g. "Inter:wght@400;500;600;700" */
  googleQuery?: string
  category: 'sans-serif' | 'serif' | 'monospace' | 'display'
}

export interface Typography {
  heading: FontChoice
  body: FontChoice
  mono: FontChoice
  /** Base body size in px; the modular scale pivots around it */
  baseSize: number
  /** Modular scale ratio, e.g. 1.25 */
  scaleRatio: number
  styles: TypeStyle[]
}

export interface SpacingToken {
  id: string
  /** Token name, e.g. "4" → `--spacing-4` */
  name: string
  /** px */
  value: number
}

export interface RadiusToken {
  id: string
  name: string
  /** px; 9999 renders as a pill */
  value: number
}

export interface ShadowToken {
  id: string
  name: string
  /** CSS box-shadow value */
  value: string
}

export interface NamedSize {
  id: string
  name: string
  /** px */
  value: number
}

/** Unitless scalar token (opacity 0–1, z-index integer) */
export interface NumberToken {
  id: string
  name: string
  value: number
  description?: string
}

/**
 * Component-level token: an alias onto a primitive or semantic token written as
 * `{radius.md}`, `{sizing.control-md}` or `{color.interactive.primary}`. Components
 * read the resolved value through `--<component>-<prop>` variables.
 */
export interface ComponentToken {
  id: string
  /** Dot path, e.g. "button.radius" */
  name: string
  value: string
  description: string
}

export type TokenType = 'color' | 'dimension' | 'fontFamily' | 'fontWeight' | 'number' | 'shadow' | 'typography' | 'opacity' | 'zIndex' | 'border'

/** User-defined token in any category; the value may reference another token with `{path}` */
export interface CustomToken {
  id: string
  /** Dot path, e.g. "brand.hero-gradient" */
  name: string
  value: string
  type: TokenType
  category: string
  description?: string
}

export interface LayoutConfig {
  gridColumns: number
  /** px */
  gutter: number
  /** px */
  margin: number
  containers: NamedSize[]
  breakpoints: NamedSize[]
}

/**
 * Semantic token values are either a reference into a colour family
 * (`primary.500`), a literal hex (`#ffffff`) or a CSS keyword (`transparent`).
 */
export type TokenValue = string

export type SemanticGroup =
  | 'text'
  | 'background'
  | 'surface'
  | 'border'
  | 'interactive'
  | 'feedback'
  | 'focus'
  | 'disabled'

export interface Theme {
  id: string
  name: string
  mode: 'light' | 'dark'
  /** Semantic token name → value, e.g. "text.primary" → "neutral.900" */
  semantic: Record<string, TokenValue>
  /** Built-in light/dark cannot be deleted */
  removable: boolean
}

export interface GuidelineSection {
  id: string
  title: string
  /** Markdown */
  content: string
  /** True once the user has hand-edited the section; generator leaves it alone */
  edited: boolean
}

export type ProductCategory =
  | 'saas'
  | 'fintech'
  | 'healthcare'
  | 'ecommerce'
  | 'developer-tools'
  | 'education'
  | 'media'
  | 'productivity'
  | 'consumer'

export type DesignStyle = 'minimal' | 'corporate' | 'modern' | 'bold' | 'playful' | 'editorial'

export type TypographyPreference =
  | 'neutral-sans'
  | 'geometric-sans'
  | 'humanist-sans'
  | 'editorial-serif'
  | 'technical-mono'

export type Density = 'compact' | 'comfortable' | 'spacious'

export type AccessibilityTarget = 'aa' | 'aaa'

export type ThemePreference = 'both' | 'light' | 'dark'

export type InputMode = 'prompt' | 'url' | 'screenshot' | 'brand' | 'scratch'

export interface GeneratorInput {
  mode: InputMode
  brandName: string
  prompt: string
  primaryColor: string
  /** Optional explicit secondary; derived from primary when empty */
  secondaryColor?: string
  category: ProductCategory
  style: DesignStyle
  typography: TypographyPreference
  density: Density
  accessibility: AccessibilityTarget
  themePreference: ThemePreference
  /** Reference the user pointed at (URL or file name); informational only */
  reference?: string
}

export interface DesignSystem {
  id: string
  name: string
  description: string
  version: string
  createdAt: string
  updatedAt: string
  input: GeneratorInput
  colors: ColorFamily[]
  typography: Typography
  spacing: SpacingToken[]
  radius: RadiusToken[]
  shadows: ShadowToken[]
  layout: LayoutConfig
  /** Control heights, paddings and icon sizes derived from density; components read these */
  sizing: NamedSize[]
  /** Border widths */
  borders: NamedSize[]
  opacity: NumberToken[]
  zIndex: NumberToken[]
  componentTokens: ComponentToken[]
  customTokens: CustomToken[]
  themes: Theme[]
  activeThemeId: string
  guidelines: GuidelineSection[]
  /** Where the system came from when it was not typed in by hand */
  source?: { kind: 'analysis'; analysisId: string; reference: string; createdAt: string }
  /** Workspace bookkeeping. Optional so systems saved before the workspace existed load unchanged. */
  meta?: ProjectMeta
}

export type ProjectStatus = 'draft' | 'in-review' | 'published'

export interface ProjectMeta {
  favorite?: boolean
  /** ISO date; present while the project is archived */
  archivedAt?: string
  lastOpenedAt?: string
  /** Set by the user in project settings; projects without one are drafts */
  status?: ProjectStatus
  /** The template this system was created from */
  templateId?: string
}

/** Flattened token used by the token table and exporters */
export interface FlatToken {
  /** Dot path, e.g. "color.primary.500" */
  path: string
  /** CSS custom property name, e.g. "--color-primary-500" */
  cssVar: string
  value: string
  /** Resolved value when `value` is a reference */
  resolved: string
  type: TokenType
  group: string
}
