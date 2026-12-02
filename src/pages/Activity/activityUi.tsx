import { Blocks, Braces, Download, FileInput, FolderOpen, Gauge, HardDriveDownload, History, SunMoon, type LucideIcon } from 'lucide-react'
import type { ActivityEvent, ActivityKind } from '../../workspace/activity'
import { formatRelative } from '../../utils/format'

export const KIND_META: Record<ActivityKind, { label: string; icon: LucideIcon }> = {
  project: { label: 'Projects', icon: FolderOpen },
  tokens: { label: 'Tokens', icon: Braces },
  theme: { label: 'Themes', icon: SunMoon },
  component: { label: 'Components', icon: Blocks },
  import: { label: 'Imports', icon: FileInput },
  export: { label: 'Exports', icon: Download },
  audit: { label: 'Audits', icon: Gauge },
  version: { label: 'Versions', icon: History },
  backup: { label: 'Backups', icon: HardDriveDownload },
}

/** One timeline entry; `actions` holds whatever the surrounding page can do with it */
export function ActivityRow({ event, actions, showProject = true }: { event: ActivityEvent; actions?: React.ReactNode; showProject?: boolean }) {
  const meta = KIND_META[event.kind] ?? KIND_META.project
  const Icon = meta.icon
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-ink-3"><Icon size={14} aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium leading-5 text-ink">{event.title}</p>
        <p className="text-[12px] leading-[1.45] text-ink-3">
          <span className="sr-only">{meta.label}. </span>
          {showProject && event.systemName && <><span className="text-ink-2">{event.systemName}</span> · </>}
          <time dateTime={event.at} title={new Date(event.at).toLocaleString()}>{formatRelative(event.at)}</time>
          {event.detail && <> · <span className="break-words">{event.detail}</span></>}
        </p>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </li>
  )
}
