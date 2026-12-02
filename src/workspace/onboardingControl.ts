/** Lets Settings reopen the onboarding flow that the shell owns */
import { useSyncExternalStore } from 'react'

let requested = 0
const listeners = new Set<() => void>()

export function requestOnboarding() {
  requested += 1
  listeners.forEach((l) => l())
}

/** Increments each time a restart is requested */
export function useOnboardingRequest(): number {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l) } }, () => requested, () => requested)
}
