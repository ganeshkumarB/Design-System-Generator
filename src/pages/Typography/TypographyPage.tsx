import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useFontStatus } from '../../hooks/useFontStatus'
import { auditAccessibility } from '../../engine/a11y'
import { typeIssues } from '../../engine/typeScale'
import { PageHeader, SegmentedControl } from '../../components/common'
import { SpecimenList } from './SpecimenList'
import { StyleProperties, SystemSettings } from './TypeInspector'
import { InContext, TypeTokens } from './TypeViews'

type View = 'styles' | 'context'
type Mode = 'design' | 'tokens'

/**
 * One view for type: the specimen is the editor and the inspector edits what is selected.
 * Nothing selected shows the system's settings (families, scale, checks).
 */
export default function TypographyPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active, activeTheme } = useDesignSystem()
  const t = active.typography
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [view, setView] = useState<View>('styles')
  const [mode, setMode] = useState<Mode>('design')
  const selected = t.styles.find((s) => s.id === selectedId) ?? null
  const issues = useMemo(() => typeIssues(t), [t])
  const fontStatus = useFontStatus([t.heading, t.body, t.mono])
  // When the inspector sits below the list (narrow screens), bring it into view as a style is picked
  const inspectorRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = inspectorRef.current
    if (!selectedId || !el) return
    const r = el.getBoundingClientRect()
    if (r.top > window.innerHeight || r.bottom < 0) el.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [selectedId])

  // Secondary text that fails on the canvas is a type problem as much as a colour one, so it is flagged here too
  const secondaryFail = useMemo(() => {
    const theme = auditAccessibility(active).themes.find((x) => x.themeId === activeTheme.id)
    return theme?.checks.find((c) => c.fgToken === 'text.secondary' && c.bgToken === 'background.canvas' && c.status === 'fail')
  }, [active, activeTheme.id])

  return (
    <>
      <PageHeader
        title="Typography"
        description="Select a style to edit it. With nothing selected, the inspector sets families and the scale."
        actions={
          <>
            <SegmentedControl<View> size="sm" ariaLabel="Specimen view" value={view} onChange={setView} options={[{ value: 'styles', label: 'Styles' }, { value: 'context', label: 'In context' }]} />
            <SegmentedControl<Mode> size="sm" ariaLabel="Design or tokens" value={mode} onChange={setMode} options={[{ value: 'design', label: 'Design' }, { value: 'tokens', label: 'Tokens' }]} />
          </>
        }
      />

      {secondaryFail && (
        <p className="mb-4 flex items-center gap-2 text-[12.5px] text-ink-2">
          <AlertTriangle size={14} aria-hidden className="shrink-0 text-amber-600" />
          Secondary text is {secondaryFail.ratio}:1 on the canvas in {activeTheme.name}, below {secondaryFail.required}:1.
          <button type="button" onClick={() => onNavigate('accessibility')} className="font-medium text-accent-700 underline-offset-2 hover:underline">Fix in Accessibility</button>
        </p>
      )}

      <div className="@container">
        <div className="grid grid-cols-1 items-start gap-5 @min-[720px]:grid-cols-[minmax(0,1fr)_300px] @min-[1000px]:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            {mode === 'tokens' ? (
              <TypeTokens ds={active} selected={selected} />
            ) : view === 'context' ? (
              <InContext ds={active} />
            ) : (
              <SpecimenList ds={active} selected={selectedId} onSelect={setSelectedId} issues={issues} />
            )}
          </div>
          <aside ref={inspectorRef} aria-label={selected ? `${selected.name} properties` : 'Type system settings'} className="rounded-card border border-line bg-surface @min-[720px]:sticky @min-[720px]:top-2">
            {selected ? (
              <StyleProperties t={t} style={selected} issues={issues} onBack={() => setSelectedId(null)} />
            ) : (
              <SystemSettings t={t} issues={issues} fontStatus={fontStatus} onSelect={(id) => { setSelectedId(id); setView('styles'); setMode('design') }} />
            )}
          </aside>
        </div>
      </div>
    </>
  )
}
