/** Download a project in the default format chosen in Settings; returns the file names written */
import type { DesignSystem } from '../types/designSystem'
import { BUNDLE, artifact, slugFilename, type ExportArtifact } from '../engine/exporters'
import { downloadText } from '../utils/download'
import type { Prefs } from './prefs'

export function exportProject(ds: DesignSystem, prefs: Prefs): string[] {
  const format = prefs.export.defaultFormat
  const ids: ExportArtifact['id'][] = format === 'bundle' ? BUNDLE.map((a) => a.id) : [format === 'json' ? (prefs.export.jsonFormat === 'app' ? 'json-app' : 'json') : format]
  return ids.map((id) => {
    const art = artifact(id)
    const name = slugFilename(ds, art.filename)
    downloadText(name, art.build(ds), art.mime)
    return name
  })
}
