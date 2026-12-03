export type SourceKind = 'saved' | 'gallery' | 'template'
export interface SourceItem { kind: SourceKind; id: string; name: string; category: string; note?: string }
export const sourceKey = (s: { kind: SourceKind; id: string }) => `${s.kind}:${s.id}`
