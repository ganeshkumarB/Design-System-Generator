import { Fragment, type ReactNode } from 'react'
import { cx } from './format'

/**
 * Small, dependency-free Markdown renderer. Builds React elements directly, so
 * nothing is ever injected as HTML. Supports the subset the guideline generator
 * and the Markdown exporter produce: `#`–`###` headings, paragraphs, `**bold**`,
 * `_italic_`, `` `code` ``, unordered and ordered lists, and GitHub-style tables.
 */

type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; header: string[]; rows: string[][] }

const HEADING = /^(#{1,3})\s+(.*)$/
const UL_ITEM = /^\s*[-*]\s+(.*)$/
const OL_ITEM = /^\s*\d+[.)]\s+(.*)$/
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/

function splitCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  // Split on pipes that are not inside inline code
  const cells: string[] = []
  let cur = ''
  let inCode = false
  for (const ch of trimmed) {
    if (ch === '`') inCode = !inCode
    if (ch === '|' && !inCode) { cells.push(cur.trim()); cur = '' } else cur += ch
  }
  cells.push(cur.trim())
  return cells
}

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }

    const h = HEADING.exec(line)
    if (h) { blocks.push({ kind: 'heading', level: h[1].length as 1 | 2 | 3, text: h[2].trim() }); i++; continue }

    if (line.trim().startsWith('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const header = splitCells(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) { rows.push(splitCells(lines[i])); i++ }
      blocks.push({ kind: 'table', header, rows })
      continue
    }

    if (UL_ITEM.test(line) || OL_ITEM.test(line)) {
      const ordered = OL_ITEM.test(line)
      const re = ordered ? OL_ITEM : UL_ITEM
      const items: string[] = []
      while (i < lines.length) {
        const m = re.exec(lines[i])
        if (m) { items.push(m[1]); i++; continue }
        // Continuation line indented under the previous item
        if (items.length && /^\s{2,}\S/.test(lines[i]) && !HEADING.test(lines[i])) { items[items.length - 1] += ` ${lines[i].trim()}`; i++; continue }
        break
      }
      blocks.push({ kind: 'list', ordered, items })
      continue
    }

    const para: string[] = [line.trim()]
    i++
    while (i < lines.length && lines[i].trim() && !HEADING.test(lines[i]) && !UL_ITEM.test(lines[i]) && !OL_ITEM.test(lines[i]) && !lines[i].trim().startsWith('|')) {
      para.push(lines[i].trim())
      i++
    }
    blocks.push({ kind: 'paragraph', text: para.join(' ') })
  }
  return blocks
}

const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|(?<![\w`])_[^_\n]+_(?![\w`]))/g

export function renderInline(text: string): ReactNode {
  const parts = text.split(INLINE).filter((p) => p !== '')
  if (parts.length === 0) return text
  if (parts.length === 1 && !/^(`|\*\*|_)/.test(parts[0])) return text
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) {
      return <code key={idx} className="rounded bg-slate-100 px-1 py-px font-mono text-[12px] text-ink">{part.slice(1, -1)}</code>
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx} className="font-semibold text-ink">{renderInline(part.slice(2, -2))}</strong>
    }
    if (part.startsWith('_') && part.endsWith('_') && part.length > 2) {
      return <em key={idx}>{renderInline(part.slice(1, -1))}</em>
    }
    return <Fragment key={idx}>{part}</Fragment>
  })
}

const headingClass: Record<1 | 2 | 3, string> = {
  1: 'text-[18px] font-semibold leading-6 tracking-[-0.01em] text-ink mt-6 first:mt-0',
  2: 'text-[16px] font-semibold leading-6 tracking-[-0.01em] text-ink mt-5 first:mt-0',
  3: 'text-[15px] font-semibold leading-5 text-ink mt-4 first:mt-0',
}

export function renderMarkdown(md: string): ReactNode {
  const blocks = parseMarkdown(md)
  return blocks.map((b, idx) => {
    switch (b.kind) {
      case 'heading': {
        const Tag = `h${b.level}` as 'h1' | 'h2' | 'h3'
        return <Tag key={idx} className={headingClass[b.level]}>{renderInline(b.text)}</Tag>
      }
      case 'paragraph':
        return <p key={idx} className="text-[13.5px] leading-[1.6] text-ink-2">{renderInline(b.text)}</p>
      case 'list': {
        const Tag = b.ordered ? 'ol' : 'ul'
        return (
          <Tag key={idx} className={cx('flex flex-col gap-1 pl-5 text-[13.5px] leading-[1.6] text-ink-2', b.ordered ? 'list-decimal' : 'list-disc marker:text-ink-4')}>
            {b.items.map((item, j) => <li key={j} className="pl-0.5">{renderInline(item)}</li>)}
          </Tag>
        )
      }
      case 'table':
        return (
          <div key={idx} className="overflow-x-auto rounded-[8px] border border-line">
            <table className="w-full border-collapse text-[12.5px] leading-[1.45]">
              <thead>
                <tr>
                  {b.header.map((cell, j) => (
                    <th key={j} scope="col" className="whitespace-nowrap border-b border-line bg-slate-50 px-3 py-2 text-left font-medium text-ink-2">{renderInline(cell)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r} className="border-b border-line last:border-b-0">
                    {b.header.map((_, c) => <td key={c} className="px-3 py-1.5 align-top text-ink">{renderInline(row[c] ?? '')}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
    }
  })
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  const trimmed = source.trim()
  if (!trimmed) return <p className={cx('text-[13px] italic text-ink-4', className)}>Nothing written yet.</p>
  return <div className={cx('flex flex-col gap-3', className)}>{renderMarkdown(trimmed)}</div>
}
