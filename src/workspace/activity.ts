/**
 * Activity timeline. Events are appended only from the code paths that perform
 * the action (the store, the exporters' download helper, the audit runner, the
 * component library), so the timeline never contains anything that did not happen.
 */
import { useSyncExternalStore } from 'react'
import { newId } from '../utils/id'
import { persistence, readJson, writeJson } from './storage'

export const ACTIVITY_KEY = 'dsg.activity.v1'
export const MAX_EVENTS = 400

export type ActivityKind = 'project' | 'tokens' | 'theme' | 'component' | 'import' | 'export' | 'audit' | 'version' | 'backup'

export interface ActivityEvent {
  id: string
  at: string
  kind: ActivityKind
  title: string
  detail?: string
  systemId?: string
  systemName?: string
  /** Hash route that shows where the event happened, e.g. `#/tokens` */
  href?: string
  /** Version snapshot the event created; lets the timeline offer a restore while the snapshot exists */
  snapshotId?: string
  /** Events of the same group that follow each other closely are folded into one */
  group?: string
  count?: number
}

export type ActivityInput = Omit<ActivityEvent, 'id' | 'at'> & {
  /** Fold into the previous event of the same group when it is newer than this many ms */
  foldWithin?: number
  /** Title for a folded event, given the running count */
  foldTitle?: (count: number) => string
}

function isEvent(e: unknown): e is ActivityEvent {
  return !!e && typeof e === 'object' && typeof (e as ActivityEvent).id === 'string' && typeof (e as ActivityEvent).at === 'string' && typeof (e as ActivityEvent).title === 'string'
}

function load(): ActivityEvent[] {
  const raw = readJson<unknown>(ACTIVITY_KEY, [])
  return Array.isArray(raw) ? raw.filter(isEvent) : []
}

let events: ActivityEvent[] = load()
let context: { systemId?: string; systemName?: string } = {}
let enabledKinds: Partial<Record<ActivityKind, boolean>> = {}
let timer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function flush() {
  if (timer) { clearTimeout(timer); timer = null }
  if (persistence.suspended) return
  // The timeline is a convenience: when storage is full, the oldest half is dropped rather than blocking real data
  if (!writeJson(ACTIVITY_KEY, events).ok) { events = events.slice(0, Math.floor(events.length / 2)); writeJson(ACTIVITY_KEY, events) }
}

function schedule() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(flush, 400)
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', flush)

export const activityLog = {
  list: () => events,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
  /** The system new events are attributed to when the caller does not name one */
  setContext(next: { systemId?: string; systemName?: string }) { context = next },
  /** Lets a preference switch a kind off (exports) without touching the call sites */
  setEnabled(kind: ActivityKind, on: boolean) { enabledKinds[kind] = on },
  append(input: ActivityInput): ActivityEvent | null {
    if (enabledKinds[input.kind] === false) return null
    const { foldWithin, foldTitle, ...rest } = input
    const now = new Date()
    const base = { systemId: context.systemId, systemName: context.systemName, ...rest }
    const last = events[0]
    if (foldWithin && last && last.group && last.group === base.group && last.systemId === base.systemId && now.getTime() - new Date(last.at).getTime() < foldWithin) {
      const count = (last.count ?? 1) + (base.count ?? 1)
      const merged: ActivityEvent = { ...last, ...base, id: last.id, at: now.toISOString(), count, title: foldTitle ? foldTitle(count) : base.title }
      events = [merged, ...events.slice(1)]
      schedule()
      listeners.forEach((l) => l())
      return merged
    }
    const event: ActivityEvent = { ...base, id: newId('act'), at: now.toISOString(), title: foldTitle && base.count ? foldTitle(base.count) : base.title }
    events = [event, ...events].slice(0, MAX_EVENTS)
    schedule()
    listeners.forEach((l) => l())
    return event
  },
  clear() {
    events = []
    flush()
    listeners.forEach((l) => l())
  },
  flush,
  /** Tests and restores reload from storage */
  reload() { events = load(); listeners.forEach((l) => l()) },
}

export const logActivity = (input: ActivityInput) => activityLog.append(input)

export function useActivity(): ActivityEvent[] {
  return useSyncExternalStore(activityLog.subscribe, activityLog.list, activityLog.list)
}
