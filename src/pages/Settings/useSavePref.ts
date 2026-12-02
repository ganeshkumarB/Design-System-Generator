import { useCallback } from 'react'
import { useToast } from '../../hooks/useToast'
import { prefsStore, type Prefs } from '../../workspace/prefs'

let lastWarnedAt = 0

/**
 * Apply a preference change. Changes are silent when they are saved; a toast
 * appears only when the browser could not store the change, at most once every
 * few seconds so a run of toggles does not stack warnings.
 */
export function useSavePref() {
  const { toast } = useToast()
  return useCallback(<S extends keyof Prefs>(section: S, patch: Partial<Prefs[S]>) => {
    if (prefsStore.update(section, patch)) return
    const now = Date.now()
    if (now - lastWarnedAt < 6000) return
    lastWarnedAt = now
    toast({
      title: 'This change could not be saved',
      description: 'The browser did not store it. The setting applies until this tab is closed. Check storage under Settings, Data.',
      variant: 'error',
      duration: 6000,
    })
  }, [toast])
}

export type SavePref = ReturnType<typeof useSavePref>
