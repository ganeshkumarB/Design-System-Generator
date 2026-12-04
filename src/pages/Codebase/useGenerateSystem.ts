import { useState } from 'react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { ScanResult } from '../../codebase/types'
import { buildSystemFromScan } from '../../codebase/importSystem'
import { codebaseStore } from '../../codebase/store'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'

/** "Generate system" from a scan: builds the system, makes it active and opens its Overview */
export function useGenerateSystem(onNavigate: (id: RouteId) => void) {
  const { addSystem } = useDesignSystem()
  const { toast } = useToast()
  const [busy, setBusy] = useState<string | null>(null)

  const generate = async (scanOrId: ScanResult | string) => {
    const id = typeof scanOrId === 'string' ? scanOrId : scanOrId.id
    if (busy) return
    setBusy(id)
    try {
      const scan = typeof scanOrId === 'string' ? await codebaseStore.get(scanOrId) : scanOrId
      if (!scan) throw new Error('The scan is no longer stored in this browser.')
      const { system, notes } = buildSystemFromScan(scan)
      addSystem(system, true, `Generated from the codebase ${scan.source.label}`)
      const review = system.components?.filter((c) => c.status === 'review').length ?? 0
      toast({ title: `Generated ${system.name}`, description: `${system.components?.length ?? 0} components imported${review ? `, ${review} to review` : ''}.${notes.length ? ` ${notes.length} import ${notes.length === 1 ? 'note' : 'notes'} on the Overview.` : ''}` })
      onNavigate('overview')
    } catch (err) {
      toast({ title: 'The system could not be generated', description: err instanceof Error ? err.message : undefined, variant: 'error' })
    } finally { setBusy(null) }
  }
  return { generate, busy }
}
