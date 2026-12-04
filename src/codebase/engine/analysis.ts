/**
 * Per-file analysis: the cacheable, plain-JSON output of phase one. It holds only facts visible inside one
 * file; everything that needs other files (import resolution, usages, modules) happens in the link phase.
 */
import type { A11ySeverity, AnalysisStatus, ComponentKind, DeclValues, Language, PropInfo, SourceFile, StateDecls, TokenRef, VariantInfo } from '../types'
import type { ClassRules, VarDef } from './style'

/** Bump when the shape or the extraction rules change, so stale cache entries are re-parsed */
export const ANALYSIS_VERSION = 15

/** One JSX element (or equivalent render edge) whose tag is a binding rather than an HTML element */
export interface JsxUse {
  /** Tag as written, e.g. `Tabs.List` */
  tag: string
  /** Local binding at the root of the tag, e.g. `Tabs` */
  root: string
  /** Member path after the root, e.g. `['List']` */
  members: string[]
  line: number
  column: number
  props: string[]
  /** Not JSX: `hoc` wrapping, `route` config (`component: X`), or a Vue template tag with no local binding that the linker looks up among global registrations */
  via?: 'hoc' | 'route' | 'global'
}

export interface ImportRecord {
  source: string
  kind: 'default' | 'named' | 'namespace'
  /** Imported name for `named` */
  imported?: string
  local: string
  typeOnly?: boolean
}

export interface ExportRecord {
  /** Exported name; `default` for the default export; `*` for `export * from` */
  name: string
  /** Local binding, for exports of something declared or imported in this file */
  local?: string
  /** Re-export source */
  from?: string
  /** Name in the source module for re-exports; `*` for a namespace re-export */
  imported?: string
}

export interface LazyBinding { local: string; source: string; named?: string; line: number; column: number }

export interface RouteRecord {
  path: string
  line: number
  /** Binding the route renders, when visible */
  target?: { root: string; members: string[] }
}

export interface FileA11y {
  rule: string
  wcag: string
  severity: A11ySeverity
  line: number
  column: number
  /** Index into `components`, when the finding sits inside one */
  comp?: number
  message: string
  suggestion: string
  snippet: string
}

export interface ComponentAnalysis {
  name: string
  line: number
  column: number
  kind: ComponentKind
  loc: number
  props: PropInfo[]
  /** prop name → imported type name whose literal values the linker may resolve */
  propTypeRefs?: Record<string, string>
  /** Imported props types (interfaces or aliases) the linker should merge in */
  propsRefs?: string[]
  variants: VariantInfo[]
  hooks: string[]
  elements: Record<string, number>
  tokens: TokenRef[]
  jsx: JsxUse[]
  /** Vue: local bindings this component mixes in (`mixins: [A]`, `extends: B`); the linker merges their props */
  mixins?: string[]
  /** Class names, own declarations and semantic attributes; resolved against stylesheets by the linker */
  style?: StyleFacts
  semantics?: string[]
  /** Other local names that resolve to this component (`const Fancy = memo(Plain)`) */
  aliases?: string[]
  /** Text of an `@deprecated` JSDoc tag above the definition */
  deprecated?: string
  fingerprint: string
  /** Number of JSX elements in the definition; duplicates ignore trivially small components */
  jsxCount: number
  status: AnalysisStatus
  notes: string[]
}

/** What one component's source says about its look, before stylesheets are matched */
export interface StyleFacts {
  /** Class tokens written in class contexts, utility prefixes kept (`hover:bg-blue-600`); a token ending in `-` is a prefix from a template (`btn-${variant}`) */
  classes: string[]
  /** CSS module members read in class contexts: import binding → keys (`*` when the key is computed) */
  moduleKeys?: Record<string, string[]>
  /** styled-components / emotion template declarations */
  styled?: StateDecls
  /** Static `style` / `sx` object entries */
  inline?: DeclValues
  /** Vue: class rules and variables of the file's own <style> blocks */
  ownRules?: ClassRules
  ownVars?: Record<string, string>
  /** Vue: classes on the template's outermost element; absent when the root is not known */
  rootClasses?: string[]
  /** Vue: the outermost element's static style attribute */
  rootInline?: DeclValues
  /** Vue: names read in `:class` bindings, and those on the outermost element; a prop among them adds its default classes */
  classProps?: string[]
  rootClassProps?: string[]
  /** Vue: classes on the outermost element's direct children, and names bound there; used when the root is only a wrapper */
  nearClasses?: string[]
  nearClassProps?: string[]
}

/** A Vue options object (a component definition or a mixin) as other files see it, for mixin merging */
export interface VueOptions {
  props: PropInfo[]
  /** Props whose values come from a `validator` */
  validator?: string[]
  propTypeRefs?: Record<string, string>
  /** Local bindings this object itself mixes in */
  mixins?: string[]
  notes: string[]
  partial: boolean
}

/** Exported literal-union aliases and enums, so a prop typed with an imported name can still list its values */
export interface TypeValues { values: string[]; kind: 'union' | 'enum' }

export interface FileAnalysis {
  v: number
  language: Language
  parsed: boolean
  error?: string
  /** Set when the file is recognised but not analysed */
  unsupported?: string
  /** Non-fatal syntax problems the parser recovered from */
  recovered?: string
  imports: ImportRecord[]
  exports: ExportRecord[]
  components: ComponentAnalysis[]
  /** JSX rendered outside any component (entry files, route tables, render helpers) */
  jsx: JsxUse[]
  lazy: LazyBinding[]
  /** Other `import('./x')` calls */
  dynamicImports: string[]
  /** Imported or local component names referenced as plain values (passed around, not rendered here) */
  valueRefs: string[]
  /** `Owner.Member = X` and objects of components: owner → member → local name */
  members: Record<string, Record<string, string>>
  routes: RouteRecord[]
  styleImports: string[]
  /** Token references of a stylesheet, attributed by the linker to components whose file imports it */
  tokens: TokenRef[]
  typeValues: Record<string, TypeValues>
  /** Local interfaces and object type aliases, by name, for props types imported elsewhere */
  propTypes: Record<string, { props: PropInfo[]; propTypeRefs?: Record<string, string>; notes: string[]; partial: boolean }>
  a11y: FileA11y[]
  /** Global component registrations: `app.component('MyButton', MyButton)`, `Vue.component(…)` */
  registrations?: Array<{ name: string; local: string; line: number }>
  /** Stylesheets: class rules by the class names they select, and `--var` / `$var` definitions */
  classRules?: ClassRules
  /** Keys of `classRules` that have a rule of their own, not only inside another selector */
  classRulesBare?: string[]
  customProps?: Record<string, string>
  /** Every variable definition in the file with its selector and line (stylesheets and Vue <style> blocks) */
  tokenDefs?: VarDef[]
  /** CSS module imports: local binding → source (`import styles from './Button.module.css'`) */
  styleBindings?: Record<string, string>
  /** Vue options objects defined at the top level, by local binding, so components that mix them in get their props */
  vueOptions?: Record<string, VueOptions>
}

export function emptyAnalysis(language: Language): FileAnalysis {
  return {
    v: ANALYSIS_VERSION, language, parsed: false, imports: [], exports: [], components: [], jsx: [], lazy: [], dynamicImports: [],
    valueRefs: [], members: {}, routes: [], styleImports: [], tokens: [], typeValues: {}, propTypes: {}, a11y: [],
  }
}

/** A language front end. Add another implementation (Vue, Svelte) and register it in `analyzers.ts`. */
export interface LanguageAnalyzer {
  id: string
  /** Lower-case file extensions this analyzer handles, with the dot */
  extensions: string[]
  /** Must not throw, and must never execute the code: parse errors are returned in `error` */
  analyze(file: SourceFile): FileAnalysis
}
