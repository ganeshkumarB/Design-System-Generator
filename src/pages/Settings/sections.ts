/** Section ids are kept in the hash (`#/settings?s=data`), so they are part of the app's links */
export const SECTIONS = ['general', 'design-system', 'export', 'workspace', 'data'] as const

export type SectionId = (typeof SECTIONS)[number]

export const SECTION_LABELS: Record<SectionId, string> = {
  general: 'General',
  'design-system': 'Design system',
  export: 'Export',
  workspace: 'Workspace',
  data: 'Data',
}

export const tabId = (id: SectionId) => `settings-tab-${id}`
export const PANEL_ID = 'settings-panel'
