import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Copy, Plus, Trash2 } from 'lucide-react'
import { Button, IconButton, Select } from '../../components/common'
import type { ComponentDefinition, ComponentNode, NodeKind } from '../types/component.types'
import { addChild, createNode, duplicateNode, findNode, makeRefNode, moveNode, parentOf, removeNode, reorderChild } from '../engine'
import { cx } from '../../utils/format'

const KINDS: Array<{ value: NodeKind; label: string; group: string }> = [
  { value: 'stack', label: 'Stack (flex)', group: 'Layout' }, { value: 'grid', label: 'Grid', group: 'Layout' }, { value: 'box', label: 'Box', group: 'Layout' }, { value: 'card', label: 'Card surface', group: 'Layout' }, { value: 'divider', label: 'Divider', group: 'Layout' }, { value: 'spacer', label: 'Spacer', group: 'Layout' },
  { value: 'heading', label: 'Heading', group: 'Content' }, { value: 'text', label: 'Text', group: 'Content' }, { value: 'icon', label: 'Icon', group: 'Content' }, { value: 'image', label: 'Image', group: 'Content' }, { value: 'avatar', label: 'Avatar', group: 'Content' }, { value: 'badge', label: 'Badge', group: 'Content' },
  { value: 'button', label: 'Button', group: 'Controls' }, { value: 'icon-button', label: 'Icon button', group: 'Controls' }, { value: 'link', label: 'Link', group: 'Controls' }, { value: 'input', label: 'Text input', group: 'Controls' }, { value: 'textarea', label: 'Textarea', group: 'Controls' }, { value: 'select', label: 'Select', group: 'Controls' }, { value: 'checkbox', label: 'Checkbox', group: 'Controls' }, { value: 'radio', label: 'Radio', group: 'Controls' }, { value: 'toggle', label: 'Toggle', group: 'Controls' },
  { value: 'tabs', label: 'Tabs', group: 'Navigation' }, { value: 'breadcrumb', label: 'Breadcrumb', group: 'Navigation' }, { value: 'pagination', label: 'Pagination', group: 'Navigation' }, { value: 'menu', label: 'Menu panel', group: 'Navigation' }, { value: 'dropdown', label: 'Dropdown container', group: 'Navigation' }, { value: 'collapsible', label: 'Collapsible', group: 'Navigation' },
  { value: 'alert', label: 'Alert', group: 'Feedback' }, { value: 'toast', label: 'Toast', group: 'Feedback' }, { value: 'progress', label: 'Progress', group: 'Feedback' }, { value: 'skeleton', label: 'Skeleton', group: 'Feedback' }, { value: 'table', label: 'Table', group: 'Data' }, { value: 'dialog', label: 'Dialog', group: 'Feedback' },
]
const CONTAINERS: NodeKind[] = ['stack', 'grid', 'box', 'card', 'dropdown', 'collapsible', 'dialog', 'alert', 'toast', 'button']

function TreeRow({ node, depth, selectedId, onSelect, library }: { node: ComponentNode; depth: number; selectedId: string; onSelect: (id: string) => void; library: ComponentDefinition[] }) {
  const active = node.id === selectedId
  const kids = node.children ?? []
  return (
    <li>
      <button type="button" onClick={() => onSelect(node.id)} aria-current={active ? 'true' : undefined} className={cx('flex w-full items-center gap-1.5 rounded-[6px] py-1 pr-2 text-left text-[12.5px]', active ? 'bg-ink text-on-ink' : 'text-ink-2 hover:bg-slate-100')} style={{ paddingLeft: 8 + depth * 14 }}>
        {kids.length > 0 ? <ChevronRight size={11} aria-hidden className="shrink-0 rotate-90 opacity-60" /> : <span className="inline-block w-[11px]" />}
        <span className="truncate">{node.name ?? node.kind}</span>
        <span className={cx('ml-auto font-mono text-[10.5px]', active ? 'text-on-ink/60' : 'text-ink-4')}>{node.kind === 'ref' ? `→ ${library.find((c) => c.id === node.refId)?.name ?? '?'}` : node.kind}</span>
      </button>
      {kids.length > 0 && <ul>{kids.map((c) => <TreeRow key={c.id} node={c} depth={depth + 1} selectedId={selectedId} onSelect={onSelect} library={library} />)}</ul>}
    </li>
  )
}

/** Tree editor: add, remove, reorder and nest nodes; reference saved components */
export function CompositionBuilder({ def, onChange, selectedId, onSelect, library }: { def: ComponentDefinition; onChange: (d: ComponentDefinition) => void; selectedId: string | null; onSelect: (id: string) => void; library: ComponentDefinition[] }) {
  const [kind, setKind] = useState<NodeKind>('stack')
  const [refId, setRefId] = useState('')
  const selected = (selectedId && findNode(def.root, selectedId)) || def.root
  const parent = parentOf(def.root, selected.id)
  const targetParent = CONTAINERS.includes(selected.kind) ? selected : parent ?? def.root
  const idx = parent ? (parent.children ?? []).findIndex((c) => c.id === selected.id) : -1
  const others = library.filter((c) => c.id !== def.id)

  const add = () => { const node = createNode(kind); const next = addChild(def, targetParent.id, node); onChange(next); onSelect(node.id) }
  const addRef = () => { if (!refId) return; const node = makeRefNode(refId); const next = addChild(def, targetParent.id, node); onChange(next); onSelect(node.id) }

  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Component tree" className="rounded-control border border-line bg-surface p-1"><TreeRow node={def.root} depth={0} selectedId={selected.id} onSelect={onSelect} library={library} /></ul>
      <div className="flex flex-col gap-2 rounded-control border border-line bg-slate-50 p-2.5">
        <p className="text-[11.5px] text-ink-3">Add into <span className="font-medium text-ink">{targetParent.name ?? targetParent.kind}</span></p>
        <div className="flex items-center gap-1.5">
          <Select aria-label="Node kind" selectSize="sm" value={kind} onChange={(e) => setKind(e.target.value as NodeKind)} options={KINDS.map((k) => ({ value: k.value, label: `${k.group} · ${k.label}` }))} className="flex-1" />
          <Button size="sm" variant="primary" icon={<Plus size={13} />} onClick={add}>Add</Button>
        </div>
        {others.length > 0 && (
          <div className="flex items-center gap-1.5">
            <Select aria-label="Saved component" selectSize="sm" value={refId} onChange={(e) => setRefId(e.target.value)} options={[{ value: '', label: 'Saved component…' }, ...others.map((c) => ({ value: c.id, label: c.name }))]} className="flex-1" />
            <Button size="sm" icon={<Plus size={13} />} onClick={addRef} disabled={!refId}>Reference</Button>
          </div>
        )}
      </div>
      {parent && (
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Arrange selected node">
          <IconButton label="Move up" size="sm" disabled={idx <= 0} onClick={() => onChange(reorderChild(def, parent.id, idx, idx - 1))}><ArrowUp size={13} /></IconButton>
          <IconButton label="Move down" size="sm" disabled={idx < 0 || idx >= (parent.children?.length ?? 0) - 1} onClick={() => onChange(reorderChild(def, parent.id, idx, idx + 1))}><ArrowDown size={13} /></IconButton>
          <IconButton label="Move out of parent" size="sm" disabled={!parentOf(def.root, parent.id)} onClick={() => { const gp = parentOf(def.root, parent.id); if (gp) onChange(moveNode(def, selected.id, gp.id, (gp.children ?? []).findIndex((c) => c.id === parent.id) + 1)) }}><ChevronRight size={13} className="rotate-180" /></IconButton>
          <IconButton label="Duplicate" size="sm" onClick={() => onChange(duplicateNode(def, selected.id))}><Copy size={13} /></IconButton>
          <IconButton label="Remove" size="sm" onClick={() => { onChange(removeNode(def, selected.id)); onSelect(parent.id) }} className="hover:text-red-600"><Trash2 size={13} /></IconButton>
          <span className="ml-1 text-[11.5px] text-ink-4">Select a container and add children to nest.</span>
        </div>
      )}
    </div>
  )
}
