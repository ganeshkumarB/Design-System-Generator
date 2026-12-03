/** Shared shapes for the Design Copilot: context, replies, proposals and conversations */
import type { ComponentDefinition } from '../component-generator/types/component.types'
import type { Intelligence, ReviewDecision } from '../codebase/intelligence'
import type { ScanResult } from '../codebase/types'
import type { Governance } from '../governance/analyze'
import type { DuplicateMappings } from '../governance/duplicates'
import type { DesignSystem, Theme } from '../types/designSystem'
import type { CodebaseAnswer } from './codebase'
import type { BuildNote, ComponentSpec, Modification } from './component'
import type { CopilotRecommendation } from './recommend'
import type { SystemAnswer } from './system'
import type { Evidence } from './text'
import type { TokenOperation } from './tokens'

/** What the assistant may read for a reply. Each source can be switched off in the context panel. */
export interface ContextSwitches { tokens: boolean; components: boolean; codebase: boolean }

/** A component the conversation is about, so "make it rounded" has something to change */
export type FocusComponent = { kind: 'saved'; id: string } | { kind: 'system'; id: string } | { kind: 'product'; id: string }

export interface CopilotContext {
  ds: DesignSystem
  theme: Theme
  library: ComponentDefinition[]
  scan: ScanResult | null
  governance: Governance | null
  intelligence: Intelligence | null
  decisions: Record<string, ReviewDecision>
  mappings: DuplicateMappings
  switches: ContextSwitches
  focus: FocusComponent | null
}

export type Intent = 'help' | 'create-component' | 'modify-component' | 'token-operation' | 'codebase-question' | 'system-question' | 'recommendations' | 'clarify' | 'unknown'

export const INTENT_LABEL: Record<Intent, string> = {
  help: 'What the copilot can do', 'create-component': 'Create a component', 'modify-component': 'Change the component in focus', 'token-operation': 'Token change',
  'codebase-question': 'Question about the codebase', 'system-question': 'Question about the design system', recommendations: 'Recommendations', clarify: 'Needs more detail', unknown: 'Not understood',
}

/** How a prompt was read: which rule matched, on which words, what was assumed and what was not used */
export interface Interpretation {
  intent: Intent
  /** Short reason the intent won, e.g. `"dropdown" names a component and "create" asks for one` */
  reason: string
  evidence: Evidence[]
  assumptions: string[]
  unused: string[]
}

export type Block =
  | { type: 'text'; text: string }
  | { type: 'interpretation'; interpretation: Interpretation }
  | { type: 'answer'; answer: CodebaseAnswer | SystemAnswer; scope: 'codebase' | 'system' }
  | { type: 'recommendations'; items: CopilotRecommendation[] }
  | { type: 'proposal'; proposalId: string }
  | { type: 'suggestions'; prompts: string[] }
  | { type: 'notice'; tone: 'info' | 'warning'; text: string }

export type ProposalStatus = 'pending' | 'accepted' | 'rejected'

interface ProposalBase {
  id: string
  title: string
  createdAt: string
  status: ProposalStatus
  systemId: string
  decidedAt?: string
  /** What applying it did, e.g. the version saved first or the component created */
  outcome?: string
  /** Set when an accepted proposal was rolled back from its card */
  undoneAt?: string
}

export type Proposal =
  | (ProposalBase & { kind: 'tokens'; op: TokenOperation; assumptions: string[]; /** `updatedAt` of the system when proposed */ baseUpdatedAt: string })
  | (ProposalBase & { kind: 'component'; spec: ComponentSpec; def: ComponentDefinition; notes: BuildNote[]; from: string })
  | (ProposalBase & { kind: 'modify-component'; componentId: string; mods: Modification[]; before: ComponentDefinition; after: ComponentDefinition; notes: BuildNote[]; /** Kept when decided, since the stored `after` loses its node tree */ changes?: Array<{ what: string; before: string; after: string }> })

export interface Message {
  id: string
  role: 'user' | 'assistant'
  at: string
  text?: string
  blocks?: Block[]
  /** Which provider wrote an assistant message */
  provider?: string
}

export interface Conversation {
  id: string
  systemId: string
  title: string
  createdAt: string
  updatedAt: string
  messages: Message[]
  proposals: Record<string, Proposal>
}

export interface CopilotReply { blocks: Block[]; proposals: Proposal[] }
