import { useMemo, useState } from 'react'
import { ChevronDown, Merge, RotateCcw, Trash2 } from 'lucide-react'
import { SHADE_KEYS } from '../../types/designSystem'
import type { AnalysisEdits, PaletteAnalysis, SemanticRole } from '../types/analyzer.types'
import { Badge, Button, Card, ColorInput, ColorSwatch, CopyButton, IconButton, Select } from '../../components/common'
import { generateScale, formatHsl, formatRgb, normalizeHex, isValidHex } from '../../engine/color'
import { effectiveColors } from '../effective'
import { ConfidenceBadge } from './ConfidenceBadge'
import { cx } from '../../utils/format'

const ROLES: Array<{ value: SemanticRole; label: string }> = [
  { value: 'ignore', label: 'Not used' }, { value: 'primary', label: 'Primary' }, { value: 'secondary', label: 'Secondary' }, { value: 'neutral', label: 'Neutral' },
  { value: 'background', label: 'Background' }, { value: 'surface', label: 'Surface' }, { value: 'text', label: 'Text' },
  { value: 'success', label: 'Success' }, { value: 'warning', label: 'Warning' }, { value: 'error', label: 'Error' }, { value: 'info', label: 'Info' },
]

export function ColorExtractionPanel({ palette, edits, onEdits }: { palette: PaletteAnalysis; edits: AnalysisEdits; onEdits: (next: AnalysisEdits) => void }) {
  const colors = useMemo(() => effectiveColors(palette.colors, edits), [palette, edits])
  const [shadesFor, setShadesFor] = useState<string | null>(null)
  const [merging, setMerging] = useState<string | null>(null)
  const removed = palette.colors.filter((c) => edits.removedColors.includes(c.id))
  const total = colors.reduce((n, c) => n + c.share, 0) || 1

  const setRole = (id: string, role: SemanticRole) => onEdits({ ...edits, colorRoles: { ...edits.colorRoles, [id]: role } })
  const setValue = (id: string, hex: string) => { if (isValidHex(hex)) onEdits({ ...edits, colorValues: { ...edits.colorValues, [id]: normalizeHex(hex) } }) }
  const remove = (id: string) => onEdits({ ...edits, removedColors: [...edits.removedColors, id] })
  const restore = (id: string) => onEdits({ ...edits, removedColors: edits.removedColors.filter((x) => x !== id) })
  const merge = (fromId: string, intoId: string) => {
    // Merging keeps the target's hex and hides the source; the engine's share figures stay as sampled
    const roles = { ...edits.colorRoles }
    if (roles[fromId] && !roles[intoId]) roles[intoId] = roles[fromId]
    delete roles[fromId]
    onEdits({ ...edits, colorRoles: roles, removedColors: [...edits.removedColors, fromId] })
    setMerging(null)
  }
  const resetAll = () => onEdits({ ...edits, colorRoles: {}, colorValues: {}, removedColors: [] })

  return (
    <div className="flex flex-col gap-4">
      <Card
        title="Extracted palette"
        description={`${colors.length} colours after clustering ${palette.distinctBins.toLocaleString()} quantised bins from ${palette.sampledPixels.toLocaleString()} sampled pixels.${palette.gradientLikely ? ' Gradients or photography detected: shares are approximate.' : ''}`}
        actions={<><ConfidenceBadge c={palette.confidence} />{(Object.keys(edits.colorRoles).length > 0 || edits.removedColors.length > 0 || Object.keys(edits.colorValues).length > 0) && <Button size="xs" variant="ghost" icon={<RotateCcw size={12} />} onClick={resetAll}>Reset edits</Button>}</>}
        padded={false}
      >
        <div className="flex h-5 w-full overflow-hidden" aria-label="Colour distribution" role="img">
          {colors.map((c) => <span key={c.id} title={`${c.hex} · ${(c.share * 100).toFixed(1)}%`} style={{ width: `${(c.share / total) * 100}%`, background: c.hex }} />)}
        </div>
        <ul>
          {colors.map((c) => (
            <li key={c.id} className={cx('border-b border-line last:border-b-0', c.role !== 'ignore' && 'bg-slate-50/60')}>
              <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <ColorInput value={c.hex} onChange={(hex) => setValue(c.id, hex)} label={`Edit ${c.hex}`} />
                <div className="min-w-[150px]">
                  <p className="flex items-center gap-2 font-mono text-[12.5px] text-ink">{c.hex.toUpperCase()}<CopyButton value={c.hex} label="Copy hex" compact size="xs" />{c.edited && <Badge tone="accent">edited</Badge>}</p>
                  <p className="text-[11px] text-ink-3">{formatRgb(c.hex)} · {formatHsl(c.hex)}</p>
                </div>
                <div className="w-[120px] text-[12px]">
                  <p className="font-mono tabular text-ink">{(c.share * 100).toFixed(1)}%</p>
                  <p className="text-[11px] text-ink-3">{c.count.toLocaleString()} px{c.merged.length > 1 ? ` · ${c.merged.length} bins` : ''}</p>
                </div>
                <div className="flex min-w-[140px] flex-1 flex-wrap gap-1">{c.groups.map((g) => <Badge key={g}>{g}</Badge>)}</div>
                <div className="w-[150px]">
                  <label className="sr-only" htmlFor={`role-${c.id}`}>Semantic role for {c.hex}</label>
                  <Select id={`role-${c.id}`} selectSize="sm" value={c.role} onChange={(e) => setRole(c.id, e.target.value as SemanticRole)} options={ROLES} />
                </div>
                <div className="flex items-center gap-0.5">
                  <IconButton label="Generate shades" size="sm" onClick={() => setShadesFor(shadesFor === c.id ? null : c.id)}><ChevronDown size={14} className={cx(shadesFor === c.id && 'rotate-180')} /></IconButton>
                  <IconButton label="Merge into another colour" size="sm" onClick={() => setMerging(merging === c.id ? null : c.id)}><Merge size={14} /></IconButton>
                  <IconButton label="Remove colour" size="sm" onClick={() => remove(c.id)} className="hover:text-red-600"><Trash2 size={14} /></IconButton>
                </div>
              </div>
              {c.suggestions.length > 0 && <p className="px-4 pb-2 text-[11.5px] text-ink-3">Suggested: {c.suggestions.slice(0, 2).map((s) => `${s.role} (${Math.round(s.confidence * 100)}%: ${s.reason})`).join(' · ')}</p>}
              {merging === c.id && (
                <div className="flex flex-wrap items-center gap-2 border-t border-line bg-slate-50 px-4 py-2 text-[12px]">
                  <span className="text-ink-2">Merge into</span>
                  {colors.filter((o) => o.id !== c.id).slice(0, 10).map((o) => <button key={o.id} type="button" onClick={() => merge(c.id, o.id)} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-[11px] hover:border-line-strong"><ColorSwatch color={o.hex} size={12} rounded={999} />{o.hex}</button>)}
                  <Button size="xs" variant="ghost" onClick={() => setMerging(null)}>Cancel</Button>
                </div>
              )}
              {shadesFor === c.id && (
                <div className="border-t border-line px-4 py-3">
                  <p className="mb-2 text-[11.5px] text-ink-3">Generated 50–950 ramp with {c.hex.toUpperCase()} kept exact at its nearest shade. This is what the generator will use for its family.</p>
                  <div className="grid grid-cols-11 gap-1">
                    {(() => { const scale = generateScale(c.hex); return SHADE_KEYS.map((k) => <div key={k} className="flex flex-col items-center gap-1"><span className="h-9 w-full rounded-[5px] border border-black/10" style={{ background: scale[k] }} /><span className="font-mono text-[10px] text-ink-3">{k}</span></div>) })()}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        {removed.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2 text-[12px] text-ink-3">
            <span>Removed or merged:</span>
            {removed.map((c) => <button key={c.id} type="button" onClick={() => restore(c.id)} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-[11px] hover:border-line-strong" title="Restore"><ColorSwatch color={c.hex} size={12} rounded={999} />{c.hex}</button>)}
          </div>
        )}
      </Card>
      <Card title="Reading the result" padded>
        <ul className="list-disc space-y-1 pl-5 text-[12.5px] leading-[1.55] text-ink-2">
          <li>Background {palette.background ?? 'not identified'}{palette.surface ? `, surface ${palette.surface}` : ''}{palette.text ? `, text ${palette.text}` : ''}. The interface reads as {palette.isDark ? 'dark' : 'light'}.</li>
          <li>The most frequent colour is usually a background, not the brand. Primary is suggested from accent colours by share × contrast against the background; override the role if the reference uses its brand colour sparingly.</li>
          <li>Confidence: {palette.confidence.reasons.join('; ') || 'see badge'}.</li>
        </ul>
      </Card>
    </div>
  )
}
