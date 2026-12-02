import { useEffect, useMemo, useState } from 'react'
import type { DesignSystem, Theme, TokenType } from '../../types/designSystem'
import { Button, Dialog, Field, Input, Select } from '../../components/common'
import { TOKEN_CATEGORIES, TYPE_LABEL, buildTokenIndex, resolveValue } from '../../engine/tokenModel'
import { validateTokenName, validateTokenValue } from '../../engine/tokenEdits'
import { ResolvedValue } from './TokenTable'

const TYPES: TokenType[] = ['color', 'dimension', 'number', 'fontFamily', 'fontWeight', 'shadow', 'opacity', 'zIndex', 'border']

export function AddTokenDialog({ open, onClose, ds, theme, onAdd }: { open: boolean; onClose: () => void; ds: DesignSystem; theme: Theme; onAdd: (t: { name: string; value: string; type: TokenType; category: string; description: string }) => void }) {
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const [type, setType] = useState<TokenType>('color')
  const [category, setCategory] = useState<string>('Custom')
  const [description, setDescription] = useState('')
  const [touched, setTouched] = useState(false)
  useEffect(() => { if (open) { setName(''); setValue(''); setType('color'); setCategory('Custom'); setDescription(''); setTouched(false) } }, [open])

  const paths = useMemo(() => buildTokenIndex(ds, theme).map((e) => e.path), [ds, theme])
  const nameError = touched || name ? validateTokenName(name, paths) : null
  const valueError = touched || value ? validateTokenValue(value, type, ds, theme) : null
  const valid = !nameError && !valueError && name.trim() && value.trim()
  const preview = useMemo(() => (value.trim() && !valueError ? resolveValue(ds, theme, value.trim()) : null), [value, valueError, ds, theme])

  const submit = () => { setTouched(true); if (valid) onAdd({ name: name.trim(), value: value.trim(), type, category, description: description.trim() }) }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="sm"
      title="Add custom token"
      description="Custom tokens export with everything else and can reference any existing token with {group.name}."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} disabled={touched && !valid}>Add token</Button></>}
    >
      <form className="flex flex-col gap-4 py-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <Field label="Name (dot path)" htmlFor="add-tok-name" error={nameError ?? undefined} hint={!nameError ? 'e.g. brand.hero-surface or chart.series-1' : undefined}>
          <Input id="add-tok-name" mono value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setTouched(true)} placeholder="brand.hero-surface" autoFocus spellCheck={false} aria-invalid={nameError ? true : undefined} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type" htmlFor="add-tok-type">
            <Select id="add-tok-type" value={type} onChange={(e) => setType(e.target.value as TokenType)} options={TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t] }))} />
          </Field>
          <Field label="Category" htmlFor="add-tok-cat">
            <Select id="add-tok-cat" value={category} onChange={(e) => setCategory(e.target.value)} options={TOKEN_CATEGORIES.filter((c) => c !== 'Components').map((c) => ({ value: c, label: c }))} />
          </Field>
        </div>
        <Field label="Value" htmlFor="add-tok-value" error={valueError ?? undefined} hint={!valueError ? 'A literal (#1f2937, 12px, 0.5) or a reference such as {color.primary.600}' : undefined}>
          <Input id="add-tok-value" mono list="add-token-paths" value={value} onChange={(e) => setValue(e.target.value)} placeholder="{color.primary.600}" spellCheck={false} autoComplete="off" aria-invalid={valueError ? true : undefined} />
          <datalist id="add-token-paths">{paths.map((p) => <option key={p} value={`{${p}}`} />)}</datalist>
        </Field>
        {preview && (
          <div className="flex items-center justify-between rounded-control border border-line bg-slate-50 px-3 py-2 text-[12px]">
            <span className="text-ink-3">Resolves to</span>
            <ResolvedValue token={{ path: name || 'preview', cssVar: '', value, resolved: preview.resolved, type, tier: 'custom', category: 'Custom', group: category, references: [], referencedBy: [], themeDependent: false, source: { kind: 'custom', id: 'preview' } }} />
          </div>
        )}
        <Field label="Description" htmlFor="add-tok-desc">
          <Input id="add-tok-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Where this token is meant to be used" />
        </Field>
        <button type="submit" className="sr-only">Add token</button>
      </form>
    </Dialog>
  )
}
