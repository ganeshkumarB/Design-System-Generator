import { useEffect, useMemo, useRef, useState } from 'react'
import { MessageSquarePlus, Send, Trash2 } from 'lucide-react'
import type { PageProps } from '../../App'
import { Badge, Button, ConfirmDialog, IconButton, PageHeader, Select, Switch, Textarea } from '../../components/common'
import { codebaseStore } from '../../codebase/store'
import { availableProviders } from '../../copilot/provider'
import { CAPABILITIES, suggestedPrompts } from '../../copilot/engine'
import type { CopilotRecommendation } from '../../copilot/recommend'
import { copilotStore, useConversations } from '../../copilot/store'
import type { ContextSwitches, FocusComponent, Message, Proposal } from '../../copilot/types'
import { componentCatalog } from '../../engine/componentCatalog'
import { useToast } from '../../hooks/useToast'
import { useDesignSystem } from '../../store/designSystemStore'
import { cx } from '../../utils/format'
import { newId } from '../../utils/id'
import { BlockView, PromptChips } from './Blocks'
import { ProposalCard, type ProposalEnv } from './ProposalCard'
import { useCopilotContext } from './useCopilotContext'

const at = () => new Date().toISOString()
const encodeFocus = (f: FocusComponent | null) => (f ? `${f.kind}:${f.id}` : '')
function decodeFocus(v: string): FocusComponent | null {
  const i = v.indexOf(':')
  if (i < 0) return null
  const kind = v.slice(0, i) as FocusComponent['kind']
  return { kind, id: v.slice(i + 1) }
}

export default function CopilotPage({ onGo }: PageProps) {
  const { systems, setActive } = useDesignSystem()
  const { toast } = useToast()
  const [switches, setSwitches] = useState<ContextSwitches>({ tokens: true, components: true, codebase: true })
  const [focus, setFocus] = useState<FocusComponent | null>(null)
  const { context, codebase, governance } = useCopilotContext(switches, focus)
  const { ds, theme, library, scan } = context
  const conversations = useConversations(ds.id)
  const [chosen, setChosen] = useState<string | 'new' | null>(null)
  const current = chosen === 'new' ? undefined : conversations.find((c) => c.id === chosen) ?? (chosen === null ? conversations[0] : undefined)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const provider = availableProviders()[0]
  const endRef = useRef<HTMLDivElement>(null)
  const logRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const messageCount = current?.messages.length ?? 0

  // Keep the newest message in view: scroll the thread when it scrolls (wide screens), else the page
  useEffect(() => {
    const log = logRef.current
    if (!log || messageCount === 0) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (log.scrollHeight > log.clientHeight + 1) log.scrollTo({ top: log.scrollHeight, behavior: reduce ? 'auto' : 'smooth' })
    else endRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [messageCount])

  // A focus on something no longer in context reads as no focus
  const focusValid = !focus || (focus.kind === 'saved' ? library.some((d) => d.id === focus.id) : focus.kind === 'system' ? true : !!scan?.components.some((c) => c.id === focus.id))
  const effectiveFocus = focusValid ? focus : null
  const ctx = useMemo(() => ({ ...context, focus: effectiveFocus }), [context, effectiveFocus])

  const env: ProposalEnv = useMemo(() => ({
    ds, theme, library,
    libraryById: Object.fromEntries(library.map((d) => [d.id, d])),
    productUses: scan && switches.codebase ? (governance.g.tokens?.system ?? []).map((t) => ({ path: t.path, cssVar: t.cssVar, users: t.users })) : [],
    productById: new Map((scan?.components ?? []).map((c) => [c.id, { name: c.name, file: c.file }])),
    onGo,
  }), [ds, theme, library, scan, switches.codebase, governance.g, onGo])

  const ensureConversation = () => {
    if (current) return current.id
    const c = copilotStore.create(ds.id)
    setChosen(c.id)
    return c.id
  }
  const saveOrWarn = (ok: boolean) => { if (!ok) toast({ title: 'Conversation not saved', description: 'Browser storage is full. Delete old conversations under the history list.', variant: 'error' }) }

  const send = async (text: string) => {
    const prompt = text.trim()
    if (!prompt || busy) return
    const id = ensureConversation()
    saveOrWarn(copilotStore.append(id, [{ id: newId('msg'), role: 'user', at: at(), text: prompt }]).ok)
    setDraft('')
    setBusy(true)
    try {
      const reply = await provider.respond({ prompt, context: ctx })
      saveOrWarn(copilotStore.append(id, [{ id: newId('msg'), role: 'assistant', at: at(), blocks: reply.blocks, provider: provider.name }], reply.proposals).ok)
    } catch (e) {
      copilotStore.append(id, [{ id: newId('msg'), role: 'assistant', at: at(), provider: provider.name, blocks: [{ type: 'notice', tone: 'warning', text: `The reply failed: ${e instanceof Error ? e.message : String(e)}. Nothing was changed.` }] }])
    } finally {
      setBusy(false)
      inputRef.current?.focus()
    }
  }

  const proposeFromRecommendation = (r: CopilotRecommendation) => {
    if (!r.operation || !current) return
    const proposal: Proposal = { id: newId('prop'), title: r.title, createdAt: at(), status: 'pending', systemId: ds.id, kind: 'tokens', op: r.operation, assumptions: [], baseUpdatedAt: ds.updatedAt }
    const message: Message = { id: newId('msg'), role: 'assistant', at: at(), provider: provider.name, blocks: [{ type: 'text', text: `Prepared from the recommendation “${r.title}”. Review it before applying.` }, { type: 'proposal', proposalId: proposal.id }] }
    saveOrWarn(copilotStore.append(current.id, [message], [proposal]).ok)
  }

  const prompts = suggestedPrompts(ctx)
  const counts = { colours: ds.colors.length, spacing: ds.spacing.length, themes: ds.themes.length }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Copilot"
        title="Design Copilot"
        description="Ask about this project or describe a change. Answers come from the design system, your saved components and the codebase scan; every change arrives as a proposal you review before anything is applied."
        actions={<Badge tone="neutral">{provider.kind === 'rules' ? 'Local rules · no AI model' : provider.name}</Badge>}
      />
      <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)_260px]">
        {/* History */}
        <nav aria-label="Conversations" className="space-y-2 lg:sticky lg:top-4 lg:self-start">
          <Button size="sm" variant="secondary" icon={<MessageSquarePlus size={14} />} className="w-full justify-center" onClick={() => { setChosen('new'); inputRef.current?.focus() }}>New conversation</Button>
          <div className="lg:hidden">
            {conversations.length > 0 && <Select selectSize="sm" aria-label="Open a conversation" value={current?.id ?? ''} onChange={(e) => setChosen(e.target.value || 'new')} options={[{ value: '', label: 'New conversation' }, ...conversations.map((c) => ({ value: c.id, label: c.title }))]} />}
          </div>
          <ul className="hidden max-h-[60vh] space-y-0.5 overflow-auto lg:block">
            {conversations.map((c) => (
              <li key={c.id} className="group flex items-center gap-1">
                <button type="button" onClick={() => setChosen(c.id)} aria-current={c.id === current?.id ? 'true' : undefined} className={cx('min-w-0 flex-1 rounded-control px-2 py-1.5 text-left text-[12.5px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500', c.id === current?.id ? 'bg-slate-100 font-medium text-ink' : 'text-ink-2 hover:bg-slate-50')}>
                  <span className="block truncate">{c.title}</span>
                  <span className="block text-[11px] font-normal text-ink-4">{new Date(c.updatedAt).toLocaleDateString()} · {c.messages.length} messages</span>
                </button>
                <IconButton label={`Delete “${c.title}”`} size="xs" variant="ghost" onClick={() => setDeleting(c.id)} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"><Trash2 size={13} /></IconButton>
              </li>
            ))}
            {conversations.length === 0 && <li className="px-2 text-[12px] text-ink-4">No conversations yet for {ds.name}.</li>}
          </ul>
        </nav>

        {/* Thread */}
        <section aria-label="Conversation" className="flex min-h-[60vh] min-w-0 flex-col rounded-card border border-line bg-surface lg:h-[calc(100dvh-16rem)] lg:min-h-[480px]">
          <div ref={logRef} tabIndex={0} role="log" aria-live="polite" aria-relevant="additions" aria-busy={busy} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-500">
            {!current || current.messages.length === 0 ? (
              <div className="mx-auto max-w-xl space-y-3 py-6">
                <h2 className="text-[15px] font-semibold text-ink">Ask about {ds.name}</h2>
                <p className="text-[13px] text-ink-2">This assistant matches your words against rules and answers from project data. It does not use a language model, so it explains how it read each prompt, and it never changes anything until you accept a proposal.</p>
                <ul className="list-disc space-y-1 pl-4 text-[12.5px] text-ink-2">{CAPABILITIES.map((c) => <li key={c}>{c}</li>)}</ul>
                <PromptChips prompts={prompts.slice(0, 8)} onPrompt={(p) => void send(p)} />
              </div>
            ) : current.messages.map((m) => (
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end"><p className="max-w-[85%] whitespace-pre-wrap rounded-card bg-accent-600 px-3 py-2 text-[13.5px] text-white">{m.text}</p></div>
              ) : (
                <div key={m.id} className="space-y-2">
                  {(m.blocks ?? []).map((b, n) => (
                    <BlockView key={n} block={b} onGo={onGo} onPrompt={(p) => void send(p)} onPropose={proposeFromRecommendation} renderProposal={(id) => <ProposalCard proposal={current.proposals[id]} conversationId={current.id} env={env} />} />
                  ))}
                  <p className="text-[11px] text-ink-4">{m.provider ?? 'Local rules'} · {new Date(m.at).toLocaleTimeString()}</p>
                </div>
              )
            ))}
            {busy && <p className="text-[12.5px] text-ink-3">Working it out…</p>}
            <div ref={endRef} />
          </div>
          <form className="space-y-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); void send(draft) }}>
            {current && current.messages.length > 0 && <PromptChips row prompts={prompts.slice(0, 6)} onPrompt={(p) => void send(p)} />}
            <label htmlFor="copilot-input" className="sr-only">Message the copilot</label>
            <div className="flex items-end gap-2">
              <Textarea
                id="copilot-input" ref={inputRef} rows={2} value={draft} placeholder="Ask a question or describe a component or token change"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(draft) } }}
                className="min-h-[44px] flex-1 resize-y"
                aria-describedby="copilot-hint"
              />
              <Button type="submit" variant="primary" icon={<Send size={14} />} disabled={!draft.trim() || busy}>Send</Button>
            </div>
            <p id="copilot-hint" className="text-[11px] text-ink-4">Enter sends · Shift+Enter adds a line · Conversations are kept in this browser, per design system.</p>
          </form>
        </section>

        {/* Context */}
        <aside aria-label="Context" className="space-y-3 lg:sticky lg:top-4 lg:self-start">
          <div className="space-y-2 rounded-card border border-line bg-surface p-3">
            <h2 className="text-[12.5px] font-semibold text-ink">Project</h2>
            <Select selectSize="sm" aria-label="Design system" value={ds.id} onChange={(e) => { setActive(e.target.value); setChosen(null); setFocus(null) }} options={systems.map((s) => ({ value: s.id, label: s.name }))} />
            <p className="text-[11.5px] text-ink-3">{counts.colours} colour families · {counts.spacing} spacing steps · {counts.themes} theme{counts.themes === 1 ? '' : 's'} · theme in view: {theme.name}</p>
          </div>
          <div className="space-y-2.5 rounded-card border border-line bg-surface p-3">
            <h2 className="text-[12.5px] font-semibold text-ink">What the copilot reads</h2>
            <Switch checked={switches.tokens} onChange={(v) => setSwitches((s) => ({ ...s, tokens: v }))} label="Design tokens" description="Colours, type, spacing, radius, shadows, themes" />
            <Switch checked={switches.components} onChange={(v) => setSwitches((s) => ({ ...s, components: v }))} label="Components" description={`${library.length} saved · ${componentCatalog().length} in the design system`} />
            <Switch checked={switches.codebase} onChange={(v) => setSwitches((s) => ({ ...s, codebase: v }))} disabled={!scan} label="Codebase scan" description={scan ? `${scan.components.length} components in ${scan.modules.length} modules` : 'No scan loaded'} />
            {codebase.summaries.length > 0 ? (
              <Select selectSize="sm" aria-label="Codebase scan" value={scan?.id ?? ''} onChange={(e) => { codebaseStore.setActive(e.target.value); setFocus((f) => (f?.kind === 'product' ? null : f)) }} options={codebase.summaries.map((s) => ({ value: s.id, label: `${s.source.label} · ${new Date(s.createdAt).toLocaleDateString()}` }))} />
            ) : <button type="button" onClick={() => onGo('#/cb-sources')} className="text-[12px] text-accent-700 hover:underline">Scan a codebase</button>}
          </div>
          <div className="space-y-2 rounded-card border border-line bg-surface p-3">
            <h2 className="text-[12.5px] font-semibold text-ink">Component in focus</h2>
            <Select
              selectSize="sm" aria-label="Component in focus" value={encodeFocus(effectiveFocus)} onChange={(e) => setFocus(decodeFocus(e.target.value))}
              options={[
                { value: '', label: 'None' },
                ...library.map((d) => ({ value: `saved:${d.id}`, label: `Saved · ${d.name}` })),
                ...componentCatalog().map((c) => ({ value: `system:${c.id}`, label: `Design system · ${c.name}` })),
                ...(scan && switches.codebase ? [...scan.components].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 300).map((c) => ({ value: `product:${c.id}`, label: `Product · ${c.name}` })) : []),
              ]}
            />
            <p className="text-[11.5px] text-ink-3">{effectiveFocus?.kind === 'saved' ? 'Requests like “make it pill shaped” prepare a change to this component.' : effectiveFocus ? 'Read only: design system and product components are not edited from here.' : 'Focus a saved component to change it with a prompt.'}</p>
          </div>
          <div className="rounded-card border border-line bg-surface p-3 text-[11.5px] text-ink-3">
            <h2 className="mb-1 text-[12.5px] font-semibold text-ink">Assistant</h2>
            <p><span className="font-medium text-ink-2">{provider.name}.</span> {provider.description}</p>
            <p className="mt-1">A language model can be connected later through a model adapter; it would only choose which of these tools to run, and every change would still be a proposal.</p>
          </div>
        </aside>
      </div>
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete this conversation?" description="Its messages and any proposals not yet decided are removed. Changes already accepted stay applied." confirmLabel="Delete" tone="danger" onConfirm={() => { if (deleting) { copilotStore.remove(deleting); if (deleting === current?.id) setChosen(null) } setDeleting(null) }} />
    </div>
  )
}
