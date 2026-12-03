/**
 * Product Codebase Intelligence: static analysis engine.
 * Pure and environment-agnostic: source text in, structured data out. Never executes the analysed code.
 */
export { scanFiles } from './scan'
export { diffScans, inventoryCsv, inventoryJson, inventoryMarkdown } from './report'
export { ANALYZABLE_EXTENSIONS, MAX_FILE_BYTES, UNSUPPORTED_EXTENSIONS, isConfigPath, isExcludedPath, isTestPath, shouldReadPath } from './excludes'
export { ANALYZERS } from './analyzers'
export { moduleOf } from './modules'
export type { LanguageAnalyzer, FileAnalysis } from './analysis'
