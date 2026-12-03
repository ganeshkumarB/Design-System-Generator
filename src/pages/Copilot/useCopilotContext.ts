import { useMemo } from 'react'
import { designSystemCandidates, galleryCandidates } from '../../codebase/candidates'
import { buildIntelligence, type ReviewDecision } from '../../codebase/intelligence'
import { useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import type { ContextSwitches, CopilotContext, FocusComponent } from '../../copilot/types'
import { readJson } from '../../workspace/storage'
import { useGovernance } from '../Governance/useGovernance'

/** Written by the Component Intelligence page when a match is accepted or dismissed */
const REVIEWS_KEY = 'dsg.codebase.reviews.v1'

/** Everything the copilot may read, assembled from the stores and engines the other pages use */
export function useCopilotContext(switches: ContextSwitches, focus: FocusComponent | null) {
  const { ctx: g, codebase } = useGovernance()
  const { components: library } = useComponentLibrary()
  const scan = g.scan
  const intelligence = useMemo(() => (scan ? buildIntelligence(scan, designSystemCandidates(library, galleryCandidates()), g.ds, g.theme) : null), [scan, library, g.ds, g.theme])
  // Read when the scan in view changes; decisions are made on the Component Intelligence page
  const decisions = useMemo<Record<string, ReviewDecision>>(() => (scan ? readJson<Record<string, Record<string, ReviewDecision>>>(REVIEWS_KEY, {})[g.source] ?? {} : {}), [scan, g.source])
  const context: CopilotContext = {
    ds: g.ds, theme: g.theme, library, scan, governance: scan ? g.g : null, intelligence, decisions, mappings: g.mappings, switches, focus,
  }
  return { context, codebase, governance: g }
}
