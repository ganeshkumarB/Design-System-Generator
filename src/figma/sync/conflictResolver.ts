/**
 * Resolution defaults and the reduction of a diff + resolutions into a list of
 * writes. Defaults are conservative: remote additions and renames are taken,
 * remote deletions ignored (the engine cannot delete structural tokens),
 * modifications keep the local value until the user says otherwise, and
 * conflicts wait for a manual decision.
 *
 * Limits: renames cannot be applied as value writes (paths are structural in
 * this system), so accepted renames land in `manual`. Deletions are never
 * applied.
 */
import type { DiffResult, Resolution, ResolutionSet } from '../types/figma.types'

export const DEFAULT_RESOLUTION: Record<string, Resolution> = { added: 'accept-remote', deleted: 'ignore', modified: 'accept-local', renamed: 'accept-remote', conflict: 'manual', unchanged: 'ignore' }

/** One default resolution per non-unchanged entry */
export function defaultResolutions(diff: DiffResult): ResolutionSet {
  const out: ResolutionSet = {}
  for (const e of diff.entries) if (e.kind !== 'unchanged') out[e.path] = { choice: DEFAULT_RESOLUTION[e.kind] }
  return out
}

export interface Resolved { toApply: Array<{ path: string; value: string }>; ignored: string[]; manual: string[] }

/** Reduce resolutions to writes. Entries without a resolution fall back to the defaults. */
export function resolve(diff: DiffResult, resolutions: ResolutionSet): Resolved {
  const toApply: Resolved['toApply'] = []
  const ignored: string[] = []
  const manual: string[] = []
  for (const e of diff.entries) {
    if (e.kind === 'unchanged') continue
    const res = resolutions[e.path] ?? { choice: DEFAULT_RESOLUTION[e.kind] }
    switch (res.choice) {
      case 'ignore': ignored.push(e.path); break
      case 'accept-local': break
      case 'manual':
        if (res.manualValue !== undefined && res.manualValue !== '') toApply.push({ path: e.path, value: res.manualValue })
        else manual.push(e.path)
        break
      case 'accept-remote':
        if (e.kind === 'renamed') manual.push(e.path)
        else if (e.remote === null) ignored.push(e.path)
        else toApply.push({ path: e.path, value: e.remote })
        break
    }
  }
  return { toApply, ignored, manual }
}
