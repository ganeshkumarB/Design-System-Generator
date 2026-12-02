import { useCallback, useEffect, useState } from 'react'
import type { AnalysisRecord } from './types/analyzer.types'
import { analysisStore } from './store/analysisStore'

/** All saved analyses, newest first, kept in sync with IndexedDB writes made through the store */
export function useAnalyses() {
  const [records, setRecords] = useState<AnalysisRecord[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(() => {
    analysisStore.list().then(setRecords).catch((e: Error) => { setError(e.message); setRecords([]) })
  }, [])
  useEffect(() => { reload(); return analysisStore.subscribe(reload) }, [reload])
  return { records, error, reload }
}

export function useAnalysis(id: string | null) {
  const [record, setRecord] = useState<AnalysisRecord | null | undefined>(undefined)
  const reload = useCallback(() => {
    if (!id) { setRecord(null); return }
    analysisStore.get(id).then((r) => setRecord(r ?? null)).catch(() => setRecord(null))
  }, [id])
  useEffect(() => { reload(); return analysisStore.subscribe(reload) }, [reload])
  const save = useCallback(async (next: AnalysisRecord) => {
    await analysisStore.put({ ...next, updatedAt: new Date().toISOString() })
    analysisStore.notify()
  }, [])
  return { record, save, reload }
}

export function useThumbnail(id: string | null) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let revoked = false
    let current: string | null = null
    if (!id) { setUrl(null); return }
    analysisStore.getThumbnail(id).then((blob) => {
      if (revoked || !blob) return
      current = URL.createObjectURL(blob)
      setUrl(current)
    }).catch(() => undefined)
    return () => { revoked = true; if (current) URL.revokeObjectURL(current) }
  }, [id])
  return url
}
