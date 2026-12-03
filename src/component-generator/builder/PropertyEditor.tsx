import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { Badge, Button, Field, Input, SegmentedControl, Select, Switch, Textarea } from '../../components/common'
import { GEN_CATEGORIES, ICON_NAMES, type Breakpoint, type ComponentDefinition, type ComponentNode, type GenCategory, type InteractionDef, type InteractionType, type StateName, type StyleProps } from '../types/component.types'
import { findNode, flatten, setA11y, setContent, setInteractions, setNodeState, setNodeStyle } from '../engine'
import { StyleFields } from './StyleFields'
import { TokenField } from './TokenField'
import { newId } from '../../utils/id'

const INTERACTIONS: Array<{ value: InteractionType; label: string }> = [
  { value: 'toggle-pressed', label: 'Toggle pressed' }, { value: 'toggle-checked', label: 'Toggle checked' }, { value: 'open-dropdown', label: 'Open dropdown' }, { value: 'expand-collapse', label: 'Expand / collapse' },
  { value: 'switch-tab', label: 'Switch tab' }, { value: 'open-dialog', label: 'Open dialog' }, { value: 'focus-field', label: 'Focus field' }, { value: 'set-value', label: 'Set value' }, { value: 'submit-form', label: 'Submit form' },
]
const ICON_SIZE_TOKENS = ['Sizing'] as const
const TONES = ['neutral', 'primary', 'success', 'warning', 'error', 'info'] as const

export function PropertyEditor({ def, onChange, nodeId, ds, theme }: { def: ComponentDefinition; onChange: (next: ComponentDefinition) => void; nodeId: string; ds: DesignSystem; theme: Theme }) {
  const node = findNode(def.root, nodeId) ?? def.root
  const [layer, setLayer] = useState<Breakpoint>('base')
  const [stateLayer, setStateLayer] = useState<StateName>('default')
  const nodes = flatten(def.root)
  const style: StyleProps = stateLayer === 'default' ? (node.style?.[layer] ?? {}) : (node.states?.[stateLayer] ?? {})
  const patchStyle = (patch: Partial<StyleProps>) => onChange(stateLayer === 'default' ? setNodeStyle(def, node.id, layer, patch) : setNodeState(def, node.id, stateLayer, patch))
  const content = (patch: Parameters<typeof setContent>[2]) => onChange(setContent(def, node.id, patch))
  const interactions = node.interactions ?? []
  const setInter = (list: InteractionDef[]) => onChange(setInteractions(def, node.id, list))
  const isField = ['input', 'textarea', 'select'].includes(node.kind)
  const hasLabel = !['divider', 'spacer', 'image', 'stack', 'grid', 'box', 'card', 'table', 'progress', 'skeleton', 'dialog', 'collapsible', 'dropdown', 'ref'].includes(node.kind)

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">Component</h3>
        <Field label="Name" htmlFor="cg-name"><Input id="cg-name" inputSize="sm" value={def.name} onChange={(e) => onChange({ ...def, name: e.target.value })} /></Field>
        <Field label="Category" htmlFor="cg-cat"><Select id="cg-cat" selectSize="sm" value={def.category} onChange={(e) => onChange({ ...def, category: e.target.value as GenCategory })} options={GEN_CATEGORIES.map((c) => ({ value: c.id, label: c.name }))} /></Field>
        <Field label="Description" htmlFor="cg-desc"><Textarea id="cg-desc" value={def.description} onChange={(e) => onChange({ ...def, description: e.target.value })} className="min-h-[56px] text-[12.5px]" /></Field>
      </section>

      <section className="flex flex-col gap-2.5 border-t border-line pt-4">
        <h3 className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">Selected node <Badge>{node.kind}</Badge></h3>
        <Field label="Node name" htmlFor="cg-node-name"><Input id="cg-node-name" inputSize="sm" value={node.name ?? ''} onChange={(e) => onChange({ ...def, root: replaceNode(def.root, node.id, { name: e.target.value || undefined }) })} placeholder={node.kind} /></Field>
        {hasLabel && <Field label={node.kind === 'heading' || node.kind === 'text' ? 'Text' : 'Label'} htmlFor="cg-label"><Input id="cg-label" inputSize="sm" value={node.content.label ?? ''} onChange={(e) => content({ label: e.target.value })} /></Field>}
        {(node.kind === 'alert' || node.kind === 'toast' || node.kind === 'dialog' || node.kind === 'card') && <Field label="Title" htmlFor="cg-title"><Input id="cg-title" inputSize="sm" value={node.content.title ?? ''} onChange={(e) => content({ title: e.target.value })} /></Field>}
        {(isField || node.kind === 'alert' || node.kind === 'toast' || node.kind === 'dialog' || node.kind === 'text') && <Field label={isField ? 'Hint' : 'Description'} htmlFor="cg-descr"><Input id="cg-descr" inputSize="sm" value={node.content.description ?? ''} onChange={(e) => content({ description: e.target.value })} /></Field>}
        {isField && <Field label="Placeholder" htmlFor="cg-ph"><Input id="cg-ph" inputSize="sm" value={node.content.placeholder ?? ''} onChange={(e) => content({ placeholder: e.target.value })} /></Field>}
        {node.kind === 'heading' && <Field label="Level" htmlFor="cg-level"><Select id="cg-level" selectSize="sm" value={String(node.content.level ?? 3)} onChange={(e) => content({ level: Number(e.target.value) as 1 | 2 | 3 | 4 })} options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: `h${n}` }))} /></Field>}
        {(node.kind === 'avatar') && <Field label="Initials" htmlFor="cg-ini"><Input id="cg-ini" inputSize="sm" value={node.content.initials ?? ''} onChange={(e) => content({ initials: e.target.value })} /></Field>}
        {(node.kind === 'image') && <><Field label="Image URL" htmlFor="cg-src"><Input id="cg-src" inputSize="sm" value={node.content.src ?? ''} onChange={(e) => content({ src: e.target.value || undefined })} placeholder="Leave empty for a placeholder" /></Field><Field label="Alt text" htmlFor="cg-alt"><Input id="cg-alt" inputSize="sm" value={node.content.alt ?? ''} onChange={(e) => content({ alt: e.target.value })} /></Field></>}
        {(node.kind === 'badge' || node.kind === 'alert' || node.kind === 'toast' || node.kind === 'progress') && <Field label="Tone" htmlFor="cg-tone"><Select id="cg-tone" selectSize="sm" value={node.content.tone ?? 'neutral'} onChange={(e) => content({ tone: e.target.value as (typeof TONES)[number] })} options={TONES.map((t) => ({ value: t, label: t }))} /></Field>}
        {(node.kind === 'progress' || node.kind === 'pagination' || node.kind === 'tabs') && <Field label={node.kind === 'progress' ? 'Value (0–100)' : node.kind === 'pagination' ? 'Pages' : 'Active tab index'} htmlFor="cg-num"><Input id="cg-num" inputSize="sm" type="number" value={node.content.number ?? 0} onChange={(e) => content({ number: Number(e.target.value) })} /></Field>}
        {(node.kind === 'tabs' || node.kind === 'breadcrumb' || node.kind === 'menu' || node.kind === 'select') && <Field label="Items (one per line)" htmlFor="cg-items"><Textarea id="cg-items" value={(node.content.items ?? []).join('\n')} onChange={(e) => content({ items: e.target.value.split('\n').filter(Boolean) })} className="min-h-[72px] text-[12.5px]" /></Field>}
        {(node.kind === 'button' || node.kind === 'icon-button' || node.kind === 'link' || node.kind === 'badge' || node.kind === 'icon' || node.kind === 'alert' || node.kind === 'toast' || node.kind === 'input') && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Icon" htmlFor="cg-icon"><Select id="cg-icon" selectSize="sm" value={node.content.icon ?? ''} onChange={(e) => content({ icon: (e.target.value || undefined) as never })} options={[{ value: '', label: 'none' }, ...ICON_NAMES.map((i) => ({ value: i, label: i }))]} /></Field>
            <Field label="Icon placement" htmlFor="cg-iconp"><Select id="cg-iconp" selectSize="sm" value={node.content.iconPlacement ?? 'left'} onChange={(e) => content({ iconPlacement: e.target.value as never })} options={[{ value: 'left', label: 'left' }, { value: 'right', label: 'right' }, { value: 'only', label: 'icon only' }, { value: 'none', label: 'none' }]} /></Field>
            <div className="col-span-2"><TokenField label="Icon size" value={node.style?.base?.iconSize} onChange={(v) => onChange(setNodeStyle(def, node.id, 'base', { iconSize: v }))} ds={ds} theme={theme} categories={ICON_SIZE_TOKENS} placeholder="{sizing.icon-sm}" /></div>
          </div>
        )}
        {node.kind === 'tabs' && <Field label="Tab style" htmlFor="cg-tabstyle"><Select id="cg-tabstyle" selectSize="sm" value={node.content.tabStyle ?? 'underline'} onChange={(e) => content({ tabStyle: e.target.value === 'underline' ? undefined : (e.target.value as 'pill' | 'segmented') })} options={[{ value: 'underline', label: 'Underline' }, { value: 'pill', label: 'Pill' }, { value: 'segmented', label: 'Segmented' }]} /></Field>}
        {node.kind === 'input' && <Field label="Label position" htmlFor="cg-labelmode" hint={node.content.labelMode === 'floating' ? 'The label sits inside the field, so the placeholder and a leading icon are not shown. Give the field top padding for the raised label.' : undefined}><Select id="cg-labelmode" selectSize="sm" value={node.content.labelMode ?? 'above'} onChange={(e) => content({ labelMode: e.target.value === 'floating' ? 'floating' : undefined })} options={[{ value: 'above', label: 'Above the field' }, { value: 'floating', label: 'Floating inside the field' }]} /></Field>}
        {(node.kind === 'button' || node.kind === 'icon-button') && (
          <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-2">
            <Field label="Tooltip" htmlFor="cg-tip"><Input id="cg-tip" inputSize="sm" value={node.content.tooltip ?? ''} onChange={(e) => content({ tooltip: e.target.value || undefined })} placeholder="None" /></Field>
            <Field label="Placement" htmlFor="cg-tipp"><Select id="cg-tipp" selectSize="sm" value={node.content.tooltipPlacement ?? 'top'} onChange={(e) => content({ tooltipPlacement: e.target.value === 'bottom' ? 'bottom' : undefined })} options={[{ value: 'top', label: 'Top' }, { value: 'bottom', label: 'Bottom' }]} /></Field>
          </div>
        )}
        <Field label="Accessible label" htmlFor="cg-a11y" hint={node.content.iconPlacement === 'only' || node.kind === 'icon-button' ? 'Required: there is no visible text.' : 'Only when the visible text is not enough.'}><Input id="cg-a11y" inputSize="sm" value={node.a11y?.label ?? ''} onChange={(e) => onChange(setA11y(def, node.id, { ...node.a11y, label: e.target.value || undefined }))} /></Field>
        {(node.kind === 'menu' || node.kind === 'dropdown' || node.kind === 'collapsible') && <Switch checked={!!node.hidden} onChange={(v) => onChange({ ...def, root: replaceNode(def.root, node.id, { hidden: v || undefined }) })} label="Hidden until opened" />}
      </section>

      <section className="flex flex-col gap-2.5 border-t border-line pt-4">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">Node style</h3>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl ariaLabel="Responsive layer" size="sm" value={layer} onChange={(v) => { setLayer(v); setStateLayer('default') }} options={[{ value: 'base', label: 'Base' }, { value: 'md', label: 'md ≥768' }, { value: 'lg', label: 'lg ≥1024' }]} />
          <Select aria-label="State layer" selectSize="sm" value={stateLayer} onChange={(e) => setStateLayer(e.target.value as StateName)} options={def.states.map((s) => ({ value: s, label: s === 'default' ? 'Default state' : `${s} override` }))} className="w-[150px]" />
        </div>
        <p className="text-[11.5px] text-ink-4">{stateLayer === 'default' ? `Values for the ${layer} layer of this node; variant and size styles apply underneath.` : `Overrides applied only in the ${stateLayer} state.`}</p>
        <StyleFields value={style} onChange={patchStyle} ds={ds} theme={theme} idPrefix={`node-${layer}-${stateLayer}`} compact={stateLayer !== 'default'} />
      </section>

      <section className="flex flex-col gap-2.5 border-t border-line pt-4">
        <h3 className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">Interactions <Button size="xs" variant="ghost" icon={<Plus size={12} />} onClick={() => setInter([...interactions, { id: newId('ix'), trigger: 'click', type: 'toggle-pressed' }])}>Add</Button></h3>
        {interactions.length === 0 && <p className="text-[12px] text-ink-4">No interactions. Predefined behaviours only; they run in the preview and compile into the generated React code.</p>}
        {interactions.map((ix) => (
          <div key={ix.id} className="flex flex-col gap-1.5 rounded-control border border-line bg-slate-50 p-2">
            <div className="grid grid-cols-2 gap-1.5">
              <Select aria-label="Trigger" selectSize="sm" value={ix.trigger} onChange={(e) => setInter(interactions.map((x) => (x.id === ix.id ? { ...x, trigger: e.target.value as InteractionDef['trigger'] } : x)))} options={[{ value: 'click', label: 'on click' }, { value: 'change', label: 'on change' }, { value: 'focus', label: 'on focus' }, { value: 'keydown-enter', label: 'on Enter' }]} />
              <Select aria-label="Behaviour" selectSize="sm" value={ix.type} onChange={(e) => setInter(interactions.map((x) => (x.id === ix.id ? { ...x, type: e.target.value as InteractionType } : x)))} options={INTERACTIONS} />
            </div>
            <div className="flex items-center gap-1.5">
              <Select aria-label="Target node" selectSize="sm" value={ix.target ?? ''} onChange={(e) => setInter(interactions.map((x) => (x.id === ix.id ? { ...x, target: e.target.value || undefined } : x)))} options={[{ value: '', label: 'this node' }, ...nodes.filter((n) => n.id !== node.id).map((n) => ({ value: n.id, label: `${n.name ?? n.kind} (${n.id.slice(-4)})` }))]} className="flex-1" />
              {ix.type === 'switch-tab' && <Input aria-label="Tab index" inputSize="sm" type="number" className="w-16" value={Number(ix.payload?.index ?? 0)} onChange={(e) => setInter(interactions.map((x) => (x.id === ix.id ? { ...x, payload: { index: Number(e.target.value) } } : x)))} />}
              {ix.type === 'set-value' && <Input aria-label="Value" inputSize="sm" className="w-24" value={String(ix.payload?.value ?? '')} onChange={(e) => setInter(interactions.map((x) => (x.id === ix.id ? { ...x, payload: { value: e.target.value } } : x)))} />}
              <Button size="xs" variant="ghost" icon={<Trash2 size={12} />} onClick={() => setInter(interactions.filter((x) => x.id !== ix.id))} aria-label="Remove interaction" />
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}

function replaceNode(root: ComponentNode, id: string, patch: Partial<ComponentNode>): ComponentNode {
  if (root.id === id) return { ...root, ...patch }
  return root.children ? { ...root, children: root.children.map((c) => replaceNode(c, id, patch)) } : root
}
