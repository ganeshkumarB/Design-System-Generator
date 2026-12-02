/**
 * Contract between the reference analyzer engine (pure, testable in node) and
 * the UI. Everything the engine produces carries a confidence so the interface
 * never presents an estimate as a fact.
 */

/** Decoded RGBA pixels. The UI fills this from a canvas; tests build it synthetically. */
export interface RasterImage {
  width: number
  height: number
  /** RGBA, row-major, length = width * height * 4 */
  data: Uint8ClampedArray
}

export interface Confidence {
  /** 0–1 */
  score: number
  label: 'high' | 'medium' | 'low'
  /** Plain-language reasons the score is what it is */
  reasons: string[]
}

/* ------------------------------------------------------------------ colours */

export type ColorGroup = 'dominant' | 'accent' | 'neutral' | 'background' | 'surface' | 'text'
export type SemanticRole = 'primary' | 'secondary' | 'neutral' | 'background' | 'surface' | 'text' | 'success' | 'warning' | 'error' | 'info' | 'ignore'

export interface RoleSuggestion { role: SemanticRole; confidence: number; reason: string }

export interface ExtractedColor {
  id: string
  hex: string
  rgb: { r: number; g: number; b: number }
  hsl: { h: number; s: number; l: number }
  /** Sampled pixels that fell into this colour after clustering */
  count: number
  /** Share of all opaque sampled pixels, 0–1 */
  share: number
  groups: ColorGroup[]
  suggestions: RoleSuggestion[]
  /** Hexes of the quantised bins merged into this colour */
  merged: string[]
}

export interface PaletteAnalysis {
  colors: ExtractedColor[]
  background: string | null
  surface: string | null
  text: string | null
  accents: string[]
  neutrals: string[]
  isDark: boolean
  /** Distinct quantised bins before clustering: a proxy for gradients and photography */
  distinctBins: number
  gradientLikely: boolean
  sampledPixels: number
  confidence: Confidence
}

/* ------------------------------------------------------------------ typography */

/** Coordinates are in original image pixels */
export interface TextLine { x: number; y: number; width: number; height: number; inkDensity: number }

export type TypeLevelLabel = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'caption'
export type WeightEstimate = 'light' | 'regular' | 'medium' | 'bold'

export interface TypeLevel {
  id: string
  label: TypeLevelLabel
  /** Estimated font size in original pixels */
  fontSizePx: number
  /** Estimated unitless line height, null when only one line was found */
  lineHeight: number | null
  weight: WeightEstimate
  count: number
  samples: TextLine[]
  confidence: number
}

export interface TypographyAnalysis {
  lines: TextLine[]
  levels: TypeLevel[]
  bodySizePx: number | null
  appearance: { family: 'sans-serif' | 'serif' | 'monospace' | 'unknown'; confidence: number; reason: string }
  confidence: Confidence
}

/* ------------------------------------------------------------------ layout */

export interface Rect { x: number; y: number; w: number; h: number }

export interface LayoutAnalysis {
  imageWidth: number
  imageHeight: number
  container: { x: number; width: number; confidence: number } | null
  margins: { left: number; right: number }
  columns: { count: number; gutter: number; widths: number[]; confidence: number }
  verticalSpacing: { values: number[]; scale: number[]; base: 4 | 8 }
  cards: Rect[]
  alignment: 'left' | 'center' | 'mixed'
  density: 'compact' | 'comfortable' | 'spacious'
  /** Detected regions per 1000×1000 original pixels */
  regionsPerMegapixel: number
  confidence: Confidence
}

/* ------------------------------------------------------------------ components */

export type ComponentKind = 'button' | 'card' | 'input' | 'navbar' | 'sidebar' | 'header' | 'container' | 'table' | 'unknown'

export interface DetectedRegion {
  id: string
  rect: Rect
  kind: ComponentKind
  confidence: number
  reasons: string[]
  fill: string
  /** Estimated corner radius in original px, null when the corners are square or unreadable */
  borderRadius: number | null
  hasBorder: boolean
  /** Index of the source image when several were analysed */
  imageIndex: number
}

export interface RepeatedPattern { width: number; height: number; count: number; regionIds: string[] }

export interface ComponentAnalysis {
  regions: DetectedRegion[]
  repeated: RepeatedPattern[]
  confidence: Confidence
}

/* ------------------------------------------------------------------ style */

export type StyleCategory = 'minimal' | 'modern' | 'enterprise' | 'editorial' | 'corporate' | 'playful' | 'luxury' | 'technical' | 'dashboard'

export interface StyleMetrics {
  /** Distinct colours above 1% share */
  colorDiversity: number
  /** Share of pixels close to the background colour, 0–1 */
  whitespaceRatio: number
  /** Contrast ratio between the main text candidate and the background */
  contrast: number | null
  /** Share of detected regions with a visible border */
  borderUsage: number
  /** Median corner radius of detected regions in original px */
  cornerRadius: number | null
  /** Largest heading size divided by body size */
  typeHierarchyRatio: number | null
  regionsPerMegapixel: number
  isDark: boolean
  /** Mean chroma (OKLCH) of the accent colours */
  accentChroma: number
}

export interface StyleScore { category: StyleCategory; score: number; explanation: string[] }

export interface StyleAnalysis { metrics: StyleMetrics; ranked: StyleScore[]; primary: StyleCategory; confidence: Confidence }

/* ------------------------------------------------------------------ result */

export interface Insight { kind: 'characteristic' | 'consistency' | 'improvement'; title: string; detail: string }

export interface ImageAnalysisResult {
  imageWidth: number
  imageHeight: number
  /** Analysis-canvas pixels per original pixel */
  analysisScale: number
  palette: PaletteAnalysis
  typography: TypographyAnalysis
  layout: LayoutAnalysis
  components: ComponentAnalysis
  style: StyleAnalysis
  insights: Insight[]
  durationMs: number
}

export type AnalysisStage = 'decode' | 'colors' | 'typography' | 'layout' | 'components' | 'style' | 'merge' | 'done'
export interface AnalysisProgress { stage: AnalysisStage; pct: number; message: string }
export type ProgressReporter = (p: AnalysisProgress) => void

/* ------------------------------------------------------------------ website */

export interface CountedValue<T = string> { value: T; count: number }

export interface WebsiteInspection {
  url: string
  title: string | null
  themeColor: string | null
  colors: Array<CountedValue & { source: 'meta' | 'inline-style' | 'style-tag' | 'stylesheet' }>
  fontFamilies: CountedValue[]
  fontSizesPx: CountedValue<number>[]
  radiiPx: CountedValue<number>[]
  shadows: string[]
  maxWidthsPx: CountedValue<number>[]
  stylesheets: { found: number; fetched: number; blocked: number }
  /** Computed styles are only available when a rendering adapter supplied them */
  computed: boolean
  fetchedAt: string
}

export type WebsiteFailure = 'invalid-url' | 'cors' | 'network' | 'not-html' | 'adapter-unavailable'

export type WebsiteAnalysisOutcome =
  | { ok: true; inspection: WebsiteInspection; adapter: string }
  | { ok: false; reason: WebsiteFailure; message: string; adapter: string }

/** Pluggable inspection back end: the default uses fetch under CORS; a local service could render the page */
export interface WebsiteInspectionAdapter {
  id: string
  name: string
  description: string
  available: () => boolean
  inspect: (url: string, signal?: AbortSignal) => Promise<WebsiteAnalysisOutcome>
}

/* ------------------------------------------------------------------ history */

export interface ManualBrandDetails {
  brandName: string
  primary: string
  secondary?: string
  background?: string
  text?: string
  headingFont?: string
  bodyFont?: string
  notes?: string
}

/** User corrections layered over the engine output */
export interface AnalysisEdits {
  colorRoles: Record<string, SemanticRole>
  removedColors: string[]
  /** Overrides keyed by colour id → replacement hex */
  colorValues: Record<string, string>
  regionKinds: Record<string, ComponentKind>
  layout: Partial<Pick<LayoutAnalysis, 'margins' | 'verticalSpacing'>> & { containerWidth?: number; columns?: number; gutter?: number }
  typographyBodyPx?: number
}

export interface AnalysisImageMeta { name: string; type: string; width: number; height: number; bytes: number }

export interface AnalysisRecord {
  id: string
  name: string
  sourceType: 'screenshot' | 'website' | 'manual'
  sourceLabel: string
  createdAt: string
  updatedAt: string
  images: AnalysisImageMeta[]
  result: ImageAnalysisResult | null
  website: WebsiteInspection | null
  manual: ManualBrandDetails | null
  edits: AnalysisEdits
  generatedSystemId: string | null
}

export const EMPTY_EDITS: AnalysisEdits = { colorRoles: {}, removedColors: [], colorValues: {}, regionKinds: {}, layout: {} }
