import { useId, useMemo } from 'react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { buildTokenIndex, type TokenCategory } from '../../engine/tokenModel'
import { ColorSwatch, Input } from '../../components/common'
import { isTokenRef, resolveTokenValue } from '../engine'

/** Text field that accepts `{token.path}` or a literal, with token suggestions filtered by category and a resolved preview */
export function TokenField({ label, value, onChange, ds, theme, categories, placeholder, swatch }: { label: string; value: string | undefined; onChange: (v: string | undefined) => void; ds: DesignSystem; theme: Theme; categories: readonly TokenCategory[]; placeholder?: string; swatch?: boolean }) {
  const id = useId()
  const options = useMemo(() => buildTokenIndex(ds, theme).filter((e) => categories.includes(e.category)).map((e) => e.path), [ds, theme, categories])
  const resolved = value ? resolveTokenValue(ds, theme, value) : ''
  const isRef = !!value && isTokenRef(value)
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-[11.5px] font-medium text-ink-3">{label}</label>
      <div className="flex items-center gap-1.5">
        {swatch && <ColorSwatch color={/^#|^rgb|^hsl/.test(resolved) ? resolved : 'transparent'} size={18} rounded={5} />}
        <Input id={id} list={`${id}-list`} inputSize="sm" mono value={value ?? ''} placeholder={placeholder ?? '{token} or value'} onChange={(e) => onChange(e.target.value || undefined)} spellCheck={false} autoComplete="off" className={isRef ? 'text-accent-700' : undefined} />
        <datalist id={`${id}-list`}>{options.map((p) => <option key={p} value={`{${p}}`} />)}</datalist>
      </div>
      {value && resolved !== value && <p className="truncate font-mono text-[10.5px] text-ink-4" title={resolved}>{resolved}</p>}
    </div>
  )
}
