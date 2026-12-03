/**
 * The local copilot: decides what a prompt asks for with ordered keyword rules, then answers from the
 * project's own data or prepares a proposal. Deterministic: the same prompt and context give the same reply.
 * It is not a language model and says so in every reply's interpretation.
 */
import { componentCatalog } from '../engine/componentCatalog'
import { answerCodebaseQuestion } from './codebase'
import { applyModifications, buildComponent, parseComponentPrompt, parseModification, BASE_LABEL } from './component'
import { buildRecommendations } from './recommend'
import { answerSystemQuestion, tokenInQuestion } from './system'
import { findPhrase, hasPhrase } from './text'
import { describeOperation, OPERATION_LABEL, parseTokenPrompt } from './tokens'
import type { Block, CopilotContext, CopilotReply, Interpretation, Proposal } from './types'
import { newId } from '../utils/id'

const CREATE = ['create', 'make', 'build', 'design', 'generate', 'add', 'give me', 'i need', 'we need', 'new']
const QUESTION = ['which', 'where', 'what', 'how many', 'list', 'show', 'find', 'who', 'is there', 'are there', 'do we', 'does']
const CODEBASE = ['used', 'usage', 'usages', 'uses', 'codebase', 'product', 'scan', 'repo', 'repository', 'module', 'modules', 'page', 'pages', 'screen', 'duplicate', 'duplicates', 'hardcoded', 'hard-coded', 'unmapped', 'not mapped', 'unused', 'deprecated', 'source', 'files', 'in the dashboard', 'drift']
const RECOMMEND = ['recommend', 'recommendation', 'recommendations', 'suggest', 'suggestions', 'what should i fix', 'what should we fix', 'what should i improve', 'what to fix', 'improve', 'priorities', 'prioritise', 'prioritize', 'next steps', 'health check', 'review the system', 'audit']
const MODIFY = ['make it', 'make this', 'change it', 'change this', 'add a', 'add an', 'add the', 'rename', 'give it', 'turn it', 'set the label', 'change the label']

export const CAPABILITIES = [
  'Create a component from a description: kind, shape, look, variants, sizes, states, options and features such as search, multi-select and a clear button.',
  'Change the component in focus: shape, variants, sizes, states, label and name.',
  'Token changes: a neutral palette, spacing or radius up or down, a dark theme, a new primary (or other role) colour, a typography scale.',
  'Questions about the codebase scan: most used components of a kind, components in a module, duplicates, hard-coded colours, unmapped, unused and deprecated components, where a component is used.',
  'Questions about the design system: a token and who uses it, colours, spacing, radius, shadows, typography, themes, contrast.',
  'Recommendations from the accessibility and design audits, governance and Component Intelligence, with the reasoning.',
]

const SEE_ALSO: Block = { type: 'suggestions', prompts: ['Create a rounded dropdown with search, multi-select and a clear button', 'Increase spacing throughout the design system', 'Which button is used most frequently?', 'What should we fix first?'] }

function interpretation(intent: Interpretation['intent'], reason: string, extra: Partial<Interpretation> = {}): Block {
  return { type: 'interpretation', interpretation: { intent, reason, evidence: [], assumptions: [], unused: [], ...extra } }
}

function proposalBase(ctx: CopilotContext, title: string) {
  return { id: newId('prop'), title, createdAt: new Date().toISOString(), status: 'pending' as const, systemId: ctx.ds.id }
}

/** Reply to one prompt from the local rules and the project context */
export function respond(prompt: string, ctx: CopilotContext): CopilotReply {
  const p = prompt.trim()
  if (!p) return { blocks: [{ type: 'text', text: 'Type a question or describe what you want to create.' }], proposals: [] }
  const lower = p.toLowerCase()

  // Help
  if (/^(help|\?|what can you do|how does this work|what do you know)/i.test(lower)) {
    return { blocks: [interpretation('help', 'asked what the copilot can do'), { type: 'text', text: 'I am a rule-based assistant that reads this project: the active design system, saved components and, when one is loaded, the codebase scan. I can:' }, { type: 'text', text: CAPABILITIES.map((c) => `• ${c}`).join('\n') }, { type: 'notice', tone: 'info', text: 'No language model is used. Prompts are matched against keyword rules, so phrasing close to the suggestions works best. Each reply shows how it was read.' }, SEE_ALSO], proposals: [] }
  }

  // Recommendations
  if (hasPhrase(p, RECOMMEND) && !hasPhrase(p, ['create', 'build'])) {
    const items = buildRecommendations({ ds: ctx.ds, scan: ctx.switches.codebase ? ctx.scan : null, governance: ctx.switches.codebase ? ctx.governance : null, mappings: ctx.mappings, intelligence: ctx.switches.codebase ? ctx.intelligence : null, decisions: ctx.decisions })
    const blocks: Block[] = [interpretation('recommendations', `“${findPhrase(p, RECOMMEND)}” asks for recommendations`)]
    if (!ctx.scan || !ctx.switches.codebase) blocks.push({ type: 'notice', tone: 'info', text: ctx.scan ? 'Codebase context is off, so these cover the design system only.' : 'No codebase scan is loaded, so these cover the design system only. Scan a project under Codebase for drift, token use and duplicates.' })
    blocks.push(items.length ? { type: 'recommendations', items } : { type: 'text', text: 'Nothing to recommend: the audits found no failures and governance has no findings.' })
    return { blocks, proposals: [] }
  }

  // Change the component in focus
  const focusSaved = ctx.focus?.kind === 'saved' ? ctx.library.find((d) => d.id === ctx.focus!.id) : undefined
  if (focusSaved && hasPhrase(p, MODIFY) && !(hasPhrase(p, ['create', 'new']) && parseComponentPrompt(p)?.baseCertain)) {
    const mods = parseModification(p)
    if (mods.length) {
      const { def, notes } = applyModifications(focusSaved, mods, ctx.ds, ctx.library.map((d) => d.slug))
      const proposal: Proposal = { ...proposalBase(ctx, `Change ${focusSaved.name}`), kind: 'modify-component', componentId: focusSaved.id, mods, before: focusSaved, after: def, notes }
      return { blocks: [interpretation('modify-component', `a change to ${focusSaved.name}, the component in focus`, { evidence: mods.map((m) => ({ field: m.kind.replace('-', ' '), value: 'shape' in m ? m.shape : 'name' in m ? m.name : 'size' in m ? m.size : 'state' in m ? m.state : m.label, phrase: m.phrase })) }), { type: 'proposal', proposalId: proposal.id }], proposals: [proposal] }
    }
  }
  if (ctx.focus && ctx.focus.kind !== 'saved' && hasPhrase(p, MODIFY) && parseModification(p).length) {
    return { blocks: [interpretation('clarify', 'a change to the component in focus'), { type: 'text', text: ctx.focus.kind === 'system' ? 'Design system components are edited in the Component Studio, not through proposals. Save a copy in the Component Generator first, then focus that copy.' : 'Product components live in your repository, and the copilot never edits imported code. Ask for a new component instead, or check the Component Intelligence mapping.' }], proposals: [] }
  }

  // Create a component (explicit verb)
  const spec = parseComponentPrompt(p)
  const asksCreate = hasPhrase(p, CREATE)
  const token = parseTokenPrompt(p, ctx.ds)
  if (spec && asksCreate && !(token && !spec.baseCertain)) return componentReply(spec, ctx)

  // Token operation
  if (token) {
    if (!ctx.switches.tokens) return { blocks: [interpretation('token-operation', `${OPERATION_LABEL[token.op.kind]}`), { type: 'notice', tone: 'warning', text: 'Design token context is off. Switch it on in the context panel to prepare token changes.' }], proposals: [] }
    const proposal: Proposal = { ...proposalBase(ctx, OPERATION_LABEL[token.op.kind]), kind: 'tokens', op: token.op, assumptions: token.assumptions, baseUpdatedAt: ctx.ds.updatedAt }
    return { blocks: [interpretation('token-operation', describeOperation(token.op, ctx.ds), { evidence: token.evidence, assumptions: token.assumptions }), { type: 'proposal', proposalId: proposal.id }], proposals: [proposal] }
  }
  // A colour change without a colour
  const role = /\b(primary|secondary|brand|accent|neutral|success|warning|error|info)\s+(colou?r|palette)\b/i.exec(p)
  if (role && /\b(update|change|set|replace|switch|new)\b/i.test(p)) {
    return { blocks: [interpretation('clarify', `“${role[0]}” names a colour to change, but no new colour was given`), { type: 'text', text: `Which colour should the ${role[1].toLowerCase()} become? Give a hex value or a colour name.` }, { type: 'suggestions', prompts: [`Update ${role[1].toLowerCase()} color to #0d9488`, `Change the ${role[1].toLowerCase()} colour to indigo`] }], proposals: [] }
  }

  // Questions: codebase first when the words point at the product, then the system
  const pathInQuestion = tokenInQuestion(p, ctx.ds, ctx.theme)
  const looksCodebase = hasPhrase(p, CODEBASE) && !pathInQuestion
  if (looksCodebase || (hasPhrase(p, QUESTION) && !pathInQuestion && /\b(button|dropdown|select|input|card|modal|dialog|table|tabs|component)s?\b/i.test(p) && hasPhrase(p, ['most', 'frequently', 'often']))) {
    if (!ctx.scan) return { blocks: [interpretation('codebase-question', 'the question is about the product code'), { type: 'notice', tone: 'warning', text: 'No codebase scan is loaded. Scan a project under Codebase, Sources, then ask again.' }, { type: 'suggestions', prompts: ['What should we fix first?', 'What is the primary colour?'] }], proposals: [] }
    if (!ctx.switches.codebase) return { blocks: [interpretation('codebase-question', 'the question is about the product code'), { type: 'notice', tone: 'warning', text: 'Codebase context is off. Switch it on in the context panel to answer from the scan.' }], proposals: [] }
    const answer = answerCodebaseQuestion(p, { scan: ctx.scan, governance: ctx.governance, intelligence: ctx.intelligence, decisions: ctx.decisions })
    if (answer) return { blocks: [interpretation('codebase-question', answer.method), { type: 'answer', answer, scope: 'codebase' }], proposals: [] }
  }
  if (ctx.switches.tokens || ctx.switches.components) {
    const answer = answerSystemQuestion(p, { ds: ctx.ds, theme: ctx.theme, library: ctx.switches.components ? ctx.library : [], scan: ctx.switches.codebase ? ctx.scan : null, governance: ctx.switches.codebase ? ctx.governance : null })
    if (answer) return { blocks: [interpretation('system-question', answer.method), { type: 'answer', answer, scope: 'system' }], proposals: [] }
  }
  if (ctx.scan && ctx.switches.codebase) {
    const answer = answerCodebaseQuestion(p, { scan: ctx.scan, governance: ctx.governance, intelligence: ctx.intelligence, decisions: ctx.decisions })
    if (answer) return { blocks: [interpretation('codebase-question', answer.method), { type: 'answer', answer, scope: 'codebase' }], proposals: [] }
  }

  // A component description without a verb
  if (spec) return componentReply(spec, ctx)

  return {
    blocks: [
      interpretation('unknown', 'no rule matched'),
      { type: 'text', text: 'I could not match that to anything I can do. I work from keyword rules, so try phrasing it like one of these, or type “help”.' },
      SEE_ALSO,
    ],
    proposals: [],
  }
}

function componentReply(spec: NonNullable<ReturnType<typeof parseComponentPrompt>>, ctx: CopilotContext): CopilotReply {
  const { def, notes, from } = buildComponent(spec, ctx.ds, ctx.library.map((d) => d.slug))
  const proposal: Proposal = { ...proposalBase(ctx, `New component: ${def.name}`), kind: 'component', spec, def, notes, from }
  const blocks: Block[] = [interpretation('create-component', `“${spec.evidence.find((e) => e.field === 'Component')?.phrase ?? spec.base}” names a ${BASE_LABEL[spec.base].toLowerCase()}`, { evidence: spec.evidence, unused: spec.unused, assumptions: notes.filter((n) => n.kind === 'assumption').map((n) => n.text) })]
  // Existing components of the same kind, so a new one is not created next to one that already does the job
  const similar = [
    ...ctx.library.filter((d) => d.tags.includes(spec.base) || d.name.toLowerCase().includes(spec.base)).map((d) => `${d.name} (saved component)`),
    ...componentCatalog().filter((c) => c.name.toLowerCase().includes(BASE_LABEL[spec.base].toLowerCase().split(' ')[0])).map((c) => `${c.name} (design system)`),
  ]
  if (similar.length) blocks.push({ type: 'notice', tone: 'info', text: `Already in the project: ${similar.slice(0, 4).join(', ')}. Consider extending one of them instead of adding another.` })
  blocks.push({ type: 'proposal', proposalId: proposal.id })
  return { blocks, proposals: [proposal] }
}

/** Prompts worth offering for the current context */
export function suggestedPrompts(ctx: CopilotContext): string[] {
  const out = ['Create a rounded dropdown with search, multi-select and a clear button', 'Create a pill button with primary, secondary and danger variants and a loading state']
  if (ctx.switches.tokens) out.push('Create a neutral color palette', 'Increase spacing throughout the design system', ctx.ds.themes.some((t) => t.mode === 'dark') ? 'Regenerate the dark theme' : 'Create a dark theme', 'Update primary color to #0d9488', 'Generate a typography scale with a perfect fourth ratio')
  if (ctx.scan && ctx.switches.codebase) out.push('Which button is used most frequently?', 'Which dropdown is used in the dashboard?', 'Where are duplicate components?', 'Which modules use hardcoded colors?', 'Which components are not mapped to the design system?')
  if (ctx.focus?.kind === 'saved') out.unshift('Make it pill shaped', 'Add a danger variant', 'Add a loading state')
  out.push('What should we fix first?', 'Which components use color.interactive.primary?')
  return out
}
