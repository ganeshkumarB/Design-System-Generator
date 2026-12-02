import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { Button } from './Button'

interface Props {
  children: ReactNode
  /** `page` keeps the shell usable around the failure; `app` is the last line of defence */
  scope?: 'page' | 'app'
  /** Shown as "<label> could not be displayed" */
  label?: string
}

interface State { error: Error | null }

const isChunkError = (e: Error) => /dynamically imported module|Importing a module script failed|ChunkLoadError|error loading dynamically/i.test(`${e.name} ${e.message}`)

/**
 * Catches render errors so one broken page never blanks the whole app. Saved
 * work lives in browser storage and is not touched by a render failure, which
 * the message says plainly because that is the user's first worry.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Render error', error, info.componentStack)
  }

  private retry = () => {
    // A page whose code failed to download needs a real reload; anything else can simply render again
    if (this.state.error && isChunkError(this.state.error)) window.location.reload()
    else this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const chunk = isChunkError(error)
    const scope = this.props.scope ?? 'page'
    return (
      <div role="alert" className={scope === 'app' ? 'flex min-h-screen items-center justify-center bg-canvas p-6' : 'flex min-h-[50vh] items-center justify-center py-10'}>
        <div className="w-full max-w-[520px] rounded-card border border-line bg-surface p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600"><TriangleAlert size={18} aria-hidden /></span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold leading-6 text-ink">{chunk ? 'This page could not be loaded' : `${this.props.label ?? 'This page'} could not be displayed`}</h2>
              <p className="mt-1 text-[13px] leading-[1.55] text-ink-2">
                {chunk
                  ? 'The code for this page did not download, usually because the connection dropped or the app was updated. Reloading fetches it again.'
                  : 'Something went wrong while drawing this page. Your design systems are stored in this browser and were not changed by this error.'}
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button variant="primary" icon={<RefreshCw size={14} aria-hidden />} onClick={this.retry}>{chunk ? 'Reload' : 'Try again'}</Button>
            {scope === 'page' && <Button onClick={() => { window.location.hash = '#/home'; this.setState({ error: null }) }}>Go to Home</Button>}
            {!chunk && <Button variant="ghost" onClick={() => window.location.reload()}>Reload the app</Button>}
          </div>
          {!chunk && (
            <details className="mt-4 text-[12px] text-ink-3">
              <summary className="cursor-pointer select-none font-medium text-ink-2">Technical details</summary>
              <pre className="scrollbar-thin mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-[10px] bg-slate-50 p-3 font-mono text-[11.5px] leading-[1.5] text-ink-2">{error.name}: {error.message}</pre>
              <p className="mt-2">If it keeps happening, download a backup from Settings, Data before continuing.</p>
            </details>
          )}
        </div>
      </div>
    )
  }
}
