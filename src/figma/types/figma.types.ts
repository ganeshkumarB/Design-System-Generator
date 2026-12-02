/**
 * Figma workflow contract. Local import/export, mapping and sync work on JSON
 * files and the stored design system; nothing here talks to Figma directly.
 * Native variables are created only by the separate plugin in `figma-plugin/`.
 */
import type { TokenCategory } from '../../engine/tokenModel'

export type FigmaVariableType = 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN'

export type TokenFormat = 'w3c' | 'tokens-studio' | 'json' | 'css'

export interface FigmaExportOptions {
  format: TokenFormat
  categories: TokenCategory[]
  /** Theme ids to include as modes/sets; the base theme is always included */
  themeIds: string[]
  /** Group renames: original top-level group → exported name (e.g. color → colour) */
  groupNames: Record<string, string>
  /** Tokens Studio: emit $themes and $metadata */
  includeThemesConfig: boolean
}

export interface ExportResult {
  format: TokenFormat
  filename: string
  mime: string
  content: string
  tokenCount: number
  /** Format-specific caveats to show the user */
  limitations: string[]
}

/* ------------------------------------------------------------------ import */

export type ParsedTokenType = 'color' | 'dimension' | 'fontFamily' | 'fontWeight' | 'number' | 'shadow' | 'typography' | 'opacity' | 'border' | 'other'

export interface ParsedToken {
  /** Dot path as found, e.g. `color.primary.500` or `global.brand.primary` */
  path: string
  value: string
  type: ParsedTokenType
  description?: string
  /** Original `{alias}` when the value referenced another token */
  alias?: string
  /** Set/theme the token came from (Tokens Studio sets, W3C theme groups) */
  set?: string
}

export type DetectedFormat = 'w3c' | 'tokens-studio' | 'dsg-app' | 'dsg-system' | 'flat-json' | 'unknown'

export interface ImportValidation {
  valid: boolean
  errors: string[]
  warnings: string[]
  format: DetectedFormat
}

export interface ImportConflict { path: string; incoming: string; existing: string; existingPath: string }

/** The user's mapping decision for each incoming top-level group */
export type GroupTarget = TokenCategory | 'semantic' | 'ignore'

export interface ImportReview {
  format: DetectedFormat
  tokens: ParsedToken[]
  duplicates: Array<{ path: string; values: string[] }>
  missingValues: string[]
  unresolvedAliases: string[]
  conflicts: ImportConflict[]
  /** Proposed mapping per top-level group */
  groupMapping: Record<string, GroupTarget>
  /** Tokens that will be applied as-is to existing paths */
  matched: number
  /** Tokens with no destination in the system */
  unmatched: number
}

export type ConflictChoice = 'keep-existing' | 'use-incoming' | 'rename-incoming'

export interface ImportDecisions {
  groupMapping: Record<string, GroupTarget>
  conflicts: Record<string, ConflictChoice>
  /** Apply themes by mode/set name → theme id */
  themeMap: Record<string, string>
}

export interface ApplyResult { applied: number; skipped: number; created: number; changes: ChangeRecord[] }

/* ------------------------------------------------------------------ variable mapping */

export type MappingStatus = 'mapped' | 'alias' | 'unsupported' | 'needs-review' | 'manual'

export interface FigmaVariableMapping {
  id: string
  sourcePath: string
  /** Figma name with slashes for grouping, e.g. `color/primary/500` */
  figmaName: string
  type: FigmaVariableType
  collection: string
  /** Mode name → raw value (hex, number, string) */
  modes: Record<string, string | number | boolean>
  /** When the variable should alias another variable instead of carrying a value */
  aliasOf?: string
  status: MappingStatus
  note?: string
}

export interface FigmaCollectionDef { id: string; name: string; modes: string[]; variableIds: string[]; description: string }

export type NamingConvention = 'slash' | 'dot' | 'kebab'

export interface VariableMappingPlan {
  convention: NamingConvention
  collections: FigmaCollectionDef[]
  variables: FigmaVariableMapping[]
  unsupported: Array<{ path: string; reason: string }>
  counts: Record<FigmaVariableType, number>
}

/* ------------------------------------------------------------------ component mapping */

export type ComponentMappingStatus = 'mapped' | 'missing' | 'inconsistent'

export interface ComponentMappingRow {
  componentId: string
  name: string
  /** Proposed Figma component name, e.g. `Button/Primary` */
  figmaName: string
  category: string
  variantProperties: Record<string, string[]>
  sizes: string[]
  states: string[]
  tokenDependencies: string[]
  status: ComponentMappingStatus
  issues: string[]
  /** Where the component is defined */
  origin: 'studio' | 'generator'
}

/* ------------------------------------------------------------------ sync and history */

export interface TokenSnapshot {
  id: string
  name: string
  source: 'local' | 'figma-import' | 'tokens-studio' | 'w3c' | 'manual'
  createdAt: string
  systemId: string
  /** Flat token map, path → value (resolved for the base theme), plus type */
  tokens: Record<string, { value: string; type: string }>
  /** Per theme semantic maps when present */
  themes?: Record<string, Record<string, string>>
}

export type DiffKind = 'added' | 'modified' | 'deleted' | 'renamed' | 'conflict' | 'unchanged'

export interface TokenDiff {
  path: string
  kind: DiffKind
  local: string | null
  remote: string | null
  /** For renames: the path the token had on the other side */
  renamedFrom?: string
  type?: string
}

export interface DiffResult { entries: TokenDiff[]; counts: Record<DiffKind, number>; localName: string; remoteName: string }

export type Resolution = 'accept-local' | 'accept-remote' | 'ignore' | 'manual'

export interface ResolutionSet { [path: string]: { choice: Resolution; manualValue?: string } }

export interface ChangeRecord {
  id: string
  at: string
  systemId: string
  path: string
  previous: string | null
  next: string | null
  source: 'local-edit' | 'import' | 'sync' | 'restore' | 'quick-fix' | 'generate'
  action: string
  snapshotId?: string
}
