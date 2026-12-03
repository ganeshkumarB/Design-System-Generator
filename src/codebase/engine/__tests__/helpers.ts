import type { ScanOptions, ScanResult, ScannedComponent, SourceFile } from '../../types'
import { scanFiles } from '../index'

export const file = (path: string, content: string): SourceFile => ({ path, content })

export async function scan(files: SourceFile[], options: Partial<ScanOptions> = {}) {
  return scanFiles(files, { source: { kind: 'sample', label: 'fixture' }, ...options })
}

export function comp(result: ScanResult, id: string): ScannedComponent {
  const c = result.components.find((x) => x.id === id)
  if (!c) throw new Error(`No component ${id}. Have: ${result.components.map((x) => x.id).join(', ')}`)
  return c
}

export const ids = (result: ScanResult): string[] => result.components.map((c) => c.id).sort()
