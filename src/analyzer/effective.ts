/** The engine output with the user's corrections applied: the only view the UI and the generator should read */
import type { AnalysisEdits, AnalysisRecord, ComponentKind, DetectedRegion, ExtractedColor, SemanticRole } from './types/analyzer.types'

export interface EffectiveColor extends ExtractedColor { role: SemanticRole; edited: boolean }

/** Default role: the strongest suggestion when it is confident enough, otherwise ignore */
export function defaultRole(c: ExtractedColor): SemanticRole {
  const best = [...c.suggestions].sort((a, b) => b.confidence - a.confidence)[0]
  if (!best) return 'ignore'
  const floor = ['success', 'warning', 'error', 'info'].includes(best.role) ? 0.5 : 0.4
  return best.confidence >= floor ? best.role : 'ignore'
}

export function effectiveColors(colors: ExtractedColor[], edits: AnalysisEdits): EffectiveColor[] {
  const removed = new Set(edits.removedColors)
  const out: EffectiveColor[] = []
  const taken = new Set<SemanticRole>()
  for (const c of colors) {
    if (removed.has(c.id)) continue
    const hex = edits.colorValues[c.id] ?? c.hex
    let role = edits.colorRoles[c.id] ?? defaultRole(c)
    // Only one colour per exclusive role by default; explicit edits always win
    if (!edits.colorRoles[c.id] && role !== 'ignore' && role !== 'neutral' && taken.has(role)) role = 'ignore'
    if (role !== 'ignore') taken.add(role)
    out.push({ ...c, hex, role, edited: hex !== c.hex || edits.colorRoles[c.id] !== undefined })
  }
  return out
}

export const byRole = (colors: EffectiveColor[], role: SemanticRole) => colors.find((c) => c.role === role) ?? null

export function effectiveRegions(regions: DetectedRegion[], edits: AnalysisEdits): Array<DetectedRegion & { userKind: ComponentKind | null }> {
  return regions.map((r) => ({ ...r, kind: edits.regionKinds[r.id] ?? r.kind, userKind: edits.regionKinds[r.id] ?? null }))
}

export function sourceSummary(r: AnalysisRecord): string {
  if (r.sourceType === 'website') return r.website?.url ?? r.sourceLabel
  if (r.sourceType === 'manual') return `Manual entry · ${r.manual?.brandName ?? ''}`
  return r.images.length === 1 ? `${r.images[0].name} · ${r.images[0].width}×${r.images[0].height}` : `${r.images.length} screenshots`
}
