/// <reference lib="webworker" />
/**
 * Scans run here, off the main thread: reading the archive or downloading the
 * repository files, then static analysis. The worker only ever handles text.
 */
import { MAX_FILE_BYTES, scanFiles, shouldReadPath } from './engine'
import { commonRoot, listZip, readZipEntry } from './zip'
import { fetchRaw, fetchTree, type GithubRef } from './github'
import type { ScanCache, ScanProgress, ScanSource, SourceFile } from './types'

export type ScanRequest =
  | { type: 'zip'; name: string; buffer: ArrayBuffer; cache?: ScanCache }
  | { type: 'github'; repo: GithubRef; cache?: ScanCache }

/** Total source text accepted per scan; beyond this the local scanner is the right tool */
const MAX_TOTAL_BYTES = 80 * 1024 * 1024
const MAX_FILES = 12000
const MAX_GITHUB_FILES = 3000

// The engine decides what a reader loads: source, the config files it resolves aliases from, and unsupported languages it reports
const post = (message: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(message)
const progress = (p: ScanProgress) => post({ type: 'progress', progress: p })

async function fromZip(name: string, buffer: ArrayBuffer): Promise<SourceFile[]> {
  const all = listZip(buffer).filter((e) => !e.directory)
  const root = commonRoot(all.map((e) => e.path))
  const wanted = all.filter((e) => { const path = e.path.slice(root.length); return shouldReadPath(path) && e.size <= MAX_FILE_BYTES })
  if (!wanted.length) throw new Error(`No source files the scanner can read were found in ${name}.`)
  if (wanted.length > MAX_FILES) throw new Error(`${name} holds ${wanted.length.toLocaleString()} source files. Archives up to ${MAX_FILES.toLocaleString()} files are read in the browser; use the local scanner for this project.`)
  const total = wanted.reduce((n, e) => n + e.size, 0)
  if (total > MAX_TOTAL_BYTES) throw new Error(`${name} holds ${Math.round(total / 1048576)} MB of source. Use the local scanner for projects this large.`)
  const decoder = new TextDecoder('utf-8')
  const files: SourceFile[] = []
  for (let i = 0; i < wanted.length; i++) {
    const path = wanted[i].path.slice(root.length)
    files.push({ path, content: decoder.decode(await readZipEntry(buffer, wanted[i])) })
    if (i % 25 === 0) progress({ phase: 'reading', done: i, total: wanted.length, file: path })
  }
  return files
}

async function fromGithub(repo: GithubRef): Promise<{ files: SourceFile[]; source: ScanSource; warnings: string[] }> {
  progress({ phase: 'reading', done: 0, total: 0 })
  const tree = await fetchTree(repo)
  const wanted = tree.files.filter((f) => shouldReadPath(f.path) && f.size <= MAX_FILE_BYTES)
  if (!wanted.length) throw new Error('No source files the scanner can read were found in this repository.')
  if (wanted.length > MAX_GITHUB_FILES) throw new Error(`This repository has ${wanted.length.toLocaleString()} source files. Up to ${MAX_GITHUB_FILES.toLocaleString()} are downloaded in the browser; download it as a ZIP or use the local scanner instead.`)
  const files: SourceFile[] = new Array(wanted.length)
  let next = 0
  let done = 0
  const worker = async () => {
    while (next < wanted.length) {
      const i = next++
      files[i] = { path: wanted[i].path, content: await fetchRaw(repo, tree.sha, wanted[i].path) }
      done++
      if (done % 10 === 0) progress({ phase: 'reading', done, total: wanted.length, file: wanted[i].path })
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker))
  return {
    files,
    source: { kind: 'github', label: `${repo.owner}/${repo.name}`, repo: { owner: repo.owner, name: repo.name, ref: tree.ref, sha: tree.sha } },
    warnings: tree.truncated ? ['GitHub returned a shortened file list for this repository, so some files were not scanned. Use a ZIP upload or the local scanner for full coverage.'] : [],
  }
}

self.onmessage = async (event: MessageEvent<ScanRequest>) => {
  const request = event.data
  try {
    let files: SourceFile[]
    let source: ScanSource
    let warnings: string[] = []
    if (request.type === 'zip') {
      files = await fromZip(request.name, request.buffer)
      source = { kind: 'zip', label: request.name.replace(/\.zip$/i, '') }
    } else {
      ({ files, source, warnings } = await fromGithub(request.repo))
    }
    const output = await scanFiles(files, { source, cache: request.cache, onProgress: progress })
    if (warnings.length) output.result.warnings.unshift(...warnings)
    post({ type: 'done', output })
  } catch (e) {
    post({ type: 'error', message: e instanceof Error && e.message ? e.message : 'The scan failed for an unknown reason.' })
  }
}
