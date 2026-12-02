/**
 * Figma workflow engines: export, import, sync, mapping and history. Pure
 * TypeScript; the UI and store sit on top. Native Figma variables are created
 * by the separate plugin in `figma-plugin/`.
 */
export type * from './types/figma.types'

export { exportTokens, defaultExportOptions, previewTree, FORMAT_INFO } from './export/figmaTokenExporter'
export { exportW3c, fullW3cTree } from './export/w3cTokenExporter'
export { exportTokensStudio, shadowToTokensStudio, parseShadowLayer, splitShadowLayers } from './export/tokensStudioExporter'

export { detectFormat, parseTokens, normalizeColor, normalizeType, shadowObjectToCss, type ParseOutput } from './import/figmaTokenImporter'
export { validateImport } from './import/tokenValidator'
export { reviewImport, applyImport, proposeGroupTarget, proposeThemeMap, toSystemPath, customNameFor, writeValueFor } from './import/tokenMapper'

export { snapshotFromSystem, snapshotFromTokens, diffSnapshots, diffThreeWay, flattenSnapshot, normalizeSetName } from './sync/diffEngine'
export { defaultResolutions, resolve, DEFAULT_RESOLUTION, type Resolved } from './sync/conflictResolver'
export { applySync, shadeReferenceFor } from './sync/syncEngine'

export { planVariables, renameVariable, moveToCollection, setStatus, figmaName, variableId, COLLECTION } from './mapping/variableMapper'
export { mapComponents, generatedTokenDependencies } from './mapping/componentMapper'

export { diffSystems, summarizeChanges, changeStats, changeReportMarkdown, changeReportJson, ChangeLog, memoryChangeLog, CHANGES_KEY, SNAPSHOTS_KEY, MAX_RECORDS, MAX_SNAPSHOTS, type ChangeSummary } from './history/changeTracker'
