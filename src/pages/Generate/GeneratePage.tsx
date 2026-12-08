import { useEffect, useState } from 'react'
import type { PageProps } from '../../App'
import { StartView } from './StartView'
import { TuneView } from './TuneView'
import { readGenerateView } from './startInput'

/**
 * Setup is two screens: choose a starting point, then tune the system beside its preview.
 * The view is read from the hash on every change so the browser's Back moves between them.
 */
export default function GeneratePage({ onNavigate, onGo }: PageProps) {
  const [view, setView] = useState(readGenerateView)
  useEffect(() => {
    const onHash = () => { if (/^#\/generate(\?|$)/.test(window.location.hash)) setView(readGenerateView()) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  if (view.kind === 'start') {
    return (
      <StartView
        onStart={(s) => onGo(`#/generate?start=${s}`)}
        onEdit={(id) => onGo(`#/generate?edit=${encodeURIComponent(id)}`)}
        onTemplates={() => onNavigate('templates')}
        onAllSystems={() => onNavigate('systems')}
      />
    )
  }
  // Keyed by what is being tuned, so moving between two links starts a fresh form
  return <TuneView key={view.kind === 'edit' ? `edit:${view.id}` : `new:${view.start}`} view={view} onBack={() => onGo('#/generate')} onNavigate={onNavigate} />
}
