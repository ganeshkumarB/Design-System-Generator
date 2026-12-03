/**
 * Copilot conversations, kept per design system in localStorage (`dsg.` key, so workspace backups include
 * them). Bounded: the newest conversations and messages are kept, and decided component proposals drop
 * their full definitions so the history stays small.
 */
import { useSyncExternalStore } from 'react'
import { readJson, writeJson, type WriteResult } from '../workspace/storage'
import { newId } from '../utils/id'
import type { Conversation, Message, Proposal } from './types'

export const COPILOT_KEY = 'dsg.copilot.conversations.v1'
export const MAX_CONVERSATIONS = 30
export const MAX_MESSAGES = 150

let cache: Conversation[] | null = null
const listeners = new Set<() => void>()
const all = (): Conversation[] => (cache ??= readJson<Conversation[]>(COPILOT_KEY, []))

function persist(next: Conversation[]): WriteResult {
  const trimmed = [...next].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, MAX_CONVERSATIONS).map((c) => ({ ...c, messages: c.messages.slice(-MAX_MESSAGES) }))
  const result = writeJson(COPILOT_KEY, trimmed)
  if (result.ok) { cache = trimmed; for (const l of listeners) l() }
  return result
}

/** Keep what a decided proposal needs for the history, not the full component */
function compact(p: Proposal): Proposal {
  if (p.status === 'pending') return p
  if (p.kind === 'component') return { ...p, def: { ...p.def, root: { ...p.def.root, children: [] } } }
  // An accepted change keeps the full original so it can be undone; the new version lives in the library
  if (p.kind === 'modify-component') return { ...p, before: p.status === 'accepted' ? p.before : { ...p.before, root: { ...p.before.root, children: [] } }, after: { ...p.after, root: { ...p.after.root, children: [] } } }
  return p
}

export const copilotStore = {
  list: all,
  forSystem: (systemId: string) => all().filter((c) => c.systemId === systemId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  get: (id: string) => all().find((c) => c.id === id),
  create(systemId: string): Conversation {
    const now = new Date().toISOString()
    const c: Conversation = { id: newId('chat'), systemId, title: 'New conversation', createdAt: now, updatedAt: now, messages: [], proposals: {} }
    persist([c, ...all()])
    return c
  },
  append(id: string, messages: Message[], proposals: Proposal[] = []): WriteResult {
    const now = new Date().toISOString()
    return persist(all().map((c) => {
      if (c.id !== id) return c
      const firstUser = c.messages.length === 0 ? messages.find((m) => m.role === 'user')?.text : undefined
      return { ...c, updatedAt: now, title: firstUser ? firstUser.slice(0, 60) : c.title, messages: [...c.messages, ...messages], proposals: { ...c.proposals, ...Object.fromEntries(proposals.map((p) => [p.id, p])) } }
    }))
  },
  updateProposal(id: string, proposal: Proposal): WriteResult {
    return persist(all().map((c) => (c.id === id ? { ...c, updatedAt: new Date().toISOString(), proposals: { ...c.proposals, [proposal.id]: compact(proposal) } } : c)))
  },
  remove(id: string): WriteResult { return persist(all().filter((c) => c.id !== id)) },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
  /** For tests and restores */
  reset() { cache = null; for (const l of listeners) l() },
}

export function useConversations(systemId: string): Conversation[] {
  const list = useSyncExternalStore(copilotStore.subscribe, all, all)
  return list.filter((c) => c.systemId === systemId)
}
