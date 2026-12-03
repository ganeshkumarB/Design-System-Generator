/**
 * Schema for user-built components. Rendering (React), configuration (factory,
 * composer), validation and code generation all read this and nothing else.
 * Every visual value is either a token reference written `{path}` (any path
 * from the token index: `{color.interactive.primary}`, `{spacing.4}`,
 * `{radius.md}`, `{shadow.sm}`, `{font.body}`, `{text.label.size}`) or a plain
 * CSS literal, so generated code can always point at the design tokens.
 */

export type GenCategory = 'buttons' | 'inputs' | 'cards' | 'navigation' | 'data-display' | 'feedback' | 'layout' | 'custom'

export const GEN_CATEGORIES: Array<{ id: GenCategory; name: string }> = [
  { id: 'buttons', name: 'Buttons' }, { id: 'inputs', name: 'Inputs' }, { id: 'cards', name: 'Cards' }, { id: 'navigation', name: 'Navigation' },
  { id: 'data-display', name: 'Data display' }, { id: 'feedback', name: 'Feedback' }, { id: 'layout', name: 'Layout' }, { id: 'custom', name: 'Custom components' },
]

/** Leaf and container node kinds the renderer knows how to draw */
export type NodeKind =
  | 'button' | 'icon-button' | 'link'
  | 'input' | 'textarea' | 'select' | 'checkbox' | 'radio' | 'toggle'
  | 'text' | 'heading' | 'icon' | 'image' | 'avatar' | 'badge' | 'divider' | 'spacer'
  | 'card' | 'stack' | 'grid' | 'box'
  | 'tabs' | 'breadcrumb' | 'pagination' | 'menu'
  | 'alert' | 'toast' | 'progress' | 'skeleton' | 'table' | 'dialog'
  | 'collapsible' | 'dropdown'
  | 'ref'

/** `{path}` token reference or a CSS literal */
export type TokenValue = string

export type Display = 'flex' | 'inline-flex' | 'grid' | 'block' | 'inline-block'
export type Justify = 'start' | 'center' | 'end' | 'space-between' | 'space-around'
export type Align = 'start' | 'center' | 'end' | 'stretch' | 'baseline'

/** One colour stop of a gradient; `color` is a token reference or a CSS colour, `position` a percentage 0 to 100 */
export interface GradientStop { color: TokenValue; position?: number }

/** Structured gradient so every stop stays a token reference; emitted as `background-image` */
export interface GradientValue {
  type: 'linear' | 'radial'
  /** Degrees, linear gradients only (default 135) */
  angle?: number
  /** At least two stops */
  stops: GradientStop[]
}

export interface StyleProps {
  width?: TokenValue
  height?: TokenValue
  minHeight?: TokenValue
  maxWidth?: TokenValue
  /** One to four values, each a token or literal, e.g. `{spacing.3} {spacing.4}` */
  padding?: TokenValue
  margin?: TokenValue
  background?: TokenValue
  /** Painted over `background`. A later layer (state, size, variant) that sets `background` without a gradient clears it. */
  backgroundGradient?: GradientValue
  color?: TokenValue
  borderWidth?: TokenValue
  borderColor?: TokenValue
  borderStyle?: 'solid' | 'dashed' | 'none'
  radius?: TokenValue
  /** A shadow token or a composed literal with token refs, e.g. `0 8px 24px -4px color-mix(in srgb, {color.interactive.primary} 40%, transparent)` */
  shadow?: TokenValue
  /** Focus indicator drawn outside the border (`2px solid {color.focus.ring}`); `none` removes the browser outline */
  outline?: TokenValue
  outlineOffset?: TokenValue
  /** `blur(12px) saturate(140%)`; pair with a translucent background for glass surfaces */
  backdropFilter?: string
  /** `translateY(-1px)`, `scale(0.98)`; used for hover lift and pressed states */
  transform?: string
  /** `transform 150ms ease, box-shadow 150ms ease`; only applied when the user allows motion */
  transition?: string
  textDecoration?: 'none' | 'underline'
  /** Type style id from the system (`body`, `label`, `h3` …) */
  typography?: string
  fontWeight?: TokenValue
  textAlign?: 'left' | 'center' | 'right'
  display?: Display
  direction?: 'row' | 'column'
  justify?: Justify
  align?: Align
  wrap?: boolean
  gap?: TokenValue
  gridColumns?: number
  opacity?: TokenValue
  /** Icon box size for icon nodes */
  iconSize?: TokenValue
  cursor?: 'pointer' | 'default' | 'not-allowed'
  flex?: string
}

/** Mobile-first breakpoints; values come from `ds.layout.breakpoints` (md, lg) */
export type Breakpoint = 'base' | 'md' | 'lg'
export interface ResponsiveStyle { base: StyleProps; md?: StyleProps; lg?: StyleProps }

export type StateName = 'default' | 'hover' | 'focus' | 'active' | 'disabled' | 'loading'
export const STATE_NAMES: StateName[] = ['default', 'hover', 'focus', 'active', 'disabled', 'loading']
export type StateOverrides = Partial<Record<Exclude<StateName, 'default'>, StyleProps>>

export interface VariantDef {
  id: string
  name: string
  description?: string
  style: ResponsiveStyle
  states: StateOverrides
}

export interface SizeDef {
  id: string
  name: string
  style: StyleProps
}

export type InteractionType = 'none' | 'toggle-pressed' | 'toggle-checked' | 'open-dropdown' | 'switch-tab' | 'open-dialog' | 'expand-collapse' | 'focus-field' | 'submit-form' | 'set-value'
export type InteractionTrigger = 'click' | 'change' | 'focus' | 'keydown-enter'

/** Predefined, declarative behaviours only; never user-supplied code */
export interface InteractionDef {
  id: string
  trigger: InteractionTrigger
  type: InteractionType
  /** Node id the interaction affects (defaults to the node itself) */
  target?: string
  payload?: Record<string, string | number | boolean>
}

/** Allowed icon names (lucide) so generated code and the renderer agree */
export const ICON_NAMES = ['plus', 'arrow-right', 'arrow-left', 'check', 'x', 'search', 'settings', 'trash', 'edit', 'download', 'upload', 'chevron-down', 'chevron-right', 'star', 'heart', 'user', 'mail', 'bell', 'calendar', 'info', 'alert-triangle', 'circle-check', 'circle-x', 'trending-up', 'trending-down', 'more-horizontal', 'external-link', 'image', 'shopping-cart', 'menu'] as const
export type IconName = (typeof ICON_NAMES)[number]

export interface ContentProps {
  label?: string
  title?: string
  description?: string
  placeholder?: string
  value?: string | number | boolean
  icon?: IconName
  iconPlacement?: 'left' | 'right' | 'only' | 'none'
  /** Inputs: `floating` draws the label inside the field and moves it up on focus or when filled (the placeholder is not shown) */
  labelMode?: 'above' | 'floating'
  /** Tabs: look of the tab buttons (default `underline`) */
  tabStyle?: 'underline' | 'pill' | 'segmented'
  /** Buttons and icon buttons: text bubble shown on hover and keyboard focus, exposed through `aria-describedby` */
  tooltip?: string
  tooltipPlacement?: 'top' | 'bottom'
  /** Tabs, breadcrumbs, menus, selects, tables */
  items?: string[]
  /** Table rows as arrays of cells */
  rows?: string[][]
  src?: string
  alt?: string
  initials?: string
  /** Badge/alert/progress tone */
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'error' | 'info'
  /** Progress value 0–100, pagination page, tab index … */
  number?: number
  href?: string
  level?: 1 | 2 | 3 | 4
  trend?: 'up' | 'down' | 'flat'
}

export interface A11yProps {
  /** Accessible name when the visible label is not enough (icon buttons, images) */
  label?: string
  role?: string
  describedBy?: string
  live?: 'polite' | 'assertive'
}

export interface ComponentNode {
  id: string
  kind: NodeKind
  /** Author-facing name shown in the tree */
  name?: string
  content: ContentProps
  /** Node-level style, applied under the variant style */
  style?: Partial<ResponsiveStyle>
  states?: StateOverrides
  children?: ComponentNode[]
  /** For `ref` nodes: the saved component this node renders */
  refId?: string
  /** For `ref` nodes: variant and size of the referenced component */
  refVariantId?: string
  refSizeId?: string
  interactions?: InteractionDef[]
  a11y?: A11yProps
  /** Elements only used in a state (e.g. a dropdown panel) start hidden */
  hidden?: boolean
}

export type PropType = 'string' | 'boolean' | 'number' | 'enum'

/** A public prop of the generated React component, bound to a node field */
export interface PropDef {
  name: string
  type: PropType
  options?: string[]
  default: string | number | boolean
  /** `nodeId.content.label`, `nodeId.content.value`, `nodeId.hidden` … */
  bind: string
  description?: string
}

export interface ComponentDocs {
  description: string
  usage: string
  accessibility: string
  examples: string
  /** User-edited sections are kept when docs regenerate */
  edited: boolean
}

export interface ComponentDefinition {
  schemaVersion: 1
  id: string
  name: string
  /** kebab-case, unique, used in class names and file names */
  slug: string
  category: GenCategory
  description: string
  root: ComponentNode
  variants: VariantDef[]
  defaultVariantId: string
  sizes: SizeDef[]
  defaultSizeId: string
  /** States the component supports; `default` is always present */
  states: StateName[]
  props: PropDef[]
  docs: ComponentDocs
  tags: string[]
  favorite: boolean
  /** Template it started from, if any */
  templateId?: string
  /** Discovery gallery style it started from, if any */
  galleryId?: string
  /** Composition templates mark their origin */
  composition?: boolean
  createdAt: string
  updatedAt: string
}

export interface TemplateDef {
  id: string
  name: string
  category: GenCategory
  description: string
  /** Composition templates combine several nodes */
  composition?: boolean
  build: () => ComponentDefinition
}

export interface ValidationIssue {
  id: string
  severity: 'error' | 'warning'
  message: string
  /** Where: `name`, `variants.<id>`, `node.<id>.style.background` … */
  path: string
  fix?: { label: string; action: 'set-name' | 'add-focus-state' | 'add-label' | 'remove-ref' | 'replace-token' | 'rename-variant' | 'fix-responsive' | 'add-disabled-state' | 'restore-focus-indicator'; payload?: Record<string, string> }
}

export interface ValidationResult { issues: ValidationIssue[]; errors: number; warnings: number; valid: boolean }

export interface GeneratedFile { filename: string; language: 'tsx' | 'css' | 'html' | 'markdown' | 'json'; content: string }
export interface GeneratedCode { react: string; css: string; html: string; docs: string; files: GeneratedFile[] }

/** Viewport presets for the responsive preview */
export interface ViewportPreset { id: 'desktop' | 'tablet' | 'mobile'; name: string; width: number }
export const VIEWPORTS: ViewportPreset[] = [{ id: 'desktop', name: 'Desktop', width: 1280 }, { id: 'tablet', name: 'Tablet', width: 768 }, { id: 'mobile', name: 'Mobile', width: 390 }]

/** Preview context the renderer receives */
export interface RenderContext {
  variantId: string
  sizeId: string
  state: StateName
  /** Viewport width in px, drives which responsive layer applies */
  viewportWidth: number
  /** Saved components for `ref` nodes */
  library: Record<string, ComponentDefinition>
}
