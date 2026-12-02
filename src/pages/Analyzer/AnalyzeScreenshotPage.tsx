import { useState } from 'react'
import { ScanSearch, ShieldCheck } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useToast } from '../../hooks/useToast'
import { Button, Card, Field, Input, PageHeader } from '../../components/common'
import { ImageUploader, useUploadedImages } from '../../analyzer/components/ImageUploader'
import { AnalysisProgress } from '../../analyzer/components/AnalysisProgress'
import { analyzeFiles } from '../../analyzer/analyzeFiles'
import { analysisStore } from '../../analyzer/store/analysisStore'
import { EMPTY_EDITS, type AnalysisProgress as Progress, type AnalysisRecord } from '../../analyzer/types/analyzer.types'
import { newId } from '../../utils/id'

export default function AnalyzeScreenshotPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { toast } = useToast()
  const up = useUploadedImages()
  const [name, setName] = useState('')
  const [progress, setProgress] = useState<Progress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const valid = up.images.filter((i) => !i.error && i.width)
  const busy = progress !== null && progress.stage !== 'done'

  const run = async () => {
    setError(null)
    setProgress({ stage: 'decode', pct: 0, message: 'Starting' })
    try {
      const out = await analyzeFiles(valid.map((i) => i.file), setProgress)
      const id = newId('an')
      const label = valid.length === 1 ? valid[0].file.name : `${valid.length} screenshots`
      const record: AnalysisRecord = {
        id, name: name.trim() || label.replace(/\.(png|jpe?g|webp)$/i, ''), sourceType: 'screenshot', sourceLabel: label,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        images: out.images, result: out.result, website: null, manual: null, edits: { ...EMPTY_EDITS }, generatedSystemId: null,
      }
      await analysisStore.put(record)
      if (out.thumbnail) await analysisStore.putThumbnail(id, out.thumbnail).catch(() => undefined)
      analysisStore.notify()
      toast({ title: 'Analysis saved', description: `${out.result.palette.colors.length} colours, ${out.result.typography.levels.length} type levels, ${out.result.components.regions.length} regions in ${Math.round(out.result.durationMs)} ms.` })
      window.location.hash = `#/analysis?id=${id}`
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The analysis failed.')
      setProgress(null)
    }
  }

  return (
    <>
      <PageHeader title="Analyze screenshot" description="Upload one or more screenshots of a product. Colours, type hierarchy, layout geometry, component regions and visual style are estimated from the pixels, locally, with a confidence for each." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-4">
          <ImageUploader images={up.images} onAdd={up.add} onRemove={up.remove} disabled={busy} />
          {error && <p role="alert" className="rounded-control border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-800">{error}</p>}
          {progress && <AnalysisProgress progress={progress} />}
        </div>
        <aside className="flex flex-col gap-4">
          <Card title="Run analysis" description={valid.length ? `${valid.length} image${valid.length === 1 ? '' : 's'} ready.` : 'Add at least one valid image.'}>
            <Field label="Reference name" htmlFor="an-name" hint="Optional. Defaults to the file name.">
              <Input id="an-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Competitor dashboard, Q4" disabled={busy} />
            </Field>
            <Button variant="primary" className="mt-3 w-full" icon={<ScanSearch size={14} />} onClick={run} disabled={!valid.length || busy} loading={busy}>Analyze {valid.length > 1 ? `${valid.length} screenshots` : 'screenshot'}</Button>
            {up.images.length > 0 && !busy && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={up.clear}>Clear images</Button>}
          </Card>
          <Card title="What happens" padded>
            <ul className="list-disc space-y-1.5 pl-5 text-[12.5px] leading-[1.5] text-ink-2">
              <li>Each image is decoded and downscaled to about 1000px for analysis; original pixel sizes are reported.</li>
              <li>Pixels are quantised and clustered to a palette; roles are suggested by share and contrast, never by frequency alone.</li>
              <li>Text lines, container, columns, spacing and solid regions are inferred from ink and colour projections.</li>
              <li>A rule-based classifier names the visual style and explains each rule that fired.</li>
            </ul>
            <p className="mt-3 inline-flex items-start gap-1.5 text-[12px] text-ink-3"><ShieldCheck size={13} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />Processing is local. Only a 320px thumbnail and the numeric results are stored, in this browser's IndexedDB.</p>
          </Card>
        </aside>
      </div>
    </>
  )
}
