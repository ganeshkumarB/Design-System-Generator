import { useCallback, useEffect, useState } from 'react'

export interface Profile { name: string; role: string }
const KEY = 'dsg.profile.v1'
const DEFAULT: Profile = { name: 'Designer', role: 'Product design' }

function read(): Profile {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...DEFAULT, ...(JSON.parse(raw) as Partial<Profile>) }
  } catch { /* ignore */ }
  return DEFAULT
}

let listeners: Array<() => void> = []
let cache = read()

export function useProfile() {
  const [profile, setLocal] = useState<Profile>(cache)
  useEffect(() => {
    const l = () => setLocal(cache)
    listeners.push(l)
    return () => { listeners = listeners.filter((x) => x !== l) }
  }, [])
  const setProfile = useCallback((p: Profile) => {
    cache = p
    try { localStorage.setItem(KEY, JSON.stringify(p)) } catch { /* storage full or blocked: the profile still applies for this session */ }
    listeners.forEach((l) => l())
  }, [])
  return { profile, setProfile }
}
