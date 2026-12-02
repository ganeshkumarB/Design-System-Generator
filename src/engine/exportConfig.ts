/**
 * Export settings shared by every exporter. The defaults reproduce the output
 * the app has always produced; the Settings workspace changes them through
 * `setExportConfig`, so exporters stay pure functions of (system, config).
 */
export interface ExportConfig {
  /** Key style in the JSON token exports. CSS custom properties are always kebab-case. */
  jsonKeyCase: 'kebab' | 'camel'
  jsonIndent: 2 | 4 | 'tab'
  /** Append `.text-*` typography classes to tokens.css when the caller does not say */
  utilities: boolean
  /** Prefix for those classes, e.g. `ds-` gives `.ds-text-h1` */
  utilityPrefix: string
  /** Prefix downloaded files with the system's slug */
  filePrefix: boolean
  /** File naming for React components exported from the Component Generator */
  componentFileCase: 'pascal' | 'kebab'
}

export const DEFAULT_EXPORT_CONFIG: ExportConfig = {
  jsonKeyCase: 'kebab',
  jsonIndent: 2,
  utilities: true,
  utilityPrefix: '',
  filePrefix: true,
  componentFileCase: 'pascal',
}

let current: ExportConfig = { ...DEFAULT_EXPORT_CONFIG }

export const exportConfig = (): ExportConfig => current

export function setExportConfig(next: Partial<ExportConfig>) {
  current = { ...current, ...next }
}

export function resetExportConfig() {
  current = { ...DEFAULT_EXPORT_CONFIG }
}

const camel = (key: string) => key.replace(/[-_\s]+([a-zA-Z0-9])/g, (_, c: string) => c.toUpperCase())

/** `text.on-primary` → `text.onPrimary`; each dot segment is converted on its own */
export const camelPath = (path: string) => path.split('.').map(camel).join('.')

/**
 * Convert object keys and `{brace.references}` to camelCase. `$`-prefixed keys
 * are format keywords (`$value`, `$type`) and stay as they are.
 */
export function applyKeyCase<T>(value: T, keyCase: ExportConfig['jsonKeyCase'] = current.jsonKeyCase): T {
  if (keyCase === 'kebab') return value
  const refs = (s: string) => s.replace(/\{([^{}]+)\}/g, (_, p: string) => `{${camelPath(p)}}`)
  // Below a `$` keyword (for example `$extensions`) keys are data such as theme ids, so only references change
  const walk = (v: unknown, keys: boolean): unknown => {
    if (typeof v === 'string') return refs(v)
    if (Array.isArray(v)) return v.map((x) => walk(x, keys))
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {}
      for (const [k, val] of Object.entries(v)) {
        const keyword = k.startsWith('$')
        out[keyword || !keys ? k : camel(k)] = walk(val, keys && !keyword)
      }
      return out
    }
    return v
  }
  return walk(value, true) as T
}

export const jsonIndent = (): number | string => (current.jsonIndent === 'tab' ? '\t' : current.jsonIndent)
