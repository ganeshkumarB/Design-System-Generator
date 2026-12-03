import { logActivity } from '../workspace/activity'

/**
 * Save text as a file. Every download is an export of the user's work, so it is
 * recorded in the activity timeline; pass `log: false` for files that are not
 * (the timeline has its own switch for exports in Settings).
 */
export function downloadText(filename: string, content: string, mime = 'text/plain', opts: { log?: boolean } = {}) {
  if (opts.log !== false) {
    logActivity({ kind: 'export', title: '', count: 1, group: 'export', foldWithin: 4000, foldTitle: (c) => (c === 1 ? `Exported ${filename}` : `Exported ${c} files`), detail: c_detail(filename) })
  }
  const blob = new Blob([content], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Running list of file names for a burst of downloads ("Download everything") */
let burst: { at: number; names: string[] } = { at: 0, names: [] }
function c_detail(filename: string): string | undefined {
  const now = Date.now()
  burst = now - burst.at < 4000 ? { at: now, names: [...burst.names, filename] } : { at: now, names: [filename] }
  return burst.names.length > 1 ? burst.names.join(', ') : undefined
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through to legacy path */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

/** Save bytes (a ZIP archive, say) as a file; recorded in the activity timeline like text exports */
export function downloadBytes(filename: string, bytes: Uint8Array, mime = 'application/octet-stream') {
  logActivity({ kind: 'export', title: '', count: 1, group: 'export', foldWithin: 4000, foldTitle: (c) => (c === 1 ? `Exported ${filename}` : `Exported ${c} files`), detail: c_detail(filename) })
  const blob = new Blob([bytes.slice().buffer as ArrayBuffer], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
