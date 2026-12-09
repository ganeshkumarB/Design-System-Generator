import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { DsPreview, SegmentedControl, Card } from '../../components/common'
import { ViewLink } from './TokenCards'

type Nav = (id: RouteId) => void

export function ThemesCard({ onNavigate, className }: { onNavigate: Nav; className?: string }) {
  const { active, activeTheme, setActiveTheme } = useDesignSystem()
  return (
    <Card title="Themes" description={`${active.themes.length} themes · ${activeTheme.name} is active`} actions={<ViewLink to="themes" onNavigate={onNavigate} />} className={className ?? 'col-span-12 md:col-span-6 lg:col-span-4'}>
      <SegmentedControl
        ariaLabel="Active theme"
        value={activeTheme.id}
        onChange={setActiveTheme}
        options={active.themes.map((t) => ({ value: t.id, label: t.name, title: `${t.mode} mode` }))}
        className="mb-3"
      />
      <div className="grid grid-cols-2 gap-2">
        {active.themes.map((t) => (
          <DsPreview key={t.id} ds={active} theme={t} pinned className="rounded-control border border-line p-3" aria-label={`${t.name} theme preview`}>
            <div className="ds-card">
              <div className="ds-card__body" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="ds-label">{t.name}</span>
                <span className="ds-caption">{t.mode} mode</span>
                <button type="button" className="ds-btn ds-btn--primary ds-btn--sm" tabIndex={-1} style={{ alignSelf: 'flex-start' }}>Button</button>
              </div>
            </div>
          </DsPreview>
        ))}
      </div>
    </Card>
  )
}
