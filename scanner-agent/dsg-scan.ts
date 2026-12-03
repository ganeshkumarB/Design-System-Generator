/**
 * dsg-scan: local scanning agent for Product Codebase Intelligence.
 *
 * Walks a project folder, reads source files as text and runs the same static analysis engine the app
 * uses. It makes no network requests and never executes, imports or evaluates project code. The output
 * is a `dsg-scan` JSON file that the Design System Generator app imports.
 */
import { lstat, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { argv, exit, stderr, stdout } from 'node:process'
import type { ScanCache, ScanResult, SourceFile } from '../src/codebase/types'
import { MAX_FILE_BYTES, isExcludedPath, scanFiles, shouldReadPath } from '../src/codebase/engine/index'

const HELP = `dsg-scan: static component inventory for React/TypeScript projects

Usage
  node dsg-scan.mjs <project-dir> [options]

Options
  -o, --out <file>       Where to write the scan JSON (default: ./dsg-scan.json)
  --exclude <pattern>    Extra folder name, path prefix or glob to skip; repeatable
  --cache <file>         Keep per-file analyses here so the next run only re-parses changed files
  --quiet                Print nothing but errors
  -h, --help             Show this help

The scan reads files as text only. Nothing is executed and nothing leaves this machine.
Import the resulting JSON in Design System Generator → Codebase → Import scan.`

interface Args { dir?: string; out: string; exclude: string[]; cache?: string; quiet: boolean; help: boolean }

function parseArgs(list: string[]): Args {
  const args: Args = { out: 'dsg-scan.json', exclude: [], quiet: false, help: false }
  for (let i = 0; i < list.length; i++) {
    const a = list[i]
    const value = (): string => {
      const v = a.includes('=') ? a.slice(a.indexOf('=') + 1) : list[++i]
      if (v === undefined || v === '') throw new Error(`Option ${a.split('=')[0]} needs a value`)
      return v
    }
    const flag = a.split('=')[0]
    if (flag === '-h' || flag === '--help') args.help = true
    else if (flag === '-o' || flag === '--out') args.out = value()
    else if (flag === '--exclude') args.exclude.push(value())
    else if (flag === '--cache') args.cache = value()
    else if (flag === '--quiet') args.quiet = true
    else if (a.startsWith('-')) throw new Error(`Unknown option ${a}`)
    else if (args.dir === undefined) args.dir = a
    else throw new Error(`Unexpected argument ${a}`)
  }
  return args
}

interface Walked { files: SourceFile[]; oversized: Array<{ path: string; bytes: number }>; skipped: number; unreadable: string[] }

/** Collects readable source files. Excluded folders are pruned before descending; symlinks are not followed. */
async function walk(root: string, exclude: string[]): Promise<Walked> {
  const out: Walked = { files: [], oversized: [], skipped: 0, unreadable: [] }
  const visit = async (abs: string, rel: string): Promise<void> => {
    let entries
    try { entries = await readdir(abs, { withFileTypes: true }) } catch { out.unreadable.push(rel || '.'); return }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    for (const entry of entries) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name
      const childAbs = join(abs, entry.name)
      if (entry.isSymbolicLink()) { out.skipped++; continue }
      if (entry.isDirectory()) {
        if (isExcludedPath(childRel, exclude)) { out.skipped++; continue }
        await visit(childAbs, childRel)
      } else if (entry.isFile()) {
        if (!shouldReadPath(childRel, exclude)) { out.skipped++; continue }
        try {
          const info = await lstat(childAbs)
          if (info.size > MAX_FILE_BYTES) { out.oversized.push({ path: childRel, bytes: info.size }); continue }
          const content = await readFile(childAbs, 'utf8')
          if (content.includes('\u0000')) { out.skipped++; continue }
          out.files.push({ path: childRel, content })
        } catch { out.unreadable.push(childRel) }
      }
    }
  }
  await visit(root, '')
  return out
}

async function readCache(path: string): Promise<ScanCache | undefined> {
  try {
    const json = JSON.parse(await readFile(path, 'utf8')) as { $format?: string; version?: number; cache?: ScanCache }
    return json.$format === 'dsg-scan-cache' && json.version === 1 && json.cache && typeof json.cache === 'object' ? json.cache : undefined
  } catch { return undefined }
}

function summary(result: ScanResult, outPath: string, cachePath: string | undefined): string {
  const s = result.stats
  const count = <T,>(list: T[], key: (x: T) => string): string => {
    const tally = new Map<string, number>()
    for (const x of list) tally.set(key(x), (tally.get(key(x)) ?? 0) + 1)
    return [...tally].map(([k, n]) => `${n} ${k}`).join(', ') || 'none'
  }
  const lines = [
    `Scanned ${result.source.label} in ${(s.durationMs / 1000).toFixed(2)} s`,
    `  Files        ${s.parsedFiles} analysed of ${s.files} (${s.cachedFiles} reused from cache, ${s.skippedFiles} skipped)`,
    `  Components   ${s.components} (${s.exportedComponents} exported), ${s.usages} usages`,
    `  Modules      ${s.modules}`,
    `  Duplicates   ${s.duplicateGroups} groups (${count(result.duplicates, (d) => d.reason)})`,
    `  Unused       ${s.unused} (${count(result.unused, (u) => `${u.confidence} confidence`)})`,
    `  A11y         ${result.a11y.length} findings (${count(result.a11y, (f) => f.severity)})`,
  ]
  if (result.unsupported.length) lines.push(`  Not analysed ${result.unsupported.length} files (see "unsupported" in the output)`)
  for (const w of result.warnings) lines.push(`  Note: ${w}`)
  lines.push(`Wrote ${outPath}`)
  if (cachePath) lines.push(`Cache ${cachePath}`)
  return lines.join('\n')
}

async function main(): Promise<number> {
  let args: Args
  try { args = parseArgs(argv.slice(2)) } catch (e) { stderr.write(`${(e as Error).message}\n\n${HELP}\n`); return 2 }
  if (args.help || !args.dir) { stdout.write(HELP + '\n'); return args.help ? 0 : 2 }
  const root = resolve(args.dir)
  try {
    if (!(await lstat(root)).isDirectory()) throw new Error('not a directory')
  } catch { stderr.write(`Cannot read project folder: ${root}\n`); return 1 }

  const log = (text: string) => { if (!args.quiet) stderr.write(text) }
  log(`Reading ${root}\n`)
  const walked = await walk(root, args.exclude)
  const cachePath = args.cache ? resolve(args.cache) : undefined
  const cache = cachePath ? await readCache(cachePath) : undefined

  const showProgress = !args.quiet && stderr.isTTY
  const output = await scanFiles(walked.files, {
    source: { kind: 'agent', label: basename(root) },
    exclude: args.exclude,
    cache,
    onProgress: (p) => { if (showProgress && p.phase !== 'reading') stderr.write(`\r${p.phase} ${p.done}/${p.total}      `) },
  })
  if (showProgress) stderr.write('\r' + ' '.repeat(40) + '\r')

  const result = output.result
  for (const big of walked.oversized) {
    result.unsupported.push({ path: big.path, reason: `File is ${Math.round(big.bytes / 1024)} KB, above the ${Math.round(MAX_FILE_BYTES / 1024)} KB limit, and was skipped` })
  }
  for (const path of walked.unreadable) result.unsupported.push({ path, reason: 'Could not be read (permissions or encoding)' })
  result.stats.skippedFiles += walked.skipped + walked.oversized.length + walked.unreadable.length

  const outPath = resolve(args.out)
  await mkdir(dirname(outPath), { recursive: true })
  await writeFile(outPath, JSON.stringify(result), 'utf8')
  if (cachePath) {
    await mkdir(dirname(cachePath), { recursive: true })
    await writeFile(cachePath, JSON.stringify({ $format: 'dsg-scan-cache', version: 1, cache: output.cache }), 'utf8')
  }
  if (!args.quiet) stdout.write(summary(result, outPath, cachePath) + '\n')
  return 0
}

main().then((code) => exit(code), (e) => { stderr.write(`dsg-scan failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); exit(1) })
