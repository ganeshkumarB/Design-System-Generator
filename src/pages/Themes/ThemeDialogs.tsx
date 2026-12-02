import { useEffect, useState } from 'react'
import type { Theme } from '../../types/designSystem'
import { Button, Dialog, Field, Input, SegmentedControl, Select } from '../../components/common'

export function NewThemeDialog({ open, onClose, themes, defaultSource, onCreate }: {
  open: boolean
  onClose: () => void
  themes: Theme[]
  defaultSource: string
  onCreate: (input: { name: string; mode: 'light' | 'dark'; sourceId: string }) => void
}) {
  const [name, setName] = useState('')
  const [mode, setMode] = useState<'light' | 'dark'>('light')
  const [sourceId, setSourceId] = useState(defaultSource)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (!open) return
    setName('')
    setTouched(false)
    setSourceId(defaultSource)
    setMode(themes.find((t) => t.id === defaultSource)?.mode ?? 'light')
  }, [open, defaultSource, themes])

  const trimmed = name.trim()
  const duplicate = themes.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())
  const error = touched && !trimmed ? 'Give the theme a name.' : duplicate ? 'A theme with this name already exists.' : undefined
  const valid = trimmed.length > 0 && !duplicate

  const submit = () => {
    setTouched(true)
    if (!valid) return
    onCreate({ name: trimmed, mode, sourceId })
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="sm"
      title="New theme"
      description="Copies the semantic mapping of an existing theme so you start from something that already works."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={touched && !valid}>Create theme</Button>
        </>
      }
    >
      <form className="flex flex-col gap-4 py-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <Field label="Name" htmlFor="new-theme-name" error={error}>
          <Input id="new-theme-name" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setTouched(true)} placeholder="High contrast" autoFocus aria-invalid={error ? true : undefined} />
        </Field>
        <Field label="Base mode" hint="Sets the default data-ds-theme attribute and which generated mapping Reset falls back to.">
          <SegmentedControl ariaLabel="Base mode" value={mode} onChange={setMode} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </Field>
        <Field label="Start from" htmlFor="new-theme-source">
          <Select id="new-theme-source" value={sourceId} onChange={(e) => setSourceId(e.target.value)} options={themes.map((t) => ({ value: t.id, label: `${t.name} (${t.mode})` }))} />
        </Field>
        <button type="submit" className="sr-only">Create theme</button>
      </form>
    </Dialog>
  )
}

export function RenameThemeDialog({ open, onClose, theme, themes, onRename }: {
  open: boolean
  onClose: () => void
  theme: Theme
  themes: Theme[]
  onRename: (name: string) => void
}) {
  const [name, setName] = useState(theme.name)
  useEffect(() => { if (open) setName(theme.name) }, [open, theme.name])
  const trimmed = name.trim()
  const duplicate = themes.some((t) => t.id !== theme.id && t.name.toLowerCase() === trimmed.toLowerCase())
  const valid = trimmed.length > 0 && !duplicate
  const submit = () => { if (valid) onRename(trimmed) }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="sm"
      title="Rename theme"
      description={<>The id <span className="font-mono">{theme.id}</span> stays the same, so exports and <span className="font-mono">data-theme</span> selectors keep working.</>}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={!valid}>Rename</Button>
        </>
      }
    >
      <form className="py-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <Field label="Name" htmlFor="rename-theme" error={duplicate ? 'A theme with this name already exists.' : undefined}>
          <Input id="rename-theme" value={name} onChange={(e) => setName(e.target.value)} autoFocus aria-invalid={duplicate ? true : undefined} />
        </Field>
      </form>
    </Dialog>
  )
}

export function ConfirmDialog({ open, onClose, title, description, confirmLabel, tone = 'default', onConfirm }: {
  open: boolean
  onClose: () => void
  title: string
  description: React.ReactNode
  confirmLabel: string
  tone?: 'default' | 'danger'
  onConfirm: () => void
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="sm"
      tone={tone}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} autoFocus>{confirmLabel}</Button>
        </>
      }
    />
  )
}
