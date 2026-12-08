import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import { Image as ImageIcon, Loader2, Upload, X } from 'lucide-react'
import { normalizeHex } from '../../engine/color'
import { Button, IconButton, SegmentedControl } from '../../components/common'
import { cx } from '../../utils/format'
import { ACCEPTED_IMAGE_EXTENSIONS, extractDominantColors, validateImageFile, type DominantColor } from '../../utils/imageColors'

type Target = 'primary' | 'secondary'

export interface ImageDropProps {
  label: string
  hint: string
  /** Called with the chosen file name (or undefined when cleared) so the form can keep it as the reference */
  onFile: (name: string | undefined) => void
  onPick: (hex: string, target: Target) => void
  currentPrimary: string
  currentSecondary?: string
  /** The section heading already names the image */
  labelHidden?: boolean
}

/** Drag-and-drop image input with local dominant-colour extraction. Shared by Screenshot and Brand/Logo modes. */
export function ImageDrop({ label, hint, onFile, onPick, currentPrimary, currentSecondary, labelHidden }: ImageDropProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [thumb, setThumb] = useState<string | null>(null)
  const [swatches, setSwatches] = useState<DominantColor[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [target, setTarget] = useState<Target>('primary')

  useEffect(() => () => { if (thumb) URL.revokeObjectURL(thumb) }, [thumb])

  const clear = () => {
    setFileName(null)
    setThumb((t) => { if (t) URL.revokeObjectURL(t); return null })
    setSwatches([])
    setStatus('idle')
    setError(null)
    onFile(undefined)
    if (inputRef.current) inputRef.current.value = ''
  }

  const handleFile = async (file: File) => {
    const invalid = validateImageFile(file)
    setFileName(file.name)
    setSwatches([])
    if (invalid) {
      setThumb((t) => { if (t) URL.revokeObjectURL(t); return null })
      setError(invalid)
      setStatus('error')
      onFile(undefined)
      return
    }
    setThumb((t) => { if (t) URL.revokeObjectURL(t); return URL.createObjectURL(file) })
    setError(null)
    setStatus('loading')
    onFile(file.name)
    try {
      const colors = await extractDominantColors(file, 6)
      setSwatches(colors)
      setStatus('ready')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not analyse this image.')
      setStatus('error')
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) void handleFile(file)
  }

  const pick = (hex: string, shift: boolean) => onPick(hex, shift ? 'secondary' : target)
  const sameAs = (hex: string, other?: string) => !!other && normalizeHex(other) === normalizeHex(hex)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className={labelHidden ? 'sr-only' : 'text-[12.5px] font-medium text-ink-2'}>{label}</label>
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cx(
            // Wraps in narrow columns so the text never squeezes into a sliver
            'flex flex-wrap items-center gap-3 rounded-card border border-dashed px-3.5 py-3 transition-colors @md:flex-nowrap @md:gap-4 @md:px-4 @md:py-3.5',
            dragging ? 'border-accent-500 bg-accent-50' : 'border-line-strong bg-slate-50',
          )}
        >
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={ACCEPTED_IMAGE_EXTENSIONS}
            className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f) }}
          />
          {thumb ? (
            <img src={thumb} alt={`Preview of ${fileName ?? 'the uploaded image'}`} className="h-12 w-16 shrink-0 rounded-[6px] border border-line bg-surface object-contain @md:h-14 @md:w-20" />
          ) : (
            <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-[6px] border border-line bg-surface text-ink-4 @md:h-14 @md:w-20"><ImageIcon size={18} aria-hidden /></div>
          )}
          <div className="min-w-[140px] flex-1">
            <p className="truncate text-[13px] text-ink">{fileName ?? 'Drop a PNG, JPG or WebP here'}</p>
            <p className="text-[12px] text-ink-3">{fileName ? hint : 'Up to 10 MB. Nothing leaves your browser.'}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 @max-md:w-full @max-md:[&>button:first-child]:flex-1">
            <Button size="sm" icon={<Upload size={14} />} onClick={() => inputRef.current?.click()}>{fileName ? 'Replace' : 'Choose file'}</Button>
            {fileName && <IconButton label="Remove image" onClick={clear}><X size={14} /></IconButton>}
          </div>
        </div>
        {error && <p role="alert" className="text-[12px] text-red-600">{error}</p>}
      </div>

      {status === 'loading' && (
        <p role="status" className="flex items-center gap-2 text-[12.5px] text-ink-3"><Loader2 size={14} className="animate-spin" aria-hidden />Reading pixels…</p>
      )}

      {status === 'ready' && swatches.length > 0 && (
        <div role="group" aria-label="Extracted colours" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12.5px] text-ink-2">Dominant colours extracted from the pixels. Pick one to use it.</p>
            <div className="flex items-center gap-2 text-[12px] text-ink-3">
              <span id={`${inputId}-target`}>Assign to</span>
              <SegmentedControl<Target>
                size="sm"
                ariaLabel="Assign picked colour to"
                value={target}
                onChange={setTarget}
                options={[{ value: 'primary', label: 'Primary' }, { value: 'secondary', label: 'Secondary' }]}
              />
            </div>
          </div>
          <ul className="flex flex-wrap gap-2">
            {swatches.map((s) => {
              const isPrimary = sameAs(s.hex, currentPrimary)
              const isSecondary = sameAs(s.hex, currentSecondary)
              return (
                <li key={s.hex}>
                  <button
                    type="button"
                    onClick={(e) => pick(s.hex, e.shiftKey)}
                    aria-label={`Use ${s.hex} (${Math.round(s.share * 100)}% of pixels) as ${target} colour`}
                    aria-pressed={target === 'primary' ? isPrimary : isSecondary}
                    className={cx(
                      'flex items-center gap-2 rounded-control border bg-surface py-1 pl-1 pr-2.5 text-left transition-colors hover:border-line-strong',
                      isPrimary || isSecondary ? 'border-accent-500 ring-2 ring-accent-200' : 'border-line',
                    )}
                  >
                    <span aria-hidden className="h-7 w-7 rounded-[5px] border border-black/10" style={{ background: s.hex }} />
                    <span className="flex flex-col leading-tight">
                      <span className="font-mono text-[11.5px] text-ink">{s.hex}</span>
                      <span className="text-[11px] text-ink-3">{isPrimary ? 'Primary' : isSecondary ? 'Secondary' : `${Math.round(s.share * 100)}%`}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="text-[11.5px] text-ink-4">Tip: Shift+click a swatch to set it as the secondary colour.</p>
        </div>
      )}
    </div>
  )
}
