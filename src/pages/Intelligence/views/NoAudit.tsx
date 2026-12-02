import { Play, Sparkles } from 'lucide-react'
import { Button, EmptyState } from '../../../components/common'
import type { AuditApi } from '../IntelligencePage'

export function NoAudit({ audit, what = 'this view' }: { audit: AuditApi; what?: string }) {
  return (
    <EmptyState
      icon={<Sparkles size={18} />}
      title="No audit yet"
      description={`Run the audit to populate ${what}. It takes well under a second and only reads the tokens, themes and component registry stored in this browser.`}
      action={<Button variant="primary" icon={<Play size={14} />} onClick={audit.run} loading={audit.running}>Run audit</Button>}
    />
  )
}
