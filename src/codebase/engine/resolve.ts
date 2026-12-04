/**
 * Import resolution over the scanned file list: relative paths, tsconfig/jsconfig `baseUrl` and `paths`,
 * workspace package names, and the `@/` → `src/` convention when no alias configuration is present.
 * Configuration files are parsed as data (JSONC); nothing is executed.
 */
import { basename, dirname, extname, joinPath, normalizePath } from './util'

/** Extensions tried for an import without one, in order; `.vue` last, as bundlers configured for Vue resolve it */
const SCRIPT_EXTS = ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', '.mts', '.cts', '.vue']

/** Tolerant JSON-with-comments parser: strips comments and trailing commas outside strings */
export function parseJsonc(text: string): unknown {
  let out = ''
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (c === '"') {
      let j = i + 1
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1
      out += text.slice(i, j + 1)
      i = j + 1
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      i = end < 0 ? text.length : end + 2
    } else { out += c; i++ }
  }
  out = out.replace(/,(\s*[}\]])/g, '$1')
  try { return JSON.parse(out) } catch { return undefined }
}

interface AliasConfig {
  /** Directory of the config file */
  dir: string
  baseUrl?: string
  paths: Array<{ prefix: string; suffix: string; wildcard: boolean; targets: string[] }>
}

export type Resolution =
  | { kind: 'file'; path: string }
  | { kind: 'external'; pkg: string }
  | { kind: 'missing' }

export interface ConfigFile { path: string; content: string }

export class Resolver {
  private files: Set<string>
  private configsByDir = new Map<string, AliasConfig[]>()
  private packages = new Map<string, { dir: string; entries: string[] }>()
  private srcRoots: string[] = []
  /** Folder name → every folder with that name, shortest path first */
  private dirsByName = new Map<string, string[]>()
  private cache = new Map<string, Resolution>()
  /** Directories whose package.json or config marks a Next.js app */
  readonly nextRoots: string[] = []
  /** Directories that contain a package.json */
  readonly packageDirs = new Set<string>()
  conventionHits = 0
  /** Package names declared in any scanned package.json; empty when none was provided */
  readonly declaredDeps = new Set<string>()
  hasPackageJson = false
  readonly warnings: string[] = []

  constructor(paths: Iterable<string>, configs: ConfigFile[]) {
    this.files = new Set(paths)
    const dirs = new Set<string>()
    for (const p of this.files) {
      const parts = p.split('/')
      const i = parts.indexOf('src')
      if (i >= 0 && i < parts.length - 1) dirs.add(parts.slice(0, i + 1).join('/'))
      if (/^next\.config\.(js|mjs|cjs|ts|mts)$/.test(basename(p))) this.nextRoots.push(dirname(p))
    }
    this.srcRoots = [...dirs].sort((a, b) => b.length - a.length)
    for (const p of this.files) {
      const parts = p.split('/')
      for (let i = 1; i < parts.length; i++) {
        const name = parts[i - 1]
        const list = this.dirsByName.get(name) ?? []
        const dir = parts.slice(0, i).join('/')
        if (!list.includes(dir)) { list.push(dir); this.dirsByName.set(name, list) }
      }
    }
    for (const list of this.dirsByName.values()) list.sort((a, b) => a.length - b.length || (a < b ? -1 : 1))
    const byPath = new Map(configs.map((c) => [c.path, c]))
    for (const c of configs) {
      const base = basename(c.path)
      const dir = dirname(c.path)
      const json = parseJsonc(c.content) as Record<string, unknown> | undefined
      if (!json || typeof json !== 'object') { this.warnings.push(`${c.path} could not be parsed and was ignored`); continue }
      if (base === 'package.json') {
        this.packageDirs.add(dir)
        const deps = { ...(json.dependencies as object), ...(json.devDependencies as object) } as Record<string, unknown>
        this.hasPackageJson = true
        for (const k of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
          const d = json[k]
          if (d && typeof d === 'object') for (const name of Object.keys(d)) this.declaredDeps.add(name)
        }
        if (typeof json.name === 'string') this.declaredDeps.add(json.name)
        if ('next' in deps && !this.nextRoots.includes(dir)) this.nextRoots.push(dir)
        if (typeof json.name === 'string' && dir) {
          const entries = [json.source, json.module, json.main, json.types].filter((e): e is string => typeof e === 'string')
          this.packages.set(json.name, { dir, entries })
        }
        continue
      }
      const alias = this.readAliasConfig(c, json, byPath, 0)
      if (alias) {
        const list = this.configsByDir.get(dir) ?? []
        list.push(alias)
        this.configsByDir.set(dir, list)
      }
    }
  }

  private readAliasConfig(c: ConfigFile, json: Record<string, unknown>, byPath: Map<string, ConfigFile>, depth: number): AliasConfig | undefined {
    const dir = dirname(c.path)
    let inherited: AliasConfig | undefined
    const ext = json.extends
    if (typeof ext === 'string' && ext.startsWith('.') && depth < 4) {
      const target = joinPath(dir, ext.endsWith('.json') ? ext : ext + '.json')
      const parent = byPath.get(target)
      const parentJson = parent ? (parseJsonc(parent.content) as Record<string, unknown> | undefined) : undefined
      if (parent && parentJson) inherited = this.readAliasConfig(parent, parentJson, byPath, depth + 1)
    }
    const co = (json.compilerOptions ?? {}) as Record<string, unknown>
    const baseUrl = typeof co.baseUrl === 'string' ? joinPath(dir, co.baseUrl) : undefined
    const paths: AliasConfig['paths'] = []
    if (co.paths && typeof co.paths === 'object') {
      const root = baseUrl ?? dir
      for (const [pattern, targets] of Object.entries(co.paths as Record<string, unknown>)) {
        if (!Array.isArray(targets)) continue
        const star = pattern.indexOf('*')
        paths.push({
          prefix: star < 0 ? pattern : pattern.slice(0, star),
          suffix: star < 0 ? '' : pattern.slice(star + 1),
          wildcard: star >= 0,
          targets: targets.filter((t): t is string => typeof t === 'string').map((t) => (t.startsWith('/') ? t : joinPath(root, t) || '.')),
        })
      }
      paths.sort((a, b) => b.prefix.length - a.prefix.length)
    }
    if (baseUrl === undefined && !paths.length) return inherited
    return { dir, baseUrl: baseUrl ?? inherited?.baseUrl, paths: paths.length ? paths : inherited?.paths ?? [] }
  }

  has(path: string): boolean { return this.files.has(path) }

  /** Resolves a path without extension to a scanned file: exact, with a source extension, or as a folder index */
  tryFile(path: string): string | undefined {
    const p = normalizePath(path)
    if (this.files.has(p)) return p
    for (const ext of SCRIPT_EXTS) if (this.files.has(p + ext)) return p + ext
    // ESM TypeScript writes `./x.js` for `./x.ts`
    const ext = extname(p)
    if (ext === '.js' || ext === '.jsx' || ext === '.mjs' || ext === '.cjs') {
      const stem = p.slice(0, -ext.length)
      for (const e of ['.ts', '.tsx', '.mts', '.cts', '.jsx']) if (this.files.has(stem + e)) return stem + e
    }
    for (const e of SCRIPT_EXTS) {
      const idx = p ? `${p}/index${e}` : `index${e}`
      if (this.files.has(idx)) return idx
    }
    return undefined
  }

  resolve(fromFile: string, spec: string): Resolution {
    const key = `${dirname(fromFile)}\n${spec}`
    let r = this.cache.get(key)
    if (!r) { r = this.resolveUncached(fromFile, spec); this.cache.set(key, r) }
    return r
  }

  private resolveUncached(fromFile: string, rawSpec: string): Resolution {
    const spec = rawSpec.replace(/[?#].*$/, '')
    const fromDir = dirname(fromFile)
    if (spec.startsWith('.')) {
      const hit = this.tryFile(joinPath(fromDir, spec))
      return hit ? { kind: 'file', path: hit } : { kind: 'missing' }
    }
    if (spec.startsWith('/')) {
      const hit = this.tryFile(spec.slice(1))
      return hit ? { kind: 'file', path: hit } : { kind: 'missing' }
    }
    // tsconfig / jsconfig aliases: nearest configured directory wins
    let dir: string | undefined = fromDir
    while (dir !== undefined) {
      const configs = this.configsByDir.get(dir)
      if (configs) {
        for (const cfg of configs) {
          for (const p of cfg.paths) {
            if (p.wildcard ? !(spec.startsWith(p.prefix) && spec.endsWith(p.suffix) && spec.length >= p.prefix.length + p.suffix.length) : spec !== p.prefix) continue
            const star = p.wildcard ? spec.slice(p.prefix.length, spec.length - p.suffix.length) : ''
            for (const t of p.targets) {
              const hit = this.tryFile(t === '.' ? star : t.replace('*', star))
              if (hit) return { kind: 'file', path: hit }
            }
          }
          if (cfg.baseUrl !== undefined) {
            const hit = this.tryFile(joinPath(cfg.baseUrl, spec))
            if (hit) return { kind: 'file', path: hit }
          }
        }
      }
      dir = dir === '' ? undefined : dirname(dir)
    }
    // Workspace packages by name
    const pkgName = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]
    const pkg = this.packages.get(pkgName)
    if (pkg) {
      const sub = spec.slice(pkgName.length + 1)
      const candidates = sub ? [joinPath(pkg.dir, sub), joinPath(pkg.dir, 'src', sub)] : [...pkg.entries.map((e) => joinPath(pkg.dir, e)), joinPath(pkg.dir, 'src/index'), joinPath(pkg.dir, 'src'), pkg.dir]
      for (const c of candidates) {
        const hit = this.tryFile(c)
        if (hit) return { kind: 'file', path: hit }
      }
      return { kind: 'missing' }
    }
    // Convention: `@/x` and `~/x` point at the nearest src folder (or the project root)
    const conv = /^(@|~)\/(.*)$/.exec(spec)
    if (conv) {
      const roots = [...this.srcRoots.filter((r) => fromFile.startsWith(r + '/')), ...this.srcRoots, '']
      for (const root of roots) {
        const hit = this.tryFile(joinPath(root, conv[2]))
        if (hit) { this.conventionHits++; return { kind: 'file', path: hit } }
      }
      return { kind: 'missing' }
    }
    // A bundler alias the scan cannot read (`@packages/utils` from a webpack config): a folder named after the
    // scope, in this codebase or a library archive scanned with it. Only for names no package.json declares.
    const scoped = /^@([\w.-]+)\/(.+)$/.exec(spec)
    if (scoped && this.hasPackageJson && !this.declaredDeps.has(pkgName)) {
      for (const dir of this.dirsByName.get(scoped[1]) ?? []) {
        const hit = this.tryFile(joinPath(dir, scoped[2]))
        if (hit && hit !== fromFile) { this.conventionHits++; return { kind: 'file', path: hit } }
      }
    }
    // Bare specifier that is really a project path (`src/components/Button`, `components/Button` with an implicit baseUrl)
    const first = spec.split('/')[0]
    if (spec.includes('/') && !spec.startsWith('@')) {
      const roots = first === 'src' ? [''] : this.srcRoots.filter((r) => fromFile.startsWith(r + '/'))
      for (const root of roots) {
        const hit = this.tryFile(joinPath(root, spec))
        if (hit && hit !== fromFile) { this.conventionHits++; return { kind: 'file', path: hit } }
      }
    }
    return { kind: 'external', pkg: pkgName }
  }
}
