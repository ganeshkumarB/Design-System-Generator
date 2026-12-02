import { Badge } from '../../components/common'
import type { ChangeRecord } from '../../figma/types/figma.types'

export const SOURCE_LABEL: Record<ChangeRecord['source'], string> = { 'local-edit': 'Local edit', import: 'Import', sync: 'Sync', restore: 'Restore', 'quick-fix': 'Quick fix', generate: 'Generate' }

export function ConnectionStatus() {
  return (
    <div className="flex flex-wrap items-start gap-3 rounded-card border border-line bg-surface px-4 py-3">
      <Badge tone="neutral">No live connection</Badge>
      <p className="min-w-[260px] flex-1 text-[12.5px] leading-[1.55] text-ink-2">This app runs in your browser and cannot read or write Figma documents directly; Figma exposes that only to plugins running inside Figma. Everything here is local import and export of token JSON. The optional plugin in <span className="font-mono">figma-plugin/</span> creates native variables from the exported files inside Figma, and needs no account token or paid API.</p>
    </div>
  )
}
