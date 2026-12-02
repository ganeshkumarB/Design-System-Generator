/**
 * Parses token files into a flat `ParsedToken` list. Supported inputs:
 * W3C Design Tokens (`$value`/`$type`, inherited `$type`, `{alias}`),
 * Tokens Studio (sets of `value`/`type`, `$themes`/`$metadata`), this app's
 * flat token export (`$format: 'dsg-tokens'`), a whole system file
 * (`$format: 'dsg-system'`) and plain flat or nested JSON of strings.
 *
 * Aliases are resolved inside the document when the target exists; the
 * original `{alias}` is kept on the token. Colours are normalised to lowercase
 * hex when parseable; alpha is dropped with a warning because the system
 * stores opaque hex. Composite typography is flattened to sub-paths
 * (`typography.h1.fontSize`); shadow objects are re-serialised to the CSS
 * `box-shadow` string the system stores.
 */
import type { DesignSystem } from '../../types/designSystem'
import { isValidHex, normalizeHex, rgbToHex } from '../../engine/color'
import { buildTokenIndex } from '../../engine/tokenModel'
import type { DetectedFormat, ParsedToken, ParsedTokenType } from '../types/figma.types'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

export interface ParseOutput { format: DetectedFormat; tokens: ParsedToken[]; errors: string[]; warnings: string[]; sets: string[] }

/* ------------------------------------------------------------------ detection */

function hasLeaf(node: unknown, key: '$value' | 'value', depth = 0): boolean {
  if (!isObj(node) || depth > 12) return false
  if (key in node && (key === '$value' || ('type' in node && typeof node.type === 'string'))) return true
  return Object.entries(node).some(([k, v]) => !k.startsWith('$') && hasLeaf(v, key, depth + 1))
}

function allPrimitiveLeaves(node: unknown, depth = 0): boolean {
  if (!isObj(node) || depth > 12) return false
  const entries = Object.entries(node)
  if (entries.length === 0) return false
  return entries.every(([, v]) => typeof v === 'string' || typeof v === 'number' || (isObj(v) && allPrimitiveLeaves(v, depth + 1)))
}

/** Sniff the format of a parsed JSON document */
export function detectFormat(json: unknown): DetectedFormat {
  if (!isObj(json)) return 'unknown'
  if (json.$format === 'dsg-tokens') return 'dsg-app'
  if (json.$format === 'dsg-system' || (isObj(json.system) && Array.isArray((json.system as Obj).colors))) return 'dsg-system'
  if (Array.isArray(json.colors) && Array.isArray(json.themes) && isObj(json.typography)) return 'dsg-system'
  if ('$themes' in json || '$metadata' in json) return 'tokens-studio'
  if (hasLeaf(json, '$value')) return 'w3c'
  if (hasLeaf(json, 'value')) return 'tokens-studio'
  if (allPrimitiveLeaves(json)) return 'flat-json'
  return 'unknown'
}

/* ------------------------------------------------------------------ value normalisation */

const W3C_TYPES: Record<string, ParsedTokenType> = {
  color: 'color', dimension: 'dimension', fontFamily: 'fontFamily', fontWeight: 'fontWeight', number: 'number', shadow: 'shadow', typography: 'typography', opacity: 'opacity', border: 'border',
  duration: 'other', cubicBezier: 'other', strokeStyle: 'other', transition: 'other', gradient: 'other',
}
const TS_TYPES: Record<string, ParsedTokenType> = {
  color: 'color', dimension: 'dimension', spacing: 'dimension', sizing: 'dimension', borderRadius: 'dimension', borderWidth: 'border', fontFamilies: 'fontFamily', fontWeights: 'fontWeight',
  fontSizes: 'dimension', lineHeights: 'number', letterSpacing: 'dimension', paragraphSpacing: 'dimension', boxShadow: 'shadow', typography: 'typography', opacity: 'opacity', number: 'number', other: 'other', text: 'other', border: 'border',
}

/** Normalise a declared type from either format; unknown → inferred from the value */
export function normalizeType(declared: string | undefined, value: unknown): ParsedTokenType {
  if (declared) {
    const t = W3C_TYPES[declared] ?? TS_TYPES[declared]
    if (t) return t
  }
  return inferType(value)
}

export function inferType(value: unknown): ParsedTokenType {
  if (typeof value === 'number') return 'number'
  if (typeof value !== 'string') return 'other'
  const v = value.trim()
  if (isValidHex(v) || /^(rgb|hsl|oklch)a?\(/i.test(v) || v === 'transparent') return 'color'
  if (/^-?\d*\.?\d+(px|rem|em|%)$/.test(v)) return 'dimension'
  if (/^-?\d*\.?\d+$/.test(v)) return 'number'
  if (/\d+(px)?\s+-?\d+(px)?/.test(v) && /rgba?\(|#[0-9a-f]{3,8}/i.test(v)) return 'shadow'
  return 'other'
}

/** Lowercase 6-digit hex when the colour is parseable (hex, rgb/rgba); other colour notations pass through */
export function normalizeColor(value: string, warn: (msg: string) => void, path: string): string {
  const v = value.trim()
  if (isValidHex(v)) return normalizeHex(v)
  const hex8 = /^#([0-9a-f]{8})$/i.exec(v)
  if (hex8) { warn(`${path}: alpha channel dropped from ${v}`); return `#${hex8[1].slice(0, 6).toLowerCase()}` }
  const hex4 = /^#([0-9a-f]{4})$/i.exec(v)
  if (hex4) { warn(`${path}: alpha channel dropped from ${v}`); return normalizeHex(`#${hex4[1].slice(0, 3)}`) }
  const rgb = /^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/i.exec(v)
  if (rgb) {
    if (rgb[4] !== undefined && Number.parseFloat(rgb[4]) < (rgb[4].endsWith('%') ? 100 : 1)) warn(`${path}: alpha channel dropped from ${v}`)
    return rgbToHex({ r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]) })
  }
  return v
}

const ALIAS_RE = /^\{([^{}]+)\}$/
export const aliasPath = (v: unknown): string | null => (typeof v === 'string' ? (ALIAS_RE.exec(v.trim())?.[1] ?? null) : null)

/* ------------------------------------------------------------------ walkers */

interface Raw { path: string; value: unknown; type?: string; description?: string; set?: string }

const px = (v: unknown) => (typeof v === 'number' || /^-?\d*\.?\d+$/.test(String(v)) ? `${v}px` : String(v ?? '0px'))

/** W3C / Tokens Studio shadow object (or layer array) → CSS `box-shadow` string */
export function shadowObjectToCss(value: unknown): string | null {
  const layers = Array.isArray(value) ? value : [value]
  const parts: string[] = []
  for (const l of layers) {
    if (!isObj(l)) return null
    const x = px(l.offsetX ?? l.x), y = px(l.offsetY ?? l.y), blur = px(l.blur ?? 0), spread = px(l.spread ?? 0)
    const color = typeof l.color === 'string' ? l.color : 'rgba(0, 0, 0, 0.1)'
    const inset = l.inset === true || l.type === 'innerShadow'
    parts.push(`${inset ? 'inset ' : ''}${x} ${y} ${blur} ${spread} ${color}`)
  }
  return parts.join(', ')
}

/** Flatten composite typography into sub-path records; serialise shadow objects to CSS */
function flattenComposite(r: Raw, out: Raw[]): void {
  const v = r.value
  const isShadow = r.type === 'shadow' || r.type === 'boxShadow' || (isObj(v) && ('blur' in v || 'offsetX' in v) && 'color' in v)
  if (isShadow && (Array.isArray(v) || isObj(v))) { const css = shadowObjectToCss(v); out.push({ ...r, value: css ?? JSON.stringify(v), type: 'shadow' }); return }
  if (Array.isArray(v)) { v.forEach((item, i) => flattenComposite({ ...r, path: `${r.path}.${i}`, value: item, type: undefined }, out)); return }
  if (isObj(v)) {
    for (const [k, sub] of Object.entries(v)) {
      const subType = r.type === 'typography' || ('fontSize' in v && 'fontFamily' in v) ? (k === 'fontFamily' ? 'fontFamily' : k === 'fontWeight' ? 'fontWeight' : k === 'lineHeight' ? undefined : 'dimension') : undefined
      out.push({ ...r, path: `${r.path}.${k}`, value: sub, type: subType })
    }
    return
  }
  out.push(r)
}

function walkW3c(node: unknown, path: string, inherited: string | undefined, set: string | undefined, out: Raw[], errors: string[]): void {
  if (!isObj(node)) return
  if ('$value' in node) {
    const type = (typeof node.$type === 'string' ? node.$type : undefined) ?? inherited
    const r: Raw = { path, value: node.$value, type, description: typeof node.$description === 'string' ? node.$description : undefined, set }
    if (node.$value === '' || node.$value === null || node.$value === undefined) errors.push(`${path}: missing $value`)
    flattenComposite(r, out)
    return
  }
  const type = (typeof node.$type === 'string' ? node.$type : undefined) ?? inherited
  for (const [k, v] of Object.entries(node)) {
    if (k.startsWith('$')) continue
    const childPath = path ? `${path}.${k}` : k
    // `theme.<id>.…` groups (this app's W3C export) record the theme as the set
    const childSet = !path && (k === 'theme' || k === 'themes') ? '__theme__' : set === '__theme__' ? k : set
    walkW3c(v, childPath, type, childSet, out, errors)
  }
}

function walkTokensStudioSet(node: unknown, path: string, set: string, out: Raw[], errors: string[]): void {
  if (!isObj(node)) return
  if ('value' in node && (typeof node.type === 'string' || !isObj(node.value) || Object.keys(node).length <= 3)) {
    const r: Raw = { path, value: node.value, type: typeof node.type === 'string' ? node.type : undefined, description: typeof node.description === 'string' ? node.description : undefined, set }
    if (node.value === '' || node.value === null || node.value === undefined) errors.push(`${path}: missing value`)
    flattenComposite(r, out)
    return
  }
  for (const [k, v] of Object.entries(node)) walkTokensStudioSet(v, path ? `${path}.${k}` : k, set, out, errors)
}

function walkFlat(node: unknown, path: string, out: Raw[]): void {
  if (typeof node === 'string' || typeof node === 'number') { out.push({ path, value: node }); return }
  if (!isObj(node)) return
  for (const [k, v] of Object.entries(node)) walkFlat(v, path ? `${path}.${k}` : k, out)
}

/* ------------------------------------------------------------------ main */

/** Parse token JSON text into a flat list. Never throws; problems land in `errors`/`warnings`. */
export function parseTokens(text: string): ParseOutput {
  const errors: string[] = []
  const warnings: string[] = []
  let json: unknown
  try { json = JSON.parse(text) } catch (e) { return { format: 'unknown', tokens: [], errors: [`Not valid JSON: ${(e as Error).message}`], warnings, sets: [] } }
  const format = detectFormat(json)
  const raws: Raw[] = []
  const sets: string[] = []

  switch (format) {
    case 'w3c': walkW3c(json, '', undefined, undefined, raws, errors); break
    case 'tokens-studio': {
      const doc = json as Obj
      for (const [setName, node] of Object.entries(doc)) {
        if (setName.startsWith('$')) continue
        if (!isObj(node)) continue
        sets.push(setName)
        walkTokensStudioSet(node, '', setName, raws, errors)
      }
      if (Array.isArray(doc.$themes)) warnings.push(`Tokens Studio $themes recorded (${doc.$themes.length}); map set names to themes in the review step.`)
      break
    }
    case 'dsg-app': {
      const list = (json as Obj).tokens
      if (!Array.isArray(list)) { errors.push('tokens must be an array'); break }
      for (const t of list) {
        if (!isObj(t) || typeof t.name !== 'string') { errors.push('token record without a name'); continue }
        const resolved = t.resolved
        if (isObj(resolved)) {
          for (const [themeId, v] of Object.entries(resolved)) raws.push({ path: t.name, value: v ?? t.value, type: String(t.type ?? ''), description: typeof t.description === 'string' && t.description ? t.description : undefined, set: themeId })
        } else raws.push({ path: t.name, value: t.value, type: String(t.type ?? ''), description: typeof t.description === 'string' && t.description ? t.description : undefined })
      }
      break
    }
    case 'dsg-system': {
      const sys = (isObj((json as Obj).system) ? (json as Obj).system : json) as DesignSystem
      try {
        for (const theme of sys.themes) {
          for (const e of buildTokenIndex(sys, theme)) {
            if (e.themeDependent) raws.push({ path: e.path, value: e.value, type: e.type, description: e.description, set: theme.id })
            else if (theme === sys.themes[0]) raws.push({ path: e.path, value: e.value, type: e.type, description: e.description })
          }
        }
      } catch (e) { errors.push(`System file could not be indexed: ${(e as Error).message}`) }
      break
    }
    case 'flat-json': walkFlat(json, '', raws); break
    case 'unknown': errors.push('Unrecognised token format. Expected W3C ($value), Tokens Studio (value/type), this app’s JSON or a flat map of paths to values.'); break
  }

  // Resolve aliases inside the document (first pass: literals; then follow chains up to 8 hops)
  const byKey = new Map<string, Raw>()
  const key = (p: string, s?: string) => (s ? `${s}::${p}` : p)
  for (const r of raws) byKey.set(key(r.path, r.set), r)
  const lookup = (p: string, set?: string): Raw | undefined => byKey.get(key(p, set)) ?? byKey.get(p) ?? [...byKey.values()].find((r) => r.path === p)
  const resolveRaw = (r: Raw, depth = 0): unknown => {
    const ref = aliasPath(r.value)
    if (!ref || depth > 8) return r.value
    const target = lookup(ref, r.set) ?? lookup(ref.replace(/^\{|\}$/g, ''))
    if (!target) return r.value
    return resolveRaw(target, depth + 1)
  }

  const tokens: ParsedToken[] = []
  const warn = (m: string) => warnings.push(m)
  for (const r of raws) {
    const alias = aliasPath(r.value)
    const resolved = resolveRaw(r)
    const type = normalizeType(r.type, resolved)
    let value: string
    if (resolved === null || resolved === undefined) value = ''
    else if (typeof resolved === 'object') value = JSON.stringify(resolved)
    else value = String(resolved)
    if (type === 'color' && value && !aliasPath(value)) value = normalizeColor(value, warn, r.path)
    if (type === 'opacity' && /%$/.test(value)) value = String(Number.parseFloat(value) / 100)
    const tok: ParsedToken = { path: r.path, value, type }
    if (r.description) tok.description = r.description
    if (alias) tok.alias = `{${alias}}`
    if (r.set && r.set !== '__theme__') tok.set = r.set
    tokens.push(tok)
  }
  if (format !== 'unknown' && tokens.length === 0 && errors.length === 0) errors.push('The file contains no tokens.')
  return { format, tokens, errors, warnings, sets }
}
