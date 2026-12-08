import { useEffect, useState } from 'react'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { Button, Card } from '../../components/common'
import { cx } from '../../utils/format'
import { PRE_UPGRADE_KEY, RECOVERY_KEY, formatBytes } from '../../workspace/storage'

export interface UsageRow { key: string; bytes: number }

const KEY_LABELS: Record<string, string> = {
  'dsg.systems.v1': 'Projects',
  'dsg.versions.v1': 'Version history',
  'dsg.components.v1': 'Custom components',
  'dsg.activity.v1': 'Activity timeline',
  'dsg.audit.v1': 'Audit results',
  'dsg.figma.changes.v1': 'Token change history',
  'dsg.figma.snapshots.v1': 'Sync snapshots',
  'dsg.prefs.v1': 'Settings',
  'dsg.templates.v1': 'My templates',
  'dsg.playground.v1': 'Playground state',
  'dsg.cg.draft.v1': 'Component draft',
  'dsg.cg.presets.v1': 'Saved component style presets',
  'dsg.profile.v1': 'Profile',
  [PRE_UPGRADE_KEY]: 'Pre-upgrade copy',
  [RECOVERY_KEY]: 'Unreadable data set aside',
  'dsg.schema': 'Data format version',
  'dsg.lastRoute': 'Last page visited',
  'dsg.sidebarCollapsed': 'Sidebar state',
  'dsg.export.includeThemes': 'Themes included in exports',
  'dsg.a11y.manual.v1': 'Accessibility manual review',
  'dsg.search.recent.v1': 'Recently used search results',
  'dsg.search.favorites.v1': 'Search favourites',
  'dsg.codebase.activeScan': 'Codebase scan in view',
  'dsg.codebase.reviews.v1': 'Design system match decisions',
}

/** Browsers do not report the real limit for this kind of storage; 5 MB is the usual figure */
const REFERENCE_BYTES = 5 * 1024 * 1024
const NEARLY_FULL = 80

/** `formatBytes` stops at megabytes, which reads badly for a quota of many gigabytes */
const formatLarge = (bytes: number) => (bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : formatBytes(bytes))

export function StorageCard({ rows, onRefresh }: { rows: UsageRow[]; onRefresh: () => void }) {
  const [estimate, setEstimate] = useState<StorageEstimate | null>(null)

  useEffect(() => {
    let live = true
    navigator.storage?.estimate?.().then((e) => { if (live) setEstimate(e) }).catch(() => { /* no estimate in this browser */ })
    return () => { live = false }
  }, [rows])

  const total = rows.reduce((sum, r) => sum + r.bytes, 0)
  const share = (total / REFERENCE_BYTES) * 100
  const shareLabel = total === 0 ? '0%' : share < 1 ? 'less than 1%' : `${Math.round(share)}%`
  const nearlyFull = share >= NEARLY_FULL

  return (
    <Card
      title="Storage"
      description="What this app keeps in this browser's local storage, largest first."
      actions={<Button size="sm" icon={<RefreshCw size={13} aria-hidden />} onClick={onRefresh}>Refresh</Button>}
    >
      {rows.length === 0 ? (
        <p className="text-[12.5px] leading-[1.5] text-ink-2">Nothing is stored, or this browser is not allowing local storage.</p>
      ) : (
        <table className="w-full border-collapse text-[12.5px]">
          <caption className="sr-only">Data stored by this app in this browser, largest first</caption>
          <thead>
            <tr className="border-b border-line text-[11.5px] uppercase tracking-[0.06em] text-ink-3">
              <th scope="col" className="pb-2 text-left font-semibold">Data</th>
              <th scope="col" className="pb-2 text-right font-semibold">Size</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const label = KEY_LABELS[r.key]
              return (
                <tr key={r.key} className="border-b border-line">
                  <th scope="row" className="py-1.5 pr-4 text-left font-normal text-ink">
                    {label ? <>{label} <span className="ml-1 break-all font-mono text-[11.5px] text-ink-3">{r.key}</span></> : <span className="break-all font-mono text-[12px]">{r.key}</span>}
                  </th>
                  <td className="tabular whitespace-nowrap py-1.5 text-right text-ink-2">{formatBytes(r.bytes)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="pt-2 text-left font-semibold text-ink">Total</th>
              <td className="tabular whitespace-nowrap pt-2 text-right font-semibold text-ink">{formatBytes(total)}</td>
            </tr>
          </tfoot>
        </table>
      )}

      <div className="mt-4">
        <div aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div className={cx('h-full rounded-full', nearlyFull ? 'bg-red-600' : 'bg-navy-700 dark:bg-ink-2')} style={{ width: `${Math.min(100, share)}%` }} />
        </div>
        <p className="tabular mt-2 text-[12.5px] text-ink">{formatBytes(total)} of about 5 MB ({shareLabel})</p>
        {nearlyFull && (
          <p className="mt-1 flex items-start gap-1.5 text-[12.5px] leading-[1.45] text-red-700">
            <TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />
            Storage is nearly full. Download a backup, then remove versions or projects you no longer need.
          </p>
        )}
        <p className="mt-1 text-[12px] leading-[1.5] text-ink-3">Browsers usually allow about 5 MB per site for this kind of storage. The exact limit varies by browser.</p>
        {estimate?.usage !== undefined && estimate.quota !== undefined && (
          <p className="tabular mt-1 text-[12px] leading-[1.5] text-ink-3">Browser estimate for this site: {formatLarge(estimate.usage)} used of {formatLarge(estimate.quota)}. This figure also covers IndexedDB.</p>
        )}
        <p className="mt-1 text-[12px] leading-[1.5] text-ink-3">Reference analyses are stored separately in IndexedDB and are not part of backups.</p>
      </div>
    </Card>
  )
}
