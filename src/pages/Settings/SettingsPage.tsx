import type { RouteId } from '../../hooks/useHashRoute'
import { useQueryParam } from '../../hooks/useQueryParam'
import { PageHeader } from '../../components/common'
import { SectionNav } from './SectionNav'
import { PANEL_ID, SECTIONS, tabId, type SectionId } from './sections'
import { GeneralSection } from './GeneralSection'
import { DesignSystemSection } from './DesignSystemSection'
import { ExportSection } from './ExportSection'
import { WorkspaceSection } from './WorkspaceSection'
import { DataSection } from './DataSection'
import { useRestoreNotice } from './restoreNotice'

export default function SettingsPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const [section, setSection] = useQueryParam<SectionId>('settings', 's', 'general', SECTIONS)
  useRestoreNotice()

  const changeSection = (id: SectionId) => {
    if (id === section) return
    setSection(id)
    // The page scrolls inside <main>; a new section starts at its top
    document.getElementById('main')?.scrollTo({ top: 0 })
  }

  return (
    <>
      <PageHeader title="Settings" description="Defaults, export options and local data. Changes are saved as you make them." />

      <div className="grid grid-cols-1 gap-5 min-[900px]:grid-cols-[176px_minmax(0,1fr)] min-[900px]:gap-8">
        <SectionNav value={section} onChange={changeSection} />
        <div role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(section)} className="@container flex min-w-0 max-w-[860px] flex-col gap-4">
          {section === 'general' && <GeneralSection />}
          {section === 'design-system' && <DesignSystemSection />}
          {section === 'export' && <ExportSection />}
          {section === 'workspace' && <WorkspaceSection onNavigate={onNavigate} />}
          {section === 'data' && <DataSection />}
        </div>
      </div>
    </>
  )
}
