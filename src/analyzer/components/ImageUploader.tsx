import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import { ImagePlus, Upload, X } from 'lucide-react'
import { Button, IconButton } from '../../components/common'
import { ACCEPTED_EXTENSIONS, decodeImage, dimensionsOf, validateImage } from '../utils/imageProcessing'
import { cx } from '../../utils/format'

export interface UploadedImage { id: string; file: File; url: string; width: number | null; height: number | null; error: string | null }

export function useUploadedImages() {
  const [images, setImages] = useState<UploadedImage[]>([])
  useEffect(() => () => { for (const i of images) URL.revokeObjectURL(i.url) }, [images])
  const add = async (files: FileList | File[]) => {
    const list = Array.from(files)
    const next: UploadedImage[] = list.map((file) => ({ id: `${file.name}-${file.size}-${file.lastModified}`, file, url: URL.createObjectURL(file), width: null, height: null, error: validateImage(file) }))
    setImages((prev) => {
      const seen = new Set(prev.map((p) => p.id))
      const fresh = next.filter((n) => !seen.has(n.id))
      for (const n of next) if (seen.has(n.id)) URL.revokeObjectURL(n.url)
      return [...prev, ...fresh]
    })
    for (const n of next) {
      if (n.error) continue
      try {
        const src = await decodeImage(n.file)
        const { width, height } = dimensionsOf(src)
        if ('close' in src) src.close()
        setImages((prev) => prev.map((p) => (p.id === n.id ? { ...p, width, height, error: width && height ? null : 'The image has no pixels.' } : p)))
      } catch {
        setImages((prev) => prev.map((p) => (p.id === n.id ? { ...p, error: 'Could not decode this file. It may be damaged or not a real image.' } : p)))
      }
    }
  }
  const remove = (id: string) => setImages((prev) => { const victim = prev.find((p) => p.id === id); if (victim) URL.revokeObjectURL(victim.url); return prev.filter((p) => p.id !== id) })
  const clear = () => setImages((prev) => { for (const p of prev) URL.revokeObjectURL(p.url); return [] })
  return { images, add, remove, clear }
}

export function ImageUploader({ images, onAdd, onRemove, disabled }: { images: UploadedImage[]; onAdd: (files: FileList | File[]) => void; onRemove: (id: string) => void; disabled?: boolean }) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDragging(false); if (!disabled && e.dataTransfer.files?.length) onAdd(e.dataTransfer.files) }
  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cx('flex flex-col items-center justify-center gap-2 rounded-card border border-dashed px-6 py-8 text-center transition-colors', dragging ? 'border-accent-500 bg-accent-50' : 'border-line-strong bg-slate-50', disabled && 'opacity-60')}
      >
        <input ref={inputRef} id={inputId} type="file" multiple accept={ACCEPTED_EXTENSIONS} className="sr-only" disabled={disabled} onChange={(e) => { if (e.target.files?.length) onAdd(e.target.files); e.target.value = '' }} />
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-3"><ImagePlus size={18} aria-hidden /></span>
        <p className="text-[13.5px] font-medium text-ink">Drop screenshots here</p>
        <p className="text-[12.5px] text-ink-3">PNG, JPG, JPEG or WebP, up to 15 MB each. Several screenshots of the same product are analysed together.</p>
        <Button size="sm" icon={<Upload size={14} />} onClick={() => inputRef.current?.click()} disabled={disabled}>Choose files</Button>
        <label htmlFor={inputId} className="sr-only">Screenshots</label>
      </div>
      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4" aria-label="Uploaded screenshots">
          {images.map((img) => (
            <li key={img.id} className={cx('relative flex flex-col overflow-hidden rounded-card border bg-surface', img.error ? 'border-red-300' : 'border-line')}>
              <div className="flex h-32 items-center justify-center bg-slate-100">
                <img src={img.url} alt={img.file.name} className="max-h-32 max-w-full object-contain" />
              </div>
              <div className="flex items-start justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-medium text-ink" title={img.file.name}>{img.file.name}</p>
                  <p className="text-[11.5px] text-ink-3">{img.error ? <span className="text-red-700">{img.error}</span> : img.width ? `${img.width} × ${img.height} px · ${(img.file.size / 1024).toFixed(0)} KB` : 'Reading dimensions…'}</p>
                </div>
                <IconButton label={`Remove ${img.file.name}`} size="xs" onClick={() => onRemove(img.id)} disabled={disabled}><X size={13} /></IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
