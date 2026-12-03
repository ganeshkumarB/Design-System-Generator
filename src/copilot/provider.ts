/**
 * Provider-independent assistant architecture.
 *
 * A provider turns a prompt and the project context into a reply. The app ships one: `localProvider`, the
 * keyword rules in `engine.ts`. A language model can be plugged in later through a `ModelAdapter`: the model
 * only chooses which of the copilot's tools to call and with what text, and the tools themselves stay the
 * deterministic ones here. So a model can never write tokens or components directly: every change it asks
 * for still arrives as a proposal the user reviews. No adapter is bundled and nothing is sent anywhere.
 */
import { respond } from './engine'
import type { CopilotContext, CopilotReply } from './types'

export interface CopilotRequest { prompt: string; context: CopilotContext }

export interface CopilotProvider {
  id: string
  name: string
  /** `rules` replies come from deterministic local logic; `model` replies are chosen by a language model */
  kind: 'rules' | 'model'
  description: string
  respond(req: CopilotRequest): Promise<CopilotReply>
}

export const localProvider: CopilotProvider = {
  id: 'local-rules',
  name: 'Local rules',
  kind: 'rules',
  description: 'Keyword and phrase rules over this project\'s data. Runs in the browser; no model, no network.',
  respond: async ({ prompt, context }) => respond(prompt, context),
}

/** A tool the model may call. Each one maps to a prompt the local engine already understands. */
export interface CopilotTool { name: string; description: string; argument: string }

export const COPILOT_TOOLS: CopilotTool[] = [
  { name: 'create_component', description: 'Prepare a new component proposal from a description', argument: 'description of the component' },
  { name: 'change_component', description: 'Prepare a change to the component in focus', argument: 'the change, e.g. "add a danger variant"' },
  { name: 'token_operation', description: 'Prepare a token change proposal', argument: 'the change, e.g. "increase spacing by 20%"' },
  { name: 'ask_codebase', description: 'Answer from the codebase scan', argument: 'the question' },
  { name: 'ask_system', description: 'Answer from the design system', argument: 'the question' },
  { name: 'recommendations', description: 'List recommendations with their reasoning', argument: 'optional focus' },
]

export type ModelDecision = { tool: string; argument: string } | { text: string }

/** What a model integration must implement. It receives a summary of the context, never the raw scan. */
export interface ModelAdapter {
  id: string
  name: string
  decide(input: { prompt: string; tools: CopilotTool[]; context: string }): Promise<ModelDecision>
}

/** A short, non-sensitive description of the context for a model: counts and names, no source code */
export function contextSummary(ctx: CopilotContext): string {
  return [
    `Design system "${ctx.ds.name}": ${ctx.ds.colors.length} colour families, ${ctx.ds.spacing.length} spacing steps, ${ctx.ds.themes.length} themes.`,
    `Saved components: ${ctx.library.length}.`,
    ctx.scan && ctx.switches.codebase ? `Codebase scan "${ctx.scan.source.label}": ${ctx.scan.components.length} components in ${ctx.scan.modules.length} modules.` : 'No codebase scan in context.',
    ctx.focus ? `Component in focus: ${ctx.focus.kind} ${ctx.focus.id}.` : 'No component in focus.',
  ].join('\n')
}

const PREFIX: Record<string, (a: string) => string> = {
  create_component: (a) => (/^(create|make|build)\b/i.test(a) ? a : `Create ${a}`),
  change_component: (a) => a,
  token_operation: (a) => a,
  ask_codebase: (a) => a,
  ask_system: (a) => a,
  recommendations: () => 'What should we fix first?',
}

/** Wrap a model adapter as a provider. The model picks a tool; the local engine does the work. */
export function modelProvider(adapter: ModelAdapter): CopilotProvider {
  return {
    id: `model:${adapter.id}`,
    name: adapter.name,
    kind: 'model',
    description: `${adapter.name} chooses the tool; the copilot's local tools build every answer and proposal.`,
    async respond({ prompt, context }) {
      const decision = await adapter.decide({ prompt, tools: COPILOT_TOOLS, context: contextSummary(context) })
      if ('text' in decision) return { blocks: [{ type: 'text', text: decision.text }, { type: 'notice', tone: 'info', text: `Written by ${adapter.name}; not checked against project data.` }], proposals: [] }
      const toPrompt = PREFIX[decision.tool]
      if (!toPrompt) return { blocks: [{ type: 'notice', tone: 'warning', text: `${adapter.name} asked for an unknown tool “${decision.tool}”. Nothing was done.` }], proposals: [] }
      const reply = respond(toPrompt(decision.argument), context)
      return { ...reply, blocks: [{ type: 'notice', tone: 'info', text: `${adapter.name} chose ${decision.tool} with “${decision.argument}”.` }, ...reply.blocks] }
    },
  }
}

const adapters: ModelAdapter[] = []
/** Register a model adapter (none is bundled). Returns a function that removes it. */
export function registerModelAdapter(a: ModelAdapter): () => void {
  adapters.push(a)
  return () => { const i = adapters.indexOf(a); if (i >= 0) adapters.splice(i, 1) }
}
export const availableProviders = (): CopilotProvider[] => [localProvider, ...adapters.map(modelProvider)]
