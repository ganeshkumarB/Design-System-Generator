import { useCallback, useEffect, useMemo, useState } from 'react'
import type { DesignSystem } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { applyFix, runAudit, type AuditResult, type Fix, type Recommendation } from '../../intelligence'
import { logActivity } from '../../workspace/activity'
import { markNextChange } from '../../store/changeTracking'

const KEY = 'dsg.audit.v1'

interface Stored {
  /** Last result per system id */
  results: Record<string, AuditResult>
  /** Recommendation ids dismissed per system (persist across runs) */
  dismissed: Record<string, string[]>
}

interface Applied { recommendation: Recommendation; before: DesignSystem; at: string }

function load(): Stored {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) { const p = JSON.parse(raw) as Partial<Stored>; return { results: p.results ?? {}, dismissed: p.dismissed ?? {} } }
  } catch { /* fall through */ }
  return { results: {}, dismissed: {} }
}

/**
 * Audit state for the active system: the last result (persisted), recommendations
 * dismissed for good, recommendations ignored for this session, and a one-step
 * undo for the most recent applied fix.
 */
export function useAudit() {
  const { active, updateActive } = useDesignSystem()
  const [stored, setStored] = useState<Stored>(load)
  const [ignored, setIgnored] = useState<Set<string>>(() => new Set())
  const [lastApplied, setLastApplied] = useState<Applied | null>(null)
  const [running, setRunning] = useState(false)
  const [pendingRerun, setPendingRerun] = useState(false)

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(stored)) } catch { /* quota: the result is still in memory */ } }, [stored])

  const result = stored.results[active.id] ?? null
  const dismissed = useMemo(() => new Set(stored.dismissed[active.id] ?? []), [stored.dismissed, active.id])
  /** The result was computed for an older version of the system */
  const stale = result !== null && result.at < active.updatedAt

  const run = useCallback(() => {
    setRunning(true)
    // Let the button render its busy state before the synchronous audit
    window.setTimeout(() => {
      const r = runAudit(active)
      logActivity({ kind: 'audit', title: `Audit scored ${Math.round(r.scores.overall)} out of 100`, detail: `${r.counts.critical} critical, ${r.counts.warning} warnings, ${r.counts.suggestion} suggestions`, href: '#/intelligence', systemId: active.id, systemName: active.name, group: 'audit', foldWithin: 60_000 })
      setStored((s) => ({ ...s, results: { ...s.results, [active.id]: r } }))
      setIgnored(new Set())
      setRunning(false)
    }, 20)
  }, [active])

  const dismiss = useCallback((id: string) => setStored((s) => ({ ...s, dismissed: { ...s.dismissed, [active.id]: Array.from(new Set([...(s.dismissed[active.id] ?? []), id])) } })), [active.id])
  const restoreDismissed = useCallback((id: string) => setStored((s) => ({ ...s, dismissed: { ...s.dismissed, [active.id]: (s.dismissed[active.id] ?? []).filter((x) => x !== id) } })), [active.id])
  const ignore = useCallback((id: string) => setIgnored((s) => new Set(s).add(id)), [])
  const unignore = useCallback((id: string) => setIgnored((s) => { const n = new Set(s); n.delete(id); return n }), [])

  const apply = useCallback((rec: Recommendation) => {
    if (!rec.fix) return
    const fix: Fix = rec.fix
    setLastApplied({ recommendation: rec, before: structuredClone(active), at: new Date().toISOString() })
    markNextChange('quick-fix', `Applied fix “${rec.title}”`)
    updateActive((ds) => applyFix(ds, fix))
    setPendingRerun(true)
  }, [active, updateActive])

  const undo = useCallback(() => {
    if (!lastApplied) return
    const before = lastApplied.before
    updateActive(() => ({ ...before, updatedAt: new Date().toISOString() }))
    setLastApplied(null)
    setPendingRerun(true)
  }, [lastApplied, updateActive])

  // After a fix or an undo the system has changed; re-audit once the new state has rendered
  useEffect(() => {
    if (!pendingRerun || !stale) return
    setPendingRerun(false)
    run()
  }, [pendingRerun, stale, run])

  const visible = useMemo(() => (result ? result.recommendations.filter((r) => !dismissed.has(r.id) && !ignored.has(r.id)) : []), [result, dismissed, ignored])

  return { result, stale, running, run, dismissed, dismiss, restoreDismissed, ignored, ignore, unignore, apply, undo, lastApplied, visibleRecommendations: visible }
}
