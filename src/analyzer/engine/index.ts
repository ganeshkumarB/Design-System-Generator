/** Public surface of the pure image-analysis engine (no DOM, no canvas, no network) */
export { analyzeRaster, mergeAnalyses, generateShadesFor, buildInsights, type AnalyzeOptions } from './imageAnalyzer'
export { extractPalette, buildPalette, type PaletteSource } from './colorExtractor'
export { clusterColors, type ColorBin, type ColorCluster } from './colorCluster'
export { estimateTypography, buildLevels } from './typographyEstimator'
export { analyzeLayout, spacingScale } from './layoutAnalyzer'
export { detectComponents, findRepeated } from './componentDetector'
export { classifyStyle, computeStyleMetrics, styleExtrasFrom, type StyleExtras } from './styleClassifier'
