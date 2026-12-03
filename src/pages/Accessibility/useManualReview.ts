import { useCallback, useMemo, useState } from 'react'
import { MANUAL_CHECKS, MANUAL_KEY, MANUAL_STATUS_LABEL, sanitizeManualStore, setManualEntry, type ManualEntry, type ManualState, type ManualStore } from '../../accessibility'
import { readJson, writeJson } from '../../workspace/storage'
import { logActivity } from '../../workspace/activity'
import { useToast } from '../../hooks/useToast'

const EMPTY: ManualState = {}

/** Reviewer-set checklist statuses for one design system, kept in localStorage under `dsg.a11y.manual.v1` */
export function useManualReview(systemId: string, systemName: string) {
  const { toast } = useToast()
  const [store, setStore] = useState<ManualStore>(() => sanitizeManualStore(readJson<unknown>(MANUAL_KEY, {})))
  const state = useMemo(() => store[systemId] ?? EMPTY, [store, systemId])

  const update = useCallback((checkId: string, patch: Partial<ManualEntry>) => {
    const next = setManualEntry(store, systemId, checkId, patch)
    setStore(next)
    const saved = writeJson(MANUAL_KEY, next)
    if (!saved.ok) toast({ title: 'Review status not saved', description: `${saved.message} The change is kept until you leave this page.`, variant: 'error' })
    if (patch.status) {
      const check = MANUAL_CHECKS.find((c) => c.id === checkId)
      logActivity({
        kind: 'audit', title: '', count: 1, group: `a11y-manual:${systemId}`, foldWithin: 5 * 60 * 1000, systemId, systemName, href: '#/accessibility?tab=manual',
        foldTitle: (c) => (c === 1 ? `Accessibility review: "${check?.title ?? checkId}" set to ${MANUAL_STATUS_LABEL[patch.status!]}` : `Accessibility review: ${c} manual checks updated`),
      })
    }
  }, [store, systemId, systemName, toast])

  return { state, update }
}
