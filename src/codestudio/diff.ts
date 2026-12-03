/** Line diff between two versions of a generated file, as hunks with context, for "what changes if I regenerate" */

export type DiffLine = { kind: 'same' | 'add' | 'del'; text: string; oldNo?: number; newNo?: number }
export interface DiffHunk { oldStart: number; newStart: number; lines: DiffLine[] }
export interface FileDiff { added: number; removed: number; hunks: DiffHunk[]; identical: boolean }

const MAX_CELLS = 4_000_000

/** Longest-common-subsequence line diff; the common head and tail are trimmed first */
export function diffLines(before: string, after: string, context = 3): FileDiff {
  const a = before.split('\n'), b = after.split('\n')
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  const am = a.slice(head, a.length - tail), bm = b.slice(head, b.length - tail)
  const ops: DiffLine[] = []
  for (let i = 0; i < head; i++) ops.push({ kind: 'same', text: a[i] })
  if (am.length * bm.length > MAX_CELLS) {
    for (const t of am) ops.push({ kind: 'del', text: t })
    for (const t of bm) ops.push({ kind: 'add', text: t })
  } else {
    const n = am.length, m = bm.length
    const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = am[i] === bm[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    let i = 0, j = 0
    while (i < n && j < m) {
      if (am[i] === bm[j]) { ops.push({ kind: 'same', text: am[i] }); i++; j++ }
      else if (dp[i + 1][j] >= dp[i][j + 1]) ops.push({ kind: 'del', text: am[i++] })
      else ops.push({ kind: 'add', text: bm[j++] })
    }
    while (i < n) ops.push({ kind: 'del', text: am[i++] })
    while (j < m) ops.push({ kind: 'add', text: bm[j++] })
  }
  for (let i = a.length - tail; i < a.length; i++) ops.push({ kind: 'same', text: a[i] })
  let o = 1, nn = 1
  for (const op of ops) { if (op.kind !== 'add') op.oldNo = o++; if (op.kind !== 'del') op.newNo = nn++ }
  const added = ops.filter((x) => x.kind === 'add').length, removed = ops.filter((x) => x.kind === 'del').length
  const hunks: DiffHunk[] = []
  let cur: DiffHunk | null = null
  let lastChange = -Infinity
  ops.forEach((op, idx) => {
    if (op.kind === 'same') return
    const from = Math.max(0, idx - context)
    if (!cur || from > lastChange + context + 1) {
      if (cur) cur.lines.push(...ops.slice(lastChange + 1, Math.min(ops.length, lastChange + 1 + context)))
      cur = { oldStart: ops[from].oldNo ?? ops[from].newNo ?? 1, newStart: ops[from].newNo ?? ops[from].oldNo ?? 1, lines: ops.slice(from, idx) }
      hunks.push(cur)
    } else cur.lines.push(...ops.slice(lastChange + 1, idx))
    cur.lines.push(op)
    lastChange = idx
  })
  if (cur) (cur as DiffHunk).lines.push(...ops.slice(lastChange + 1, Math.min(ops.length, lastChange + 1 + context)))
  return { added, removed, hunks, identical: added === 0 && removed === 0 }
}
