import type { ReactNode } from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'

export function ConfirmDialog({ open, onClose, title, description, confirmLabel, tone = 'default', onConfirm }: {
  open: boolean
  onClose: () => void
  title: string
  description: ReactNode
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
