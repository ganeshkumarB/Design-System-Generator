import { useMemo } from 'react'
import { useActiveScan, useScans } from '../../codebase/store'
import type { ScanResult, ScanSummary } from '../../codebase/types'
import { buildIndex, type ScanIndex } from './helpers'

export interface CodebaseContext { scan: ScanResult; index: ScanIndex; summaries: ScanSummary[] }

/** The scan in view with its lookup maps, plus which of the not-ready states applies */
export function useCodebase() {
  const { scan, loading, summaries } = useActiveScan()
  const { activeId } = useScans()
  const index = useMemo(() => (scan ? buildIndex(scan) : null), [scan])
  const state: 'loading' | 'empty' | 'error' | 'ready' = loading ? 'loading' : scan && index ? 'ready' : summaries.length ? 'error' : 'empty'
  return { scan, index, summaries, activeId, state }
}

const VIEW_KEY = 'dsg.codebase.inventoryView'
export type InventoryView = 'table' | 'gallery'
export function readInventoryView(): InventoryView {
  try { return sessionStorage.getItem(VIEW_KEY) === 'gallery' ? 'gallery' : 'table' } catch { return 'table' }
}
export function writeInventoryView(v: InventoryView) {
  try { sessionStorage.setItem(VIEW_KEY, v) } catch { /* private mode: the choice just does not persist */ }
}
