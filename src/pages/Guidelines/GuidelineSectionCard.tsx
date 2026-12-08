import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Pencil, RotateCcw, Trash2, X } from 'lucide-react'
import type { GuidelineSection } from '../../types/designSystem'
import { Badge, Button, IconButton, Input, Textarea } from '../../components/common'
import { Markdown } from '../../utils/markdown'
import { cx } from '../../utils/format'
import type { SectionArt } from './sectionArt'

export interface GuidelineSectionCardProps {
  section: GuidelineSection
  /** Generated content exists only for the generator's own sections */
  generatedContent: string | undefined
  isCustom: boolean
  onSave: (patch: { title: string; content: string }) => void
  onReset: () => void
  onDelete: () => void
  /** A picture of the section drawn from the tokens; without one the text is shown as before */
  art?: SectionArt | null
  /** Whether the full text under the picture is open */
  open: boolean
  onToggle: () => void
}

export function GuidelineSectionCard({ section, generatedContent, isCustom, onSave, onReset, onDelete, art, open, onToggle }: GuidelineSectionCardProps) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(section.title)
  const [content, setContent] = useState(section.content)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Keep the draft in step when the stored section changes while not editing (regenerate, reset)
  useEffect(() => { if (!editing) { setTitle(section.title); setContent(section.content) } }, [section.title, section.content, editing])

  // Auto-grow the editor to its content
  useEffect(() => {
    const el = textareaRef.current
    if (!editing || !el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(el.scrollHeight, 12 * 22)}px`
  }, [content, editing])

  const dirty = title.trim() !== section.title || content !== section.content
  const canReset = generatedContent !== undefined && (section.edited || section.content !== generatedContent)

  const startEdit = () => { setTitle(section.title); setContent(section.content); setEditing(true) }
  const cancel = () => { setTitle(section.title); setContent(section.content); setEditing(false) }
  const save = () => {
    const t = title.trim() || section.title
    onSave({ title: t, content })
    setEditing(false)
  }

  const headingId = `guideline-${section.id}-title`
  const bodyId = `guideline-${section.id}-text`
  const text = section.content.trim() ? <Markdown source={section.content} /> : <p className="text-[13px] text-ink-3">No content yet. Use Edit to write it.</p>

  return (
    <article id={`guideline-${section.id}`} aria-labelledby={headingId} className="scroll-mt-4 rounded-card border border-line bg-surface shadow-card">
      <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {editing ? (
            <Input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Section title" className="max-w-[360px] font-semibold" />
          ) : (
            <h2 id={headingId} tabIndex={-1} className="truncate text-[15px] font-semibold leading-6 tracking-[-0.01em] text-ink">{section.title}</h2>
          )}
          {section.edited && !editing && <Badge tone="accent">Edited</Badge>}
          {isCustom && !editing && <Badge tone="neutral">Custom</Badge>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {editing ? (
            <>
              <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={cancel}>Cancel</Button>
              <Button size="sm" variant="primary" icon={<Check size={14} />} onClick={save} disabled={!dirty}>Save</Button>
            </>
          ) : (
            <>
              {canReset && (
                <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={onReset} title="Replace this section with the generated text">Reset to generated</Button>
              )}
              {isCustom && <IconButton label={`Delete section ${section.title}`} onClick={onDelete}><Trash2 size={14} /></IconButton>}
              <Button size="sm" variant="ghost" icon={<Pencil size={13} />} onClick={startEdit} aria-label={`Edit ${section.title}`}>Edit</Button>
            </>
          )}
        </div>
      </header>
      {editing ? (
        <div className="p-5">
          <div className="flex flex-col gap-2">
            <label htmlFor={`guideline-${section.id}-editor`} className="sr-only">Section content (Markdown)</label>
            <Textarea
              id={`guideline-${section.id}-editor`}
              ref={textareaRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={12}
              spellCheck
              className={cx('font-mono text-[12.5px] leading-[1.6]', 'min-h-[264px]')}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); save() }
                if (e.key === 'Escape') { e.preventDefault(); cancel() }
              }}
            />
            <p className="text-[12px] text-ink-3">Markdown: headings <span className="font-mono">##</span>, lists, <span className="font-mono">**bold**</span>, <span className="font-mono">`code`</span>, tables. Save with ⌘/Ctrl + Enter.</p>
          </div>
        </div>
      ) : art ? (
        <>
          <div className="p-4 sm:p-5">{art.art}</div>
          {!art.complete && (
            <>
              <div className="flex items-center justify-between gap-3 border-t border-line py-1.5 pl-5 pr-3">
                <p className="min-w-0 truncate text-[12.5px] text-ink-3">{art.caption}</p>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-expanded={open}
                  aria-controls={bodyId}
                  onClick={onToggle}
                  className="shrink-0"
                  iconRight={<ChevronDown size={14} aria-hidden className={cx('motion-safe:transition-transform', open && 'rotate-180')} />}
                >
                  {open ? 'Hide guidance' : 'Read guidance'}
                </Button>
              </div>
              {open && <div id={bodyId} className="border-t border-line p-5">{text}</div>}
            </>
          )}
        </>
      ) : (
        <div className="p-5">{text}</div>
      )}
    </article>
  )
}
