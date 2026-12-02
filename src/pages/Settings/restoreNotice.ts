import { useEffect } from 'react'
import { useToast } from '../../hooks/useToast'

/**
 * A restore ends with a page reload, so its confirmation has to survive the
 * reload. Session storage holds it for that one hop; it is read once and removed.
 */
const NOTICE_KEY = 'dsg.settings.restored'

export function rememberRestore(projects: number) {
  try { sessionStorage.setItem(NOTICE_KEY, String(projects)) } catch { /* the restore still happened; only the confirmation is lost */ }
}

export function useRestoreNotice() {
  const { toast } = useToast()
  useEffect(() => {
    let raw: string | null = null
    try {
      raw = sessionStorage.getItem(NOTICE_KEY)
      if (raw !== null) sessionStorage.removeItem(NOTICE_KEY)
    } catch { /* session storage unavailable */ }
    if (raw === null) return
    const projects = Number(raw) || 0
    toast({ title: 'Backup restored', description: `${projects} project${projects === 1 ? '' : 's'} loaded from the backup file.`, duration: 6000 })
  }, [toast])
}
