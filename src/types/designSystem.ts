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
/** Which scale a system's sizes come from (see engine/typeScale.ts) */
export type TypePreset = 'product-compact' | 'product-comfortable' | 'expressive'
/** Properties of a style set by hand; re-deriving the scale leaves them alone */
export type TypeOverride = 'fontSize' | 'lineHeight' | 'fontWeight' | 'letterSpacing' | 'font' | 'textTransform'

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
  /** Scale step when moved off the role's default step */
  step?: number
  /** Properties set by hand, kept when the scale changes */
  overrides?: TypeOverride[]
  /** OpenType features, e.g. 'tnum' for tabular numbers */
  features?: string[]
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
  /** Scale preset; systems saved before presets have none and keep their modular scale */
  preset?: TypePreset
  /** Round every derived line box to the 4px grid */
  snapLineHeight?: boolean
  /** Tighter ratio for headings on small screens */
  mobileRatio?: number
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
  /** True when the step was made up to complete the scale rather than found in imported code */
  generated?: boolean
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
  /** Set when the system was generated from a scanned product codebase */
  origin?: CodebaseOrigin
  /** Token path → the source lines its value was read from (codebase imports only) */
  provenance?: Record<string, TokenSource[]>
  /** Product components found in an imported codebase (codebase imports only) */
  components?: ImportedComponent[]
  /** Catalog ids of the components chosen in Build Components (`studio/catalog.ts`), in catalog order */
  componentSelection?: string[]
  /** The set that selection started from; edits since then are shown against it */
  componentStartingSet?: ComponentStartingSet
  /** Catalog id → the gallery style chosen for it in "Style your components". A component without an entry uses the default style. */
  componentStyles?: Record<string, ComponentStyleChoice>
}

/** A gallery style chosen for one component, and the variant it starts from (the variant name as a slug) */
export interface ComponentStyleChoice { galleryId: string; variant: string }

/** Starting points Build Components offers (`studio/catalog.ts` defines what each contains) */
export type ComponentStartingSet = 'suggested' | 'essentials' | 'all' | 'empty'

/** A line of product source a token or component was read from */
export interface TokenSource { file: string; line?: number }

export interface CodebaseOrigin {
  kind: 'codebase'
  /** The scan the system was built from */
  scanId: string
  /** Scan source label: repository, archive or folder name */
  source: string
  /** Every scanned file with its content hash, so a later scan can be diffed against the import */
  files: Array<{ name: string; hash: string }>
  importedAt: string
  /** What the import could not take from the code, in plain language */
  notes?: string[]
}

export type ImportedStatus = 'ready' | 'review' | 'replaced'
export type ImportedStateId = 'hover' | 'focus' | 'disabled' | 'loading' | 'empty'
export type ComponentSlotKey = 'background' | 'text' | 'border' | 'hover' | 'padding' | 'radius' | 'shadow' | 'font-size'

/**
 * One visual property of an imported component. Its value lives in `componentTokens` under `token`,
 * so editing it changes the CSS and JSON exports; `detected` is what the import set, for "Reset to detected".
 */
export interface ComponentSlot {
  key: ComponentSlotKey
  /** Component token path, e.g. `invoice-table.background` */
  token: string
  /** Value at import: a `{token}` alias when the code value matched a system token, otherwise the literal */
  detected: string
  /** The value as written in the code */
  raw: string
  source?: TokenSource
}

export interface ImportedState {
  state: ImportedStateId
  /** Styles or props for this state were found in the code */
  found: boolean
}

export interface ComponentReplacement {
  kind: 'library' | 'system' | 'manual'
  /** Library component id, `systemId:componentId`, or the pasted file name */
  ref: string
  name: string
  /** Where the replacement came from, e.g. "Built-in library" or a system name */
  from: string
  /** Library component the replacement is drawn as, when it has one */
  catalogType?: string | null
  /** Product prop → replacement prop, or null when the replacement has no equivalent */
  propMap: Record<string, string | null>
  /** Pasted or uploaded source for a manual replacement; parsed, never run */
  code?: string
  at: string
}

export interface ImportedComponent {
  /** Slug, unique within the system; also the component token prefix */
  id: string
  name: string
  /** Id of the scanned component (`file#name`) */
  scanId: string
  sourceFile: string
  line: number
  /** Library component it matches (`text-input`, `table`…), or null for a Custom component */
  catalogType: string | null
  /** Classifier kind, e.g. "Button", "Tabs"; kept for Custom components too */
  kind?: string
  propNames: string[]
  variants: Array<{ prop: string; values: string[] }>
  states: ImportedState[]
  slots: ComponentSlot[]
  /** Files that use the component, and the route modules among them (screens) */
  usage: { count: number; files: string[]; screens: string[] }
  status: ImportedStatus
  /** Why the component needs review, in plain language */
  reasons: string[]
  /** Set after a replace; holds the component as it was so the replace can be undone */
  replacement?: ComponentReplacement
  replacedFrom?: Omit<ImportedComponent, 'replacedFrom' | 'replacement'>
  /** Slot values before the replace, restored on undo */
  replacedTokens?: Array<{ name: string; value: string }>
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
