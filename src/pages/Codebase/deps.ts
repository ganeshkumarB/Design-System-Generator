/**
 * The one place the Codebase pages import the scan engine and the ingest layer from,
 * so the pages depend on a single seam.
 */
export { diffScans, inventoryCsv, inventoryJson, inventoryMarkdown } from '../../codebase/engine'
export { AGENT_COMMAND, importAgentScan, parseGithubInput, scanGithub, scanZip, type IngestHandle } from '../../codebase/ingest'
