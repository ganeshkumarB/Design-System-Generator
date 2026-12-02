import { useEffect, useState } from 'react'
import { Button, Dialog, Field, Input } from '../common'
import { useProfile } from '../../hooks/useProfile'
import { useToast } from '../../hooks/useToast'

export function ProfileDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile, setProfile } = useProfile()
  const { toast } = useToast()
  const [name, setName] = useState(profile.name)
  const [role, setRole] = useState(profile.role)
  useEffect(() => { if (open) { setName(profile.name); setRole(profile.role) } }, [open, profile])
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Profile"
      description="Shown in the sidebar and used as the author in exported documentation. Stored only in this browser."
      width="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => { setProfile({ name: name.trim() || 'Designer', role: role.trim() || 'Product design' }); toast({ title: 'Profile updated' }); onClose() }}>Save</Button>
        </>
      }
    >
      <form className="flex flex-col gap-4 py-2" onSubmit={(e) => e.preventDefault()}>
        <Field label="Name" htmlFor="profile-name"><Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
        <Field label="Role" htmlFor="profile-role"><Input id="profile-role" value={role} onChange={(e) => setRole(e.target.value)} /></Field>
      </form>
    </Dialog>
  )
}
