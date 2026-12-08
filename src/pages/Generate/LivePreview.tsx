import { Moon, Sun } from 'lucide-react'
import type { DesignSystem } from '../../types/designSystem'
import { DsPreview, SegmentedControl } from '../../components/common'

type PreviewTheme = 'light' | 'dark'

/** Compact mini-product rendered from the system the current form would generate */
export function LivePreview({ ds, theme, onThemeChange }: { ds: DesignSystem; theme: PreviewTheme; onThemeChange: (t: PreviewTheme) => void }) {
  const families = ds.colors.filter((f) => f.role !== 'custom')
  return (
    <section aria-labelledby="live-preview-title" className="rounded-card border border-line bg-surface shadow-card">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 id="live-preview-title" className="text-[13px] font-semibold text-ink">Live preview</h2>
          <p className="text-[12px] text-ink-3">Updates as you configure</p>
        </div>
        <SegmentedControl<PreviewTheme>
          size="sm"
          ariaLabel="Preview theme"
          value={theme}
          onChange={onThemeChange}
          options={[
            { value: 'light', label: <><Sun size={13} aria-hidden />Light</> },
            { value: 'dark', label: <><Moon size={13} aria-hidden />Dark</> },
          ]}
        />
      </header>

      <DsPreview ds={ds} themeId={theme} pinned className="rounded-b-card p-4" aria-live="polite" aria-atomic="false">
        <div className="ds-card">
          <div className="ds-card__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--ds-spacing-4)' }}>
            <div>
              <h3 className="ds-h3">{ds.name}</h3>
              <p className="ds-body ds-text-secondary" style={{ margin: '4px 0 0' }}>
                {ds.typography.heading.family} headings with {ds.typography.body.family} body, {ds.input.density} density.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 'var(--ds-gap)', flexWrap: 'wrap' }}>
              <button type="button" className="ds-btn ds-btn--primary">Primary action</button>
              <button type="button" className="ds-btn ds-btn--secondary">Secondary</button>
            </div>
            <label className="ds-field">
              <span className="ds-label">Workspace name</span>
              <input className="ds-input" defaultValue="Northstar Ops" aria-label="Workspace name" readOnly />
            </label>
            <div style={{ display: 'flex', gap: 'var(--ds-gap)', flexWrap: 'wrap' }}>
              <span className="ds-badge ds-badge--success"><span className="ds-badge__dot" aria-hidden />Healthy</span>
              <span className="ds-badge ds-badge--warning"><span className="ds-badge__dot" aria-hidden />Degraded</span>
              <span className="ds-badge ds-badge--error"><span className="ds-badge__dot" aria-hidden />Failing</span>
            </div>
          </div>
        </div>

        <ul aria-label="Colour families at shade 500" style={{ display: 'grid', gridTemplateColumns: `repeat(${families.length}, 1fr)`, gap: 6, listStyle: 'none', margin: '12px 0 0', padding: 0 }}>
          {families.map((f) => (
            <li key={f.id} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <span title={`${f.name} 500 · ${f.scale['500']}`} style={{ display: 'block', height: 28, borderRadius: 'var(--ds-radius-sm)', background: `var(--ds-color-${f.id}-500)`, border: '1px solid var(--ds-color-border-subtle)' }} />
              <span className="ds-caption" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
            </li>
          ))}
        </ul>
      </DsPreview>
    </section>
  )
}
