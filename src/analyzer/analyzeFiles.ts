/**
 * Browser-side orchestration: decode each file, rasterize to the analysis
 * canvas, run the pure engine, merge several screenshots into one result and
 * produce one thumbnail for history. Yields to the event loop between stages.
 */
import type { AnalysisImageMeta, ImageAnalysisResult, ProgressReporter } from './types/analyzer.types'
import { analyzeRaster, mergeAnalyses } from './engine'
import { decodeImage, dimensionsOf, makeThumbnail, nextFrame, rasterize, validateImage } from './utils/imageProcessing'

export interface FileAnalysis {
  result: ImageAnalysisResult
  perImage: ImageAnalysisResult[]
  images: AnalysisImageMeta[]
  thumbnail: Blob | null
}

export async function analyzeFiles(files: File[], onProgress?: ProgressReporter): Promise<FileAnalysis> {
  if (!files.length) throw new Error('Add at least one screenshot.')
  for (const f of files) { const bad = validateImage(f); if (bad) throw new Error(bad) }
  const perImage: ImageAnalysisResult[] = []
  const images: AnalysisImageMeta[] = []
  let thumbnail: Blob | null = null
  for (let i = 0; i < files.length; i++) {
    const file = files[i]
    const base = i / files.length, span = 1 / files.length
    onProgress?.({ stage: 'decode', pct: Math.round(base * 100), message: files.length > 1 ? `Decoding ${file.name} (${i + 1} of ${files.length})` : `Decoding ${file.name}` })
    await nextFrame()
    let source: ImageBitmap | HTMLImageElement
    try { source = await decodeImage(file) } catch { throw new Error(`${file.name} could not be decoded. The file may be damaged or not a real image.`) }
    const { width, height } = dimensionsOf(source)
    if (!width || !height) throw new Error(`${file.name} has no pixels to analyse.`)
    images.push({ name: file.name, type: file.type, width, height, bytes: file.size })
    const { raster, scale } = rasterize(source)
    if (i === 0) thumbnail = await makeThumbnail(source)
    await nextFrame()
    const result = analyzeRaster(raster, {
      scale,
      imageIndex: i,
      onProgress: (p) => onProgress?.({ ...p, pct: Math.round((base + (p.pct / 100) * span) * 100), message: files.length > 1 ? `${file.name}: ${p.message}` : p.message }),
    })
    if ('close' in source) source.close()
    perImage.push(result)
  }
  let result = perImage[0]
  if (perImage.length > 1) {
    onProgress?.({ stage: 'merge', pct: 97, message: `Merging ${perImage.length} screenshots` })
    await nextFrame()
    result = mergeAnalyses(perImage)
  }
  onProgress?.({ stage: 'done', pct: 100, message: 'Analysis complete' })
  return { result, perImage, images, thumbnail }
}
