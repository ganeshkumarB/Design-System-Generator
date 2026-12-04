/**
 * Contract for Product Codebase Intelligence. The scan engine produces these,
 * the store persists them, and every page, export, search entry and
 * comparison reads them. The engine is environment-agnostic: it receives
 * source text and returns data. It never executes, imports or evaluates the
 * code it analyses.
 */

/** One file of the project under analysis: POSIX path relative to the project root, plus its text */
export interface SourceFile { path: string; content: string }

export type ScanSourceKind = 'zip' | 'github' | 'agent' | 'sample'
export interface ScanSource {
  kind: ScanSourceKind
  /** Shown in the UI: repository slug, archive name or folder name */
  label: string
  repo?: { owner: string; name: string; ref: string; sha?: string }
}

export interface SourceLocation { file: string; line: number; column: number }

export type Language = 'tsx' | 'ts' | 'jsx' | 'js' | 'vue' | 'css' | 'other'
export interface FileRecord {
  path: string
  /** Content hash; unchanged files are not re-parsed on the next scan */
  hash: string
  language: Language
  bytes: number
  parsed: boolean
  /** Parse error, when the file could not be analysed */
  error?: string
  /** True when this file's analysis was reused from the previous scan */
  cached?: boolean
}

export type ComponentKind = 'function' | 'arrow' | 'class' | 'forwardRef' | 'memo' | 'styled' | 'hoc' | 'sfc'

export interface PropInfo {
  name: string
  /** Type as written in the source, when there is one */
  type?: string
  required: boolean
  defaultValue?: string
  /** Literal options when the type is a union of string or number literals */
  values?: string[]
  description?: string
}

export interface VariantInfo {
  /** Prop that selects the variant, e.g. `variant`, `size`, `tone` */
  prop: string
  values: string[]
  /** How it was discovered; nothing here is guessed */
  source: 'union-type' | 'cva' | 'object-map' | 'enum' | 'validator'
}

export type TokenRefKind = 'css-var' | 'tailwind-class' | 'theme-path' | 'hex-literal'
export interface TokenRef { kind: TokenRefKind; value: string; count: number }

export interface UsageSite extends SourceLocation {
  /** Module the using file belongs to */
  module: string
  /** Id of the component the usage sits inside, when it is inside one */
  inComponent?: string
  /** Names of the props passed at this site */
  props: string[]
}

export type AnalysisStatus = 'analyzed' | 'partial' | 'unresolved'

/** Interaction state a declaration applies to, read from the selector or utility prefix */
export type StyleState = 'base' | 'hover' | 'focus' | 'active' | 'disabled'
/** CSS property → the distinct values found for it (several when variants set it differently) */
export type DeclValues = Record<string, string[]>
export type StateDecls = Partial<Record<StyleState, DeclValues>>

export type StyleSourceKind = 'tailwind' | 'stylesheet' | 'css-module' | 'styled' | 'sfc-style' | 'inline' | 'global-class'
export interface StyleSource {
  kind: StyleSourceKind
  /** Stylesheet or component file the declarations come from */
  file?: string
  /** What matched: class names, module keys, or the attribute */
  detail: string
  /** Declarations contributed */
  count: number
}

/**
 * The visual declarations that apply to a component, collected from its own source and the stylesheets
 * it uses. Values are as written, with `var(--x)` and SCSS `$x` replaced by their definitions when the
 * scan contains them. Nothing is computed by a browser, so cascade order and specificity are not applied.
 */
export interface ResolvedStyle {
  decls: StateDecls
  sources: StyleSource[]
  /** Class names the component uses that no scanned stylesheet defines, often from a UI library or global CSS outside the scan */
  unmatched?: string[]
  /** Where each value came from: `state|prop|value` (as in `decls`) → index into `sources` */
  origins?: Record<string, number>
  /** Values written through a variable: `state|prop|value` → the variable as written (`--radius-lg`, `$radius-pill`) */
  viaToken?: Record<string, string>
  /** Values from rules that style the outermost element (`state|prop|value`); absent when the root is not known */
  root?: string[]
  /** Values from rules that style the outermost element's direct children, used for slots the root does not style */
  near?: string[]
}

/** Key of one value in `ResolvedStyle.decls`, used by `origins` and `viaToken` */
export const styleKey = (state: StyleState, prop: string, value: string): string => `${state}|${prop}|${value}`

/** A design token defined in the product's own stylesheets: a CSS custom property or an SCSS variable */
export interface CodeToken {
  /** As written: `--color-primary`, `$radius-md` */
  name: string
  value: string
  file: string
  line: number
  kind: 'css-var' | 'scss-var'
  /** Selector the definition sits under: `:root`, `.dark`, `[data-theme=dark]`; empty for SCSS variables at the top level */
  selector: string
}

/** A dependency declared in a package.json of the scanned project */
export interface PackageDependency { name: string; version: string; file: string; dev: boolean }

export interface ScannedComponent {
  /** `${file}#${name}`; stable across scans while file and name stay the same */
  id: string
  name: string
  file: string
  line: number
  kind: ComponentKind
  exported: boolean
  /** `default`, or the exported name; absent for components private to their file */
  exportName?: string
  /** Module the definition lives in */
  module: string
  props: PropInfo[]
  variants: VariantInfo[]
  /** Ids of project components this one renders */
  dependencies: string[]
  /** Components rendered from packages, e.g. `{ name: 'Dialog', from: '@radix-ui/react-dialog' }` */
  externalDependencies: Array<{ name: string; from: string }>
  /** Stylesheets and CSS modules imported by the defining file */
  styleFiles: string[]
  tokenRefs: TokenRef[]
  usages: UsageSite[]
  usageCount: number
  /** Modules where it is used, most uses first */
  modules: string[]
  hooks: string[]
  /** HTML elements rendered directly, tag → count */
  elements: Record<string, number>
  /** Static semantic attributes in the markup: `role=dialog`, `aria-modal`, `aria-haspopup`, `type=checkbox`, `portal` */
  semantics?: string[]
  /** Visual declarations from the component's classes, styles and stylesheets */
  style?: ResolvedStyle
  /** Lines of the definition */
  loc: number
  /** Text of an `@deprecated` JSDoc tag on the definition */
  deprecated?: string
  /** Hash of the normalised JSX structure, used for duplicate detection */
  fingerprint: string
  status: AnalysisStatus
  /** Why the status is not `analyzed`, or anything the reader should know */
  notes: string[]
}

export type ModuleKind = 'route' | 'feature' | 'shared' | 'root'
export interface ModuleInfo {
  id: string
  /** Human name, e.g. `User Management` from `src/pages/user-management` */
  name: string
  path: string
  kind: ModuleKind
  files: number
  /** Component ids defined in the module */
  components: string[]
  /** Component ids used by the module (defined anywhere) */
  uses: string[]
  /** Route paths declared inside the module, where statically visible */
  routes: string[]
}

export interface DuplicateGroup {
  id: string
  reason: 'same-name' | 'same-structure' | 'similar'
  /** 0–1 */
  similarity: number
  components: string[]
  explanation: string
}

export interface UnusedComponent {
  id: string
  /** `high` when nothing references it; `low` when it is exported from a package entry or barrel and may be used outside the scanned code */
  confidence: 'high' | 'medium' | 'low'
  reason: string
}

export type A11ySeverity = 'fail' | 'warn' | 'manual'
/** Static accessibility finding in product source. `manual` means it cannot be decided from source alone. */
export interface CodeA11yFinding extends SourceLocation {
  id: string
  /** Rule slug, e.g. `img-alt`, `control-name`, `form-label`, `dialog-semantics`, `heading-order`, `interactive-semantics`, `focus-visible`, `error-message`, `keyboard-handler` */
  rule: string
  /** WCAG 2.2 success criterion, e.g. `1.1.1` */
  wcag: string
  severity: A11ySeverity
  component?: string
  message: string
  suggestion: string
  /** Up to ~160 characters of the offending source */
  snippet: string
}

export interface ScanStats {
  files: number
  parsedFiles: number
  skippedFiles: number
  components: number
  exportedComponents: number
  usages: number
  modules: number
  duplicateGroups: number
  unused: number
  /** Files reused from the previous scan's cache */
  cachedFiles: number
  durationMs: number
}

export interface ScanResult {
  $format: 'dsg-scan'
  version: 1
  id: string
  createdAt: string
  source: ScanSource
  stats: ScanStats
  files: FileRecord[]
  components: ScannedComponent[]
  modules: ModuleInfo[]
  duplicates: DuplicateGroup[]
  unused: UnusedComponent[]
  a11y: CodeA11yFinding[]
  /** Files or constructs the engine could not analyse, with the reason */
  unsupported: Array<{ path: string; reason: string }>
  warnings: string[]
  /** Variables defined in the product's stylesheets. Absent in scans made before token definitions were recorded. */
  tokens?: CodeToken[]
  /** Dependencies declared in package.json files. Absent in older scans. */
  packages?: PackageDependency[]
}

/** Per-file analysis kept between scans so unchanged files are not parsed again. Opaque outside the engine. */
export type ScanCache = Record<string, { hash: string; analysis: unknown }>

export interface ScanProgress { phase: 'reading' | 'parsing' | 'linking' | 'done'; done: number; total: number; file?: string }

export interface ScanOptions {
  source: ScanSource
  /** Extra path patterns to exclude, on top of the defaults (node_modules, build output, generated files, assets) */
  exclude?: string[]
  cache?: ScanCache
  onProgress?: (p: ScanProgress) => void
}

export interface ScanOutput { result: ScanResult; cache: ScanCache }

export interface ComponentChange { id: string; name: string; file: string; changes: string[] }
export interface ScanDiff {
  from: string
  to: string
  added: ScannedComponent[]
  removed: ScannedComponent[]
  changed: ComponentChange[]
  /** Usage count per component that changed between the scans */
  usageChanges: Array<{ id: string; name: string; before: number; after: number }>
  filesAdded: number
  filesRemoved: number
  filesChanged: number
}

/** Stored scan summary for lists; the full result is loaded on demand */
export interface ScanSummary { id: string; createdAt: string; source: ScanSource; stats: ScanStats }
