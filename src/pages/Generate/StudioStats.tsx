import { useMemo, type ReactNode } from 'react'
import { Braces, ShieldCheck, Type } from 'lucide-react'
import type { DesignSystem } from '../../types/designSystem'
import { SHADE_KEYS } from '../../types/designSystem'
import { auditAccessibility } from '../../engine/a11y'
import { countTokens } from '../Export/exportHelpers'
import { cx } from '../../utils/format'

/**
 * Three facts about the system the form would generate right now. Every number
 * and every bar comes from that system; nothing here is a trend or an estimate.
 */
export function StudioStats({ ds }: { ds: DesignSystem }) {
  const stats = useMemo(() => {
    const report = auditAccessibility(ds)
    const checks = report.themes.flatMap((t) => t.checks).filter((c) => c.ratio !== null)
    const sizes = [...ds.typography.styles].map((s) => s.fontSize).sort((a, b) => a - b)
    return {
      tokens: countTokens(ds),
      scale: ds.colors.find((c) => c.role === 'primary')?.scale,
      styles: ds.typography.styles.length,
      sizes,
      pass: report.counts.pass,
      warn: report.counts.warn,
      fail: report.counts.fail,
      total: report.counts.pass + report.counts.warn + report.counts.fail,
      ratios: checks.slice(0, 10).map((c) => ({ ratio: c.ratio ?? 0, status: c.status })),
      target: report.target.toUpperCase(),
      themes: ds.themes.length,
    }
  }, [ds])

  const contrastTone = stats.fail ? 'danger' : stats.warn ? 'warning' : 'success'
  return (
    <ul aria-label="What this configuration generates" className="grid grid-cols-3 gap-2 sm:gap-3">
      <StatCard
        icon={<Braces size={17} aria-hidden />}
        label="Tokens"
        value={stats.tokens.toLocaleString()}
        chip={`${stats.themes} themes`}
        visual={stats.scale && (
          <span aria-hidden className="flex h-11 items-end gap-[3px]">
            {SHADE_KEYS.map((k, i) => <span key={k} className="w-[5px] rounded-full" style={{ height: `${28 + i * 6.5}%`, background: stats.scale![k] }} />)}
          </span>
        )}
      />
      <StatCard
        icon={<Type size={17} aria-hidden />}
        label="Type styles"
        value={String(stats.styles)}
        chip={`${ds.typography.baseSize}px base`}
        visual={
          <span aria-hidden className="flex h-11 items-end gap-[3px]">
            {stats.sizes.map((s, i) => <span key={i} className="w-[5px] rounded-full bg-accent-300" style={{ height: `${Math.max(18, (s / stats.sizes[stats.sizes.length - 1]) * 100)}%`, opacity: 0.45 + (i / stats.sizes.length) * 0.55 }} />)}
          </span>
        }
      />
      <StatCard
        icon={<ShieldCheck size={17} aria-hidden />}
        label="Contrast checks"
        value={`${stats.pass}/${stats.total}`}
        chip={stats.fail ? `${stats.fail} failing` : stats.warn ? `${stats.warn} to review` : `All pass ${stats.target}`}
        chipTone={contrastTone}
        visual={
          <span aria-hidden className="flex h-11 items-end gap-[3px]">
            {stats.ratios.map((r, i) => (
              <span key={i} className={cx('w-[5px] rounded-full', r.status === 'fail' ? 'bg-red-400' : r.status === 'warn' ? 'bg-amber-300' : 'bg-emerald-300')} style={{ height: `${Math.min(100, Math.max(18, (r.ratio / 12) * 100))}%` }} />
            ))}
          </span>
        }
      />
    </ul>
  )
}

const CHIP_TONES = {
  neutral: 'bg-slate-100 text-ink-2',
  success: 'bg-emerald-50 text-emerald-800',
  warning: 'bg-amber-50 text-amber-800',
  danger: 'bg-red-50 text-red-700',
}

function StatCard({ icon, label, value, chip, chipTone = 'neutral', visual }: { icon: ReactNode; label: string; value: string; chip: string; chipTone?: keyof typeof CHIP_TONES; visual: ReactNode }) {
  return (
    <li className="@container flex min-w-0 flex-col gap-2.5 rounded-card border border-line bg-surface/95 p-3 shadow-card backdrop-blur sm:gap-3 sm:p-4">
      <span className="flex min-w-0 items-center gap-2 text-[12px] font-medium text-ink-2 sm:text-[13px]">
        <span className="hidden shrink-0 text-accent-600 sm:inline">{icon}</span><span className="truncate">{label}</span>
      </span>
      <span className="flex items-end justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-1.5">
          <span className="text-[22px] font-semibold leading-none tracking-[-0.02em] text-ink tabular sm:text-[28px]">{value}</span>
          <span className={cx('inline-flex h-5 max-w-full items-center truncate rounded-full px-2 text-[11px] font-medium', CHIP_TONES[chipTone])}>{chip}</span>
        </span>
        {/* Bars only where they fit beside the number; the number is what matters */}
        <span className="hidden shrink-0 @min-[220px]:flex">{visual}</span>
      </span>
    </li>
  )
}
