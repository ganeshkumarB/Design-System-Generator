/**
 * Scan orchestration. Phase one analyses each file (cacheable by content hash); phase two links all
 * analyses. Works the same in a Web Worker and in Node: input is text, output is data.
 */
import type { FileRecord, ScanCache, ScanOptions, ScanOutput, ScanResult, SourceFile } from '../types'
import { ANALYSIS_VERSION, emptyAnalysis, type FileAnalysis } from './analysis'
import { analyzerFor } from './analyzers'
import { MAX_FILE_BYTES, UNSUPPORTED_EXTENSIONS, isConfigPath, isExcludedPath, isTestPath, languageOf } from './excludes'
import { link, type LinkFile } from './link'
import type { ConfigFile } from './resolve'
import { collapse, extname, hashContent, nextTick, normalizePath, utf8Length } from './util'

const YIELD_EVERY_MS = 40

function isAnalysis(value: unknown): value is FileAnalysis {
  return !!value && typeof value === 'object' && (value as FileAnalysis).v === ANALYSIS_VERSION && Array.isArray((value as FileAnalysis).components)
}

export async function scanFiles(files: SourceFile[], options: ScanOptions): Promise<ScanOutput> {
  const started = Date.now()
  const progress = options.onProgress ?? (() => {})
  const previous = options.cache ?? {}
  const cache: ScanCache = {}
  const records: FileRecord[] = []
  const unsupported: ScanResult['unsupported'] = []
  const warnings: string[] = []
  const configs: ConfigFile[] = []
  const linkFiles: LinkFile[] = []
  let skipped = 0
  let cachedFiles = 0
  let recovered = 0

  // Reading: normalise paths, apply excludes, set aside configuration and unsupported languages
  progress({ phase: 'reading', done: 0, total: files.length })
  const byPath = new Map<string, SourceFile>()
  for (const f of files) byPath.set(normalizePath(f.path), f)
  const candidates: Array<{ path: string; content: string; bytes: number }> = []
  for (const [path, f] of byPath) {
    if (isExcludedPath(path, options.exclude)) { skipped++; continue }
    if (isConfigPath(path)) { configs.push({ path, content: f.content }); continue }
    const reason = UNSUPPORTED_EXTENSIONS[extname(path)]
    if (reason) { unsupported.push({ path, reason }); skipped++; continue }
    if (!analyzerFor(path)) { skipped++; continue }
    const bytes = utf8Length(f.content)
    if (bytes > MAX_FILE_BYTES) {
      unsupported.push({ path, reason: `File is ${Math.round(bytes / 1024)} KB, above the ${Math.round(MAX_FILE_BYTES / 1024)} KB limit, and was skipped` })
      skipped++
      continue
    }
    candidates.push({ path, content: f.content, bytes })
  }
  candidates.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  progress({ phase: 'reading', done: files.length, total: files.length })

  // Phase one: per-file analysis, reused from the cache when the content hash is unchanged
  let lastYield = Date.now()
  for (let i = 0; i < candidates.length; i++) {
    const { path, content, bytes } = candidates[i]
    const hash = hashContent(content)
    const hit = previous[path]
    let analysis: FileAnalysis
    let cached = false
    if (hit && hit.hash === hash && isAnalysis(hit.analysis)) {
      analysis = hit.analysis
      cached = true
      cachedFiles++
    } else {
      const analyzer = analyzerFor(path)!
      try {
        analysis = analyzer.analyze({ path, content })
      } catch (e) {
        analysis = emptyAnalysis(languageOf(path))
        analysis.error = `Analysis failed: ${collapse(e instanceof Error ? e.message : String(e), 160)}`
      }
    }
    cache[path] = { hash, analysis }
    const record: FileRecord = { path, hash, language: languageOf(path), bytes, parsed: analysis.parsed }
    if (analysis.error) record.error = analysis.error
    if (cached) record.cached = true
    records.push(record)
    if (analysis.unsupported) { unsupported.push({ path, reason: analysis.unsupported }); skipped++ }
    if (analysis.recovered) recovered++
    linkFiles.push({ path, analysis, isTest: isTestPath(path) })
    if ((i & 7) === 7 || i === candidates.length - 1) {
      const now = Date.now()
      if (now - lastYield >= YIELD_EVERY_MS || i === candidates.length - 1) {
        progress({ phase: 'parsing', done: i + 1, total: candidates.length, file: path })
        await nextTick()
        lastYield = Date.now()
      }
    }
  }
  const failed = records.filter((r) => r.error).length
  if (failed) warnings.push(`${failed} file${failed === 1 ? '' : 's'} could not be parsed and ${failed === 1 ? 'is' : 'are'} missing from the inventory; see the file list for the errors.`)
  if (recovered) warnings.push(`${recovered} file${recovered === 1 ? '' : 's'} had syntax problems the parser recovered from; results for ${recovered === 1 ? 'it' : 'them'} may be incomplete.`)

  // Phase two: link
  progress({ phase: 'linking', done: 0, total: 1 })
  await nextTick()
  const linked = link(linkFiles, configs)
  warnings.push(...linked.warnings)
  const partial = linked.components.filter((c) => c.status !== 'analyzed').length
  if (partial) warnings.push(`${partial} component${partial === 1 ? ' is' : 's are'} only partially analysed (props defined in other packages or wrapped by higher-order components); see each component's notes.`)

  const result: ScanResult = {
    $format: 'dsg-scan',
    version: 1,
    id: `scan-${started.toString(36)}-${hashContent(records.map((r) => r.path + r.hash).join('\n')).slice(0, 6)}`,
    createdAt: new Date(started).toISOString(),
    source: options.source,
    stats: {
      files: records.length,
      parsedFiles: records.filter((r) => r.parsed).length,
      skippedFiles: skipped,
      components: linked.components.length,
      exportedComponents: linked.components.filter((c) => c.exported).length,
      usages: linked.components.reduce((n, c) => n + c.usageCount, 0),
      modules: linked.modules.length,
      duplicateGroups: linked.duplicates.length,
      unused: linked.unused.length,
      cachedFiles,
      durationMs: 0,
    },
    files: records,
    components: linked.components,
    modules: linked.modules,
    duplicates: linked.duplicates,
    unused: linked.unused,
    a11y: linked.a11y,
    unsupported,
    warnings,
    tokens: linked.tokens,
    packages: linked.packages,
  }
  result.stats.durationMs = Date.now() - started
  progress({ phase: 'done', done: candidates.length, total: candidates.length })
  return { result, cache }
}
