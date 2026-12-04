/**
 * The three ways a codebase gets in: a ZIP archive, a public GitHub
 * repository, or a scan file written by the local scanning agent. Archives and
 * repositories are read and analysed in a Web Worker; every path ends with the
 * result saved to the scan store.
 */
import type { ScanOutput, ScanProgress, ScanResult } from './types'
import { codebaseStore } from './store'
import { parseGithubInput } from './github'
import type { ScanRequest } from './scan.worker'
import { logActivity } from '../workspace/activity'

export { parseGithubInput }

export interface IngestHandle { promise: Promise<ScanResult>; cancel(): void }

/** The command users run in their project with the local scanning agent */
export const AGENT_COMMAND = 'node dsg-scan.mjs . -o dsg-scan.json'

/** Archives larger than this are not read in the browser */
export const MAX_ZIP_BYTES = 300 * 1024 * 1024

function finish(result: ScanResult) {
  logActivity({ kind: 'import', title: `Scanned ${result.source.label}`, detail: `${result.stats.components.toLocaleString()} components in ${result.stats.parsedFiles.toLocaleString()} files`, href: '#/cb-inventory' })
  return result
}

function run(prepare: () => Promise<{ request: ScanRequest; transfer: Transferable[] }>, onProgress: (p: ScanProgress) => void): IngestHandle {
  let worker: Worker | null = null
  let cancelled = false
  let rejectOuter: (e: Error) => void = () => undefined
  const promise = new Promise<ScanResult>((resolve, reject) => {
    rejectOuter = reject
    prepare().then(({ request, transfer }) => {
      if (cancelled) return
      worker = new Worker(new URL('./scan.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (event: MessageEvent<{ type: 'progress'; progress: ScanProgress } | { type: 'done'; output: ScanOutput } | { type: 'error'; message: string }>) => {
        const msg = event.data
        if (msg.type === 'progress') { onProgress(msg.progress); return }
        worker?.terminate()
        worker = null
        if (msg.type === 'error') { reject(new Error(msg.message)); return }
        codebaseStore.save(msg.output.result, msg.output.cache).then(() => resolve(finish(msg.output.result)), () => reject(new Error('The scan finished but could not be saved in this browser. Free some storage in Settings and scan again.')))
      }
      worker.onerror = (event) => { worker?.terminate(); worker = null; reject(new Error(event.message || 'The scan stopped unexpectedly.')) }
      worker.postMessage(request, transfer)
    }, (e) => reject(e instanceof Error ? e : new Error('The scan could not start.')))
  })
  return {
    promise,
    cancel() { cancelled = true; worker?.terminate(); worker = null; rejectOuter(new Error('Scan cancelled.')) },
  }
}

/**
 * Scans one archive, or several as one codebase (an app and the shared library it imports).
 * The largest archive keeps its paths, so re-imports of the app still line up; the others sit in a folder named after them.
 */
export function scanZip(input: File | File[], onProgress: (p: ScanProgress) => void): IngestHandle {
  // The largest archive is taken as the app; libraries are usually smaller
  const files = (Array.isArray(input) ? [...input] : [input]).sort((a, b) => b.size - a.size)
  return run(async () => {
    if (!files.length) throw new Error('Choose a .zip archive of the project.')
    for (const file of files) {
      if (!/\.zip$/i.test(file.name) && file.type !== 'application/zip' && file.type !== 'application/x-zip-compressed') throw new Error(`"${file.name}" is not a .zip archive.`)
      if (file.size > MAX_ZIP_BYTES) throw new Error(`${file.name} is ${Math.round(file.size / 1048576)} MB. Archives up to ${MAX_ZIP_BYTES / 1048576} MB are read in the browser; remove node_modules and build output before compressing, or use the local scanner.`)
    }
    onProgress({ phase: 'reading', done: 0, total: 0, file: files.map((f) => f.name).join(', ') })
    const archives = await Promise.all(files.map(async (f) => ({ name: f.name, buffer: await f.arrayBuffer() })))
    const cache = await codebaseStore.cacheFor({ kind: 'zip', label: files.map((f) => f.name.replace(/\.zip$/i, '')).join(' + ') })
    return { request: { type: 'zip', archives, cache }, transfer: archives.map((a) => a.buffer) }
  }, onProgress)
}

export function scanGithub(input: string, onProgress: (p: ScanProgress) => void): IngestHandle {
  return run(async () => {
    const repo = parseGithubInput(input)
    if (!repo) throw new Error('Enter a repository as owner/name, owner/name#branch or a github.com address.')
    const cache = await codebaseStore.cacheFor({ kind: 'github', label: `${repo.owner}/${repo.name}` })
    return { request: { type: 'github', repo, cache }, transfer: [] }
  }, onProgress)
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Structural check of a scan file before it is trusted with the UI */
export function validateScan(value: unknown): ScanResult {
  if (!isRecord(value) || value.$format !== 'dsg-scan') throw new Error('This is not a scan file. Import the JSON written by the local scanner.')
  if (value.version !== 1) throw new Error('This scan file was written by a newer scanner than this app understands.')
  for (const key of ['files', 'components', 'modules', 'duplicates', 'unused', 'a11y', 'unsupported', 'warnings']) {
    if (!Array.isArray(value[key])) throw new Error(`The scan file is incomplete: "${key}" is missing.`)
  }
  if (typeof value.id !== 'string' || typeof value.createdAt !== 'string' || !isRecord(value.source) || typeof value.source.label !== 'string' || !isRecord(value.stats)) throw new Error('The scan file is incomplete: its header is missing.')
  for (const c of value.components as unknown[]) {
    if (!isRecord(c) || typeof c.id !== 'string' || typeof c.name !== 'string' || typeof c.file !== 'string' || !Array.isArray(c.usages) || !Array.isArray(c.props)) throw new Error('The scan file is damaged: a component entry is malformed.')
  }
  return value as unknown as ScanResult
}

export async function importAgentScan(file: File): Promise<ScanResult> {
  if (file.size > 200 * 1024 * 1024) throw new Error('This scan file is larger than 200 MB and cannot be imported.')
  let parsed: unknown
  try { parsed = JSON.parse(await file.text()) } catch { throw new Error('The file is not valid JSON. Import the file written by the local scanner.') }
  const result = validateScan(parsed)
  try { await codebaseStore.save(result) } catch { throw new Error('The scan could not be saved in this browser. Free some storage in Settings and try again.') }
  return finish(result)
}
