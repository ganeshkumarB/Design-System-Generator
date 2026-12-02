/**
 * Pre-import validation: JSON syntax, recognised format, non-empty, every
 * token carries a value, unsupported types surfaced as warnings. Runs the
 * same parser as the importer so what validates is what imports.
 */
import { parseTokens } from './figmaTokenImporter'
import type { ImportValidation } from '../types/figma.types'

const SUPPORTED = new Set(['color', 'dimension', 'fontFamily', 'fontWeight', 'number', 'shadow', 'typography', 'opacity', 'border'])

/** Validate token text. `valid` is false only for blocking problems; type gaps are warnings. */
export function validateImport(text: string): ImportValidation {
  if (!text.trim()) return { valid: false, errors: ['The file is empty.'], warnings: [], format: 'unknown' }
  const parsed = parseTokens(text)
  const errors = [...parsed.errors]
  const warnings = [...parsed.warnings]
  if (parsed.format === 'unknown' && errors.length === 0) errors.push('Unrecognised token format.')
  if (parsed.format !== 'unknown' && parsed.tokens.length === 0 && !errors.some((e) => e.includes('no tokens'))) errors.push('The file contains no tokens.')

  const missing = parsed.tokens.filter((t) => t.value === '').map((t) => t.path)
  for (const p of missing) if (!errors.some((e) => e.startsWith(`${p}:`))) errors.push(`${p}: missing value`)

  const unsupported = new Map<string, number>()
  for (const t of parsed.tokens) if (!SUPPORTED.has(t.type)) unsupported.set(t.type, (unsupported.get(t.type) ?? 0) + 1)
  for (const [type, n] of unsupported) warnings.push(`${n} token${n === 1 ? '' : 's'} of unsupported type "${type}" will be imported as plain values or skipped.`)

  const unresolved = parsed.tokens.filter((t) => /^\{[^}]+\}$/.test(t.value)).length
  if (unresolved) warnings.push(`${unresolved} alias${unresolved === 1 ? '' : 'es'} could not be resolved inside the file; they will be matched against the system during review.`)
  if (parsed.format === 'flat-json') warnings.push('Flat JSON has no types; types were inferred from the values.')
  if (parsed.format === 'dsg-system') warnings.push('System file: tokens were read from the embedded system. Use the Systems page to import it whole.')

  return { valid: errors.length === 0, errors, warnings, format: parsed.format }
}
