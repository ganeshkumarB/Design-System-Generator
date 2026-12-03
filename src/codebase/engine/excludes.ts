import type { Language } from '../types'
import { basename, extname, normalizePath } from './util'

/** Source files the engine analyses */
export const ANALYZABLE_EXTENSIONS: string[] = [
  '.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', '.mts', '.cts',
  '.css', '.scss', '.sass', '.less', '.pcss', '.module.css', '.module.scss', '.module.sass', '.module.less',
]

/** Recognised but not analysed: reported in `unsupported` with a reason */
export const UNSUPPORTED_EXTENSIONS: Record<string, string> = {
  '.vue': 'Vue single-file components are not analysed yet',
  '.svelte': 'Svelte components are not analysed yet',
  '.astro': 'Astro components are not analysed yet',
}

/** Files above this size are skipped and listed in `unsupported` */
export const MAX_FILE_BYTES = 512 * 1024

export const STYLE_EXTENSIONS = ['.css', '.scss', '.sass', '.less', '.pcss', '.styl']
const SCRIPT_EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', '.mts', '.cts']

const EXCLUDED_DIRS = new Set([
  'node_modules', 'bower_components', '.git', '.svn', '.hg', 'dist', 'build', 'out', '.next', '.nuxt', '.output', '.turbo',
  '.cache', '.parcel-cache', '.vercel', '.yarn', 'coverage', 'storybook-static', 'vendor', '__generated__', '.idea', '.vscode',
])

const LOCKFILES = new Set([
  'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'bun.lock', 'composer.lock',
  'cargo.lock', 'gemfile.lock', 'poetry.lock',
])

const ASSET_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp', '.ico', '.icns', '.svg', '.tif', '.tiff', '.psd', '.ai', '.sketch', '.fig',
  '.woff', '.woff2', '.ttf', '.otf', '.eot', '.mp3', '.mp4', '.wav', '.ogg', '.webm', '.mov', '.avi', '.flac', '.m4a',
  '.zip', '.gz', '.tgz', '.tar', '.rar', '.7z', '.bz2', '.xz', '.jar', '.war', '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.exe', '.dll', '.so', '.dylib', '.bin', '.dat', '.db', '.sqlite', '.wasm', '.class', '.pyc', '.o', '.a', '.node', '.lockb',
  '.map', '.snap', '.tsbuildinfo', '.log', '.ds_store',
])

function globToRegExp(glob: string): RegExp {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*') {
      if (glob[i + 1] === '*') { re += '.*'; i++; if (glob[i + 1] === '/') i++ }
      else re += '[^/]*'
    } else if (c === '?') re += '[^/]'
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${re}$`)
}

function matchesPattern(path: string, pattern: string): boolean {
  const p = normalizePath(pattern)
  if (!p) return false
  if (/[*?]/.test(p)) {
    const re = globToRegExp(p)
    if (re.test(path)) return true
    if (!p.includes('/')) return path.split('/').some((seg) => re.test(seg))
    // A glob for a folder also excludes everything below it
    const parts = path.split('/')
    for (let i = 1; i < parts.length; i++) if (re.test(parts.slice(0, i).join('/'))) return true
    return false
  }
  if (path === p || path.startsWith(p + '/')) return true
  if (!p.includes('/')) return path.split('/').includes(p)
  return path.includes('/' + p + '/') || path.endsWith('/' + p)
}

/**
 * Default excludes: dependency and build folders, generated and minified files, type declarations, source maps,
 * lockfiles and binary assets. Works for folder paths too, so readers can prune a directory before descending.
 * `extra` patterns are folder or file names (`legacy`), path prefixes (`src/legacy`) or globs (`**\/*.old.tsx`).
 */
export function isExcludedPath(path: string, extra?: string[]): boolean {
  const p = normalizePath(path)
  if (!p) return false
  const segments = p.split('/')
  for (const seg of segments) if (EXCLUDED_DIRS.has(seg)) return true
  const base = segments[segments.length - 1].toLowerCase()
  if (LOCKFILES.has(base)) return true
  if (/\.min\.(js|mjs|cjs|css)$/.test(base)) return true
  if (/\.d\.(ts|mts|cts)$/.test(base)) return true
  if (/\.(generated|gen)\.[a-z0-9]+$/.test(base)) return true
  if (ASSET_EXTENSIONS.has(extname(base)) || base === '.ds_store') return true
  if (extra) for (const pattern of extra) if (matchesPattern(p, pattern)) return true
  return false
}

const CONFIG_FILE = /^(package\.json|tsconfig(\.[\w-]+)?\.json|jsconfig(\.[\w-]+)?\.json)$/

/** Project configuration the linker reads (never executes): tsconfig/jsconfig for path aliases, package.json for workspace names and framework detection */
export function isConfigPath(path: string): boolean {
  return CONFIG_FILE.test(basename(path))
}

/**
 * True when a reader should load this file's text: analysable source, configuration the linker uses,
 * or a recognised-but-unsupported language (so it can be reported instead of silently dropped).
 */
export function shouldReadPath(path: string, extra?: string[]): boolean {
  if (isExcludedPath(path, extra)) return false
  const ext = extname(path)
  return SCRIPT_EXTENSIONS.includes(ext) || STYLE_EXTENSIONS.includes(ext) || ext in UNSUPPORTED_EXTENSIONS || isConfigPath(path)
}

export function languageOf(path: string): Language {
  const ext = extname(path)
  if (ext === '.tsx') return 'tsx'
  if (ext === '.ts' || ext === '.mts' || ext === '.cts') return 'ts'
  if (ext === '.jsx') return 'jsx'
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return 'js'
  if (STYLE_EXTENSIONS.includes(ext)) return 'css'
  return 'other'
}

export function isScriptPath(path: string): boolean { return SCRIPT_EXTENSIONS.includes(extname(path)) }
export function isStylePath(path: string): boolean { return STYLE_EXTENSIONS.includes(extname(path)) }

/** Tests, stories, mocks and fixtures: analysed for usages, never listed as product components */
export function isTestPath(path: string): boolean {
  const p = normalizePath(path)
  if (/(^|\/)(__tests__|__mocks__|__stories__|__fixtures__|\.storybook)\//.test(p)) return true
  return /\.(test|spec|stories|story)\.[a-z0-9]+$/i.test(basename(p))
}
