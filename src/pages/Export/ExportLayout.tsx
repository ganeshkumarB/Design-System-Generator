import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Download, Moon, Sun } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { BUNDLE, slugFilename } from '../../engine/exporters'
import { Button, Card, KeyValue, PageHeader, Tabs } from '../../components/common'
import { downloadText } from '../../utils/download'
import { formatRelative } from '../../utils/format'
import { baseTheme, countTokens, loadIncluded, saveIncluded, withThemes } from './exportHelpers'

export type ExportRoute = 'css' | 'json' | 'tailwind' | 'code' | 'docs'

export const EXPORT_TABS: { id: ExportRoute; label: string }[] = [
  { id: 'css', label: 'CSS variables' },
  { id: 'json', label: 'Tokens JSON' },
  { id: 'tailwind', label: 'Tailwind' },
  { id: 'code', label: 'Component code' },
  { id: 'docs', label: 'Documentation' },
]

/**
 * Shared frame for the export centre: format tabs, a right rail with the
 * summary, theme selection and Download all. Children receive the system
 * filtered to the included themes so every artefact agrees with the rail.
 */
export function ExportLayout({ route, title, hint, onNavigate, children }: {
  route: ExportRoute
  title: string
  hint: string
  onNavigate: (id: RouteId) => void
  children: (ds: DesignSystem) => ReactNode
}) {
  const { active, saveState, lastSavedAt } = useDesignSystem()
  const { toast } = useToast()
  const [included, setIncluded] = useState<Set<string>>(() => loadIncluded(active))
  useEffect(() => { saveIncluded(active, included) }, [active, included])

  const base = baseTheme(active)
  const ds = useMemo(() => withThemes(active, included), [active, included])
  const tokenCount = useMemo(() => countTokens(ds), [ds])

  const toggle = (id: string) => setIncluded((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else next.add(id); return next })

  const downloadAll = () => {
    for (const art of BUNDLE) downloadText(slugFilename(ds, art.filename), art.build(ds), art.mime)
    toast({ title: `Downloaded ${BUNDLE.length} files`, description: BUNDLE.map((a) => slugFilename(ds, a.filename)).join(', ') })
  }

  return (
    <>
      <PageHeader title={title} description={hint} />
      <Tabs value={route} onChange={onNavigate} items={EXPORT_TABS} ariaLabel="Export format" className="mb-5" />

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 min-w-0 xl:col-span-8">{children(ds)}</div>

        <aside className="col-span-12 xl:col-span-4">
          <div className="flex flex-col gap-4 xl:sticky xl:top-0">
            <Card title="Export summary">
              <dl className="-my-1.5 divide-y divide-line">
                <KeyValue label="System" value={ds.name} />
                <KeyValue label="Version" value={ds.version} mono />
                <KeyValue label="Themes included" value={ds.themes.map((t) => t.name).join(', ')} />
                <KeyValue label="Tokens" value={tokenCount.toLocaleString()} mono />
                <KeyValue label="Generated" value={<time dateTime={ds.updatedAt} title={new Date(ds.updatedAt).toLocaleString()}>{formatRelative(ds.updatedAt)}</time>} />
              </dl>
              <Button variant="primary" icon={<Download size={14} />} onClick={downloadAll} className="mt-4 w-full">Download all ({BUNDLE.length} files)</Button>
              <p className="mt-2 text-[11.5px] leading-[1.45] text-ink-3">{BUNDLE.map((a) => a.filename).join(', ')}. Component sources download from the Components tab. Your browser may ask once to allow multiple downloads.</p>
            </Card>

            <Card title="Include themes" description={<>The light theme is always exported as <span className="font-mono">:root</span>; others become <span className="font-mono">[data-theme="id"]</span> blocks.</>}>
              <ul className="-my-1 flex flex-col">
                {active.themes.map((t) => {
                  const isBase = t.id === base.id
                  const checked = isBase || included.has(t.id)
                  const inputId = `include-theme-${t.id}`
                  return (
                    <li key={t.id} className="flex items-center gap-3 py-1.5">
                      <input id={inputId} type="checkbox" checked={checked} disabled={isBase} onChange={() => toggle(t.id)} className="h-4 w-4 shrink-0 rounded border-line-strong accent-accent-600 disabled:opacity-60" />
                      <label htmlFor={inputId} className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-ink">
                        {t.mode === 'dark' ? <Moon size={13} aria-hidden className="text-ink-3" /> : <Sun size={13} aria-hidden className="text-ink-3" />}
                        <span className="truncate">{t.name}</span>
                        <span className="font-mono text-[11.5px] text-ink-4">{t.id}</span>
                      </label>
                      {isBase && <span className="shrink-0 text-[11px] font-medium text-ink-3">Base</span>}
                    </li>
                  )
                })}
              </ul>
            </Card>

            <p className="px-1 text-[12px] leading-[1.5] text-ink-3" aria-live="polite">
              Exports always reflect the latest saved state{saveState === 'saved' && lastSavedAt ? ` (saved ${formatRelative(lastSavedAt)})` : saveState === 'dirty' ? ' (saving…)' : ''}. Edit a token anywhere and the files here update.
            </p>
          </div>
        </aside>
      </div>
    </>
  )
}
