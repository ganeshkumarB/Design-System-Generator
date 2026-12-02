/**
 * Minimal ambient declarations for the subset of the Figma Plugin API this
 * plugin uses, plus the UI ↔ sandbox message protocol. Kept here so the
 * plugin typechecks without `@figma/plugin-typings`; swap in the official
 * typings (`npm i -D @figma/plugin-typings` and remove the `Figma*`
 * declarations below) when the surface grows.
 */

/* ------------------------------------------------------------------ message protocol */

/** One token as the UI sends it: already flattened and alias-resolved where possible */
interface PluginToken {
  /** Dot path, e.g. `color.primary.500` */
  path: string
  /** Literal value (`#rrggbb`, number, string) or an unresolved `{alias}` */
  value: string | number
  type: 'color' | 'dimension' | 'fontFamily' | 'fontWeight' | 'number' | 'opacity' | 'border' | 'shadow' | 'typography' | 'other'
  /** Mode/theme the value belongs to (Tokens Studio theme set or W3C theme group); omitted for mode-independent tokens */
  mode?: string
}

interface ImportTokensMessage { type: 'import-tokens'; tokens: PluginToken[]; collectionName: string; modes: string[]; dryRun: boolean }
interface ReadSelectionMessage { type: 'read-selection' }
interface ApplyToSelectionMessage { type: 'apply-to-selection'; collectionName: string }
interface CloseMessage { type: 'close' }
type UiToPlugin = ImportTokensMessage | ReadSelectionMessage | ApplyToSelectionMessage | CloseMessage

interface ImportResult {
  type: 'import-result'
  dryRun: boolean
  created: number
  updated: number
  skipped: number
  unsupported: number
  aliases: number
  messages: string[]
}
interface SelectionReport {
  type: 'selection-report'
  nodes: Array<{ id: string; name: string; nodeType: string; fills: string[]; strokes: string[]; cornerRadius: number | null; fontSize: number | null; itemSpacing: number | null; bound: string[] }>
}
interface ApplyResultMessage { type: 'apply-result'; bound: number; skipped: number; messages: string[] }
interface ErrorMessage { type: 'error'; message: string }
type PluginToUi = ImportResult | SelectionReport | ApplyResultMessage | ErrorMessage

/* ------------------------------------------------------------------ Figma API subset */

type FigmaVariableResolvedType = 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN'
interface FigmaRGB { r: number; g: number; b: number }
interface FigmaRGBA extends FigmaRGB { a: number }
interface FigmaVariableAlias { type: 'VARIABLE_ALIAS'; id: string }
type FigmaVariableValue = boolean | string | number | FigmaRGB | FigmaRGBA | FigmaVariableAlias

interface FigmaVariableMode { modeId: string; name: string }

interface FigmaVariableCollection {
  readonly id: string
  name: string
  readonly modes: FigmaVariableMode[]
  readonly defaultModeId: string
  readonly variableIds: string[]
  addMode(name: string): string
  renameMode(modeId: string, newName: string): void
  remove(): void
}

type FigmaVariableBindableNodeField = 'topLeftRadius' | 'topRightRadius' | 'bottomLeftRadius' | 'bottomRightRadius' | 'itemSpacing' | 'paddingLeft' | 'paddingRight' | 'paddingTop' | 'paddingBottom' | 'width' | 'height' | 'strokeWeight' | 'opacity' | 'counterAxisSpacing'

interface FigmaVariable {
  readonly id: string
  name: string
  description: string
  readonly variableCollectionId: string
  readonly resolvedType: FigmaVariableResolvedType
  readonly valuesByMode: { [modeId: string]: FigmaVariableValue }
  setValueForMode(modeId: string, value: FigmaVariableValue): void
  remove(): void
}

interface FigmaSolidPaint { type: 'SOLID'; color: FigmaRGB; opacity?: number; visible?: boolean; boundVariables?: { color?: FigmaVariableAlias } }
interface FigmaOtherPaint { type: 'GRADIENT_LINEAR' | 'GRADIENT_RADIAL' | 'GRADIENT_ANGULAR' | 'GRADIENT_DIAMOND' | 'IMAGE' | 'VIDEO'; visible?: boolean }
type FigmaPaint = FigmaSolidPaint | FigmaOtherPaint

declare const figma: {
  readonly currentPage: { readonly selection: ReadonlyArray<FigmaSceneNode> }
  readonly ui: {
    postMessage(message: PluginToUi): void
    onmessage: ((message: UiToPlugin) => void | Promise<void>) | undefined
  }
  readonly variables: {
    getLocalVariableCollectionsAsync(): Promise<FigmaVariableCollection[]>
    getLocalVariablesAsync(type?: FigmaVariableResolvedType): Promise<FigmaVariable[]>
    getVariableByIdAsync(id: string): Promise<FigmaVariable | null>
    createVariableCollection(name: string): FigmaVariableCollection
    createVariable(name: string, collection: FigmaVariableCollection, resolvedType: FigmaVariableResolvedType): FigmaVariable
    createVariableAlias(variable: FigmaVariable): FigmaVariableAlias
    setBoundVariableForPaint(paint: FigmaSolidPaint, field: 'color', variable: FigmaVariable | null): FigmaSolidPaint
  }
  showUI(html: string, options?: { width?: number; height?: number; themeColors?: boolean; title?: string }): void
  closePlugin(message?: string): void
  notify(message: string, options?: { error?: boolean; timeout?: number }): void
}

/** Loose scene node: every property we touch is optional because node types differ */
interface FigmaSceneNode {
  readonly id: string
  name: string
  readonly type: string
  fills?: ReadonlyArray<FigmaPaint> | symbol
  strokes?: ReadonlyArray<FigmaPaint>
  cornerRadius?: number | symbol
  topLeftRadius?: number
  fontSize?: number | symbol
  itemSpacing?: number
  layoutMode?: 'NONE' | 'HORIZONTAL' | 'VERTICAL'
  readonly boundVariables?: { [field: string]: FigmaVariableAlias | FigmaVariableAlias[] | undefined }
  setBoundVariable?(field: FigmaVariableBindableNodeField, variable: FigmaVariable | null): void
}

/** Injected by Figma at build time from the manifest's `ui` file */
declare const __html__: string
