import { useMemo, useState } from 'react'
import { Check, Copy, Download } from 'lucide-react'
import { copyText, downloadText } from '../../utils/download'
import { useToast } from '../../hooks/useToast'
import { Button, IconButton } from './Button'
import { cx } from '../../utils/format'
import { highlight } from '../../utils/highlight'

export function CopyButton({ value, label = 'Copy', compact, className, size = 'sm' }: { value: string; label?: string; compact?: boolean; className?: string; size?: 'xs' | 'sm' | 'md' }) {
  const [copied, setCopied] = useState(false)
  const { toast } = useToast()
  const onCopy = async () => {
    const ok = await copyText(value)
    if (!ok) { toast({ title: 'Copy failed', description: 'Your browser blocked clipboard access.', variant: 'error' }); return }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }
  if (compact) {
    return (
      <IconButton label={copied ? 'Copied' : label} size={size === 'md' ? 'md' : size} onClick={onCopy} className={cx(copied && 'text-emerald-600', className)}>
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </IconButton>
    )
  }
  return (
    <Button size={size} variant="secondary" onClick={onCopy} icon={copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />} className={className}>
      {copied ? 'Copied' : label}
    </Button>
  )
}

export function DownloadButton({ filename, content, mime, label = 'Download', size = 'sm', variant = 'secondary' }: { filename: string; content: string; mime?: string; label?: string; size?: 'xs' | 'sm' | 'md'; variant?: 'primary' | 'secondary' }) {
  const { toast } = useToast()
  return (
    <Button
      size={size}
      variant={variant}
      icon={<Download size={14} />}
      onClick={() => { downloadText(filename, content, mime); toast({ title: `Downloaded ${filename}` }) }}
    >
      {label}
    </Button>
  )
}

export function CodeBlock({ code, language, filename, mime, maxHeight = 520, className, actions }: { code: string; language?: string; filename?: string; mime?: string; maxHeight?: number; className?: string; actions?: React.ReactNode }) {
  const lines = code.split('\n').length
  // Highlighting is regex-based; above ~4000 lines it stops paying for itself
  const rendered = useMemo(() => (lines > 4000 ? code : highlight(code, language)), [code, language, lines])
  return (
    <div className={cx('overflow-hidden rounded-card border border-line bg-surface', className)}>
      <div className="flex items-center justify-between gap-3 border-b border-line bg-slate-50 px-3.5 py-2">
        <div className="flex items-center gap-2 text-[12px] text-ink-3">
          {filename && <span className="font-mono text-ink-2">{filename}</span>}
          {language && <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10.5px] font-medium uppercase tracking-wide">{language}</span>}
          <span className="tabular">{lines} lines</span>
        </div>
        <div className="flex items-center gap-1.5">
          {actions}
          <CopyButton value={code} size="xs" />
          {filename && <DownloadButton filename={filename} content={code} mime={mime} size="xs" />}
        </div>
      </div>
      <pre className="scrollbar-thin overflow-auto bg-navy-950 p-4 font-mono text-[12px] leading-[1.6] text-slate-200" style={{ maxHeight }} tabIndex={0}>
        <code>{rendered}</code>
      </pre>
    </div>
  )
}
