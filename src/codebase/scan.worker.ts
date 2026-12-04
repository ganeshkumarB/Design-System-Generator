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
  /** One archive, or several scanned as one codebase: the first keeps its paths, the others sit under their archive name */
  | { type: 'zip'; archives: Array<{ name: string; buffer: ArrayBuffer }>; cache?: ScanCache }
  | { type: 'github'; repo: GithubRef; cache?: ScanCache }

/** Total source text accepted per scan; beyond this the local scanner is the right tool */
const MAX_TOTAL_BYTES = 80 * 1024 * 1024
const MAX_FILES = 12000
const MAX_GITHUB_FILES = 3000

// The engine decides what a reader loads: source, the config files it resolves aliases from, and unsupported languages it reports
const post = (message: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(message)
const progress = (p: ScanProgress) => post({ type: 'progress', progress: p })

async function fromZips(archives: Array<{ name: string; buffer: ArrayBuffer }>): Promise<SourceFile[]> {
  const label = archives.map((a) => a.name).join(' and ')
  const plans = archives.map((a, index) => {
    const all = listZip(a.buffer).filter((e) => !e.directory)
    const root = commonRoot(all.map((e) => e.path))
    const wanted = all.filter((e) => { const path = e.path.slice(root.length); return shouldReadPath(path) && e.size <= MAX_FILE_BYTES })
    if (!wanted.length) throw new Error(`No source files the scanner can read were found in ${a.name}.`)
    return { ...a, root, wanted, mount: index === 0 ? '' : mountName(a.name) }
  })
  // A second archive sits in a folder named after it; a clash with the first archive's own folders gets a suffix
  const taken = new Set(plans[0].wanted.map((e) => e.path.slice(plans[0].root.length).split('/')[0]))
  for (const p of plans.slice(1)) {
    let m = p.mount, n = 2
    while (taken.has(m)) m = `${p.mount}-${n++}`
    p.mount = m
    taken.add(m)
  }
  const count = plans.reduce((n, p) => n + p.wanted.length, 0)
  if (count > MAX_FILES) throw new Error(`${label} hold ${count.toLocaleString()} source files. Up to ${MAX_FILES.toLocaleString()} files are read in the browser; use the local scanner for this project.`)
  const total = plans.reduce((n, p) => n + p.wanted.reduce((m, e) => m + e.size, 0), 0)
  if (total > MAX_TOTAL_BYTES) throw new Error(`${label} hold ${Math.round(total / 1048576)} MB of source. Use the local scanner for projects this large.`)
  const decoder = new TextDecoder('utf-8')
  const files: SourceFile[] = []
  for (const p of plans) {
    for (const entry of p.wanted) {
      const rel = entry.path.slice(p.root.length)
      const path = p.mount ? `${p.mount}/${rel}` : rel
      files.push({ path, content: decoder.decode(await readZipEntry(p.buffer, entry)) })
      if (files.length % 25 === 0) progress({ phase: 'reading', done: files.length, total: count, file: path })
    }
  }
  return files
}

/** Folder a second archive is placed in: its file name without `.zip`, safe as a path segment */
function mountName(name: string): string {
  return name.replace(/\.zip$/i, '').trim().replace(/[\/\\]+/g, '-') || 'archive'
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
      files = await fromZips(request.archives)
      source = { kind: 'zip', label: request.archives.map((a) => a.name.replace(/\.zip$/i, '')).join(' + ') }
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
