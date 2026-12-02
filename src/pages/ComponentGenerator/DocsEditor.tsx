import { RefreshCw } from 'lucide-react'
import { Button, Field, Textarea } from '../../components/common'
import type { ComponentDefinition } from '../../component-generator/types/component.types'

export function DocsEditor({ def, onChange, onRegenerate }: { def: ComponentDefinition; onChange: (d: ComponentDefinition) => void; onRegenerate: () => void }) {
  const set = (patch: Partial<ComponentDefinition['docs']>) => onChange({ ...def, docs: { ...def.docs, ...patch, edited: true } })
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between"><p className="text-[12px] text-ink-3">{def.docs.edited ? 'Edited by hand; regenerate to rebuild from the definition.' : 'Generated from the definition.'}</p><Button size="xs" variant="ghost" icon={<RefreshCw size={12} />} onClick={onRegenerate}>Regenerate</Button></div>
      <Field label="Description" htmlFor="doc-desc"><Textarea id="doc-desc" value={def.docs.description} onChange={(e) => set({ description: e.target.value })} className="min-h-[64px] text-[12.5px]" /></Field>
      <Field label="Usage guidelines" htmlFor="doc-usage"><Textarea id="doc-usage" value={def.docs.usage} onChange={(e) => set({ usage: e.target.value })} className="min-h-[96px] text-[12.5px]" /></Field>
      <Field label="Accessibility notes" htmlFor="doc-a11y"><Textarea id="doc-a11y" value={def.docs.accessibility} onChange={(e) => set({ accessibility: e.target.value })} className="min-h-[96px] text-[12.5px]" /></Field>
      <Field label="Code examples" htmlFor="doc-ex"><Textarea id="doc-ex" value={def.docs.examples} onChange={(e) => set({ examples: e.target.value })} className="min-h-[72px] font-mono text-[12px]" /></Field>
      <p className="text-[11.5px] text-ink-4">Variants, properties, states and token dependencies are listed automatically in the exported documentation.</p>
    </div>
  )
}
