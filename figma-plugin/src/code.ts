/**
 * Plugin sandbox code. Receives flattened tokens from the UI, creates or
 * updates variables in named collections (adding one mode per theme), wires
 * `{alias}` values to the variables they point at, reads the selection's
 * token-relevant properties, and binds matching variables to selected nodes.
 *
 * Limits: Figma variables have no shadow or composite typography type, so
 * those tokens are reported as unsupported. Existing variables are never
 * deleted; a variable whose type differs from the incoming token is skipped.
 * Mode creation can fail on plans with a mode limit; the error is reported
 * and values fall back to the default mode. Nothing leaves Figma.
 */

figma.showUI(__html__, { width: 420, height: 620, themeColors: true, title: 'Tokens to variables' })

/* ------------------------------------------------------------------ helpers */

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i

function hexToRgba(hex: string): FigmaRGBA | null {
  const m = HEX.exec(hex.trim())
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 }
}

function parseColor(value: string | number): FigmaRGBA | null {
  if (typeof value !== 'string') return null
  const v = value.trim().toLowerCase()
  if (v === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
  const hex = hexToRgba(v)
  if (hex) return hex
  const rgb = /^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/.exec(v)
  if (rgb) {
    const a = rgb[4] === undefined ? 1 : rgb[4].endsWith('%') ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4])
    return { r: +rgb[1] / 255, g: +rgb[2] / 255, b: +rgb[3] / 255, a }
  }
  return null
}

/** Numbers for FLOAT variables: px pass through, rem/em at 16px, percentages as fractions, unitless as-is */
function parseFloatValue(value: string | number): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const m = /^(-?\d*\.?\d+)(px|rem|em|%)?$/.exec(value.trim())
  if (!m) return null
  const n = parseFloat(m[1])
  if (m[2] === 'rem' || m[2] === 'em') return Math.round(n * 16 * 100) / 100
  if (m[2] === '%') return n / 100
  return n
}

/** `{group.name}` only: token paths, never JSON objects that happen to start with a brace */
const aliasOf = (v: string | number): string | null => (typeof v === 'string' ? (/^\{([a-z0-9_./ -]+)\}$/i.exec(v.trim())?.[1] ?? null) : null)

/** Variable name: dots become slashes so Figma groups them */
const nameFor = (path: string) => path.split('.').join('/')

type Resolved = { type: FigmaVariableResolvedType; value: FigmaVariableValue } | { unsupported: string }

function resolveToken(t: PluginToken): Resolved {
  switch (t.type) {
    case 'shadow': return { unsupported: 'shadows have no variable type (use an effect style)' }
    case 'typography': return { unsupported: 'composite typography has no variable type' }
    case 'color': { const c = parseColor(t.value); return c ? { type: 'COLOR', value: c } : { unsupported: `colour "${t.value}" is not hex/rgb` } }
    case 'fontFamily': return { type: 'STRING', value: String(t.value).split(',')[0].replace(/["']/g, '').trim() }
    case 'fontWeight': case 'number': case 'opacity': case 'dimension': case 'border': {
      const n = parseFloatValue(t.value)
      return n === null ? { unsupported: `"${t.value}" is not a number` } : { type: 'FLOAT', value: n }
    }
    default: {
      const n = parseFloatValue(t.value)
      if (n !== null) return { type: 'FLOAT', value: n }
      const c = parseColor(t.value)
      if (c) return { type: 'COLOR', value: c }
      return typeof t.value === 'string' && t.value ? { type: 'STRING', value: t.value } : { unsupported: 'empty value' }
    }
  }
}

/* ------------------------------------------------------------------ import */

async function getOrCreateCollection(name: string, messages: string[], dryRun: boolean): Promise<FigmaVariableCollection | null> {
  const all = await figma.variables.getLocalVariableCollectionsAsync()
  const existing = all.find((c) => c.name === name)
  if (existing) return existing
  if (dryRun) { messages.push(`Would create collection "${name}"`); return null }
  const created = figma.variables.createVariableCollection(name)
  messages.push(`Created collection "${name}"`)
  return created
}

/** Ensure one mode per theme name; returns name → modeId. Falls back to the default mode when the plan limit is hit. */
function ensureModes(collection: FigmaVariableCollection, modes: string[], messages: string[]): Record<string, string> {
  const map: Record<string, string> = {}
  const unnamedDefault = collection.modes.length === 1 && /^Mode 1$/i.test(collection.modes[0].name)
  for (const name of modes) {
    const hit = collection.modes.find((m) => m.name.toLowerCase() === name.toLowerCase())
    if (hit) { map[name] = hit.modeId; continue }
    if (unnamedDefault && Object.keys(map).length === 0) {
      collection.renameMode(collection.defaultModeId, name)
      map[name] = collection.defaultModeId
      continue
    }
    try {
      map[name] = collection.addMode(name)
      messages.push(`Added mode "${name}" to "${collection.name}"`)
    } catch (e) {
      map[name] = collection.defaultModeId
      messages.push(`Could not add mode "${name}" (${(e as Error).message}). Your plan may limit modes; values for "${name}" were written to the default mode.`)
    }
  }
  return map
}

async function importTokens(msg: ImportTokensMessage): Promise<void> {
  const messages: string[] = []
  let created = 0, updated = 0, skipped = 0, unsupported = 0, aliases = 0
  const collection = await getOrCreateCollection(msg.collectionName || 'Tokens', messages, msg.dryRun)
  const existingVars = await figma.variables.getLocalVariablesAsync()
  const byName = new Map<string, FigmaVariable>()
  for (const v of existingVars) if (!collection || v.variableCollectionId === collection.id) byName.set(v.name, v)

  const modeIds = collection && !msg.dryRun ? ensureModes(collection, msg.modes, messages) : {}
  const defaultMode = collection?.defaultModeId ?? 'default'
  const modeIdFor = (mode?: string) => (mode && modeIds[mode]) || defaultMode

  // Pass 1: literal values. Pass 2: aliases, once their targets exist.
  const aliasTokens: PluginToken[] = []
  for (const t of msg.tokens) {
    if (t.type !== 'shadow' && t.type !== 'typography' && aliasOf(t.value)) { aliasTokens.push(t); continue }
    const r = resolveToken(t)
    if ('unsupported' in r) { unsupported++; messages.push(`Skipped ${t.path}: ${r.unsupported}`); continue }
    const name = nameFor(t.path)
    const existing = byName.get(name)
    if (existing && existing.resolvedType !== r.type) { skipped++; messages.push(`Skipped ${name}: existing variable is ${existing.resolvedType}, token is ${r.type}`); continue }
    if (msg.dryRun) { existing ? updated++ : created++; continue }
    if (!collection) { skipped++; continue }
    const variable = existing ?? figma.variables.createVariable(name, collection, r.type)
    variable.setValueForMode(modeIdFor(t.mode), r.value)
    if (existing) updated++
    else { created++; byName.set(name, variable) }
  }

  for (const t of aliasTokens) {
    const targetName = nameFor(aliasOf(t.value)!)
    const target = byName.get(targetName)
    const name = nameFor(t.path)
    if (!target) { skipped++; messages.push(`Skipped ${name}: alias target ${targetName} does not exist`); continue }
    const existing = byName.get(name)
    if (existing && existing.resolvedType !== target.resolvedType) { skipped++; messages.push(`Skipped ${name}: type differs from alias target`); continue }
    if (msg.dryRun) { aliases++; existing ? updated++ : created++; continue }
    if (!collection) { skipped++; continue }
    const variable = existing ?? figma.variables.createVariable(name, collection, target.resolvedType)
    variable.setValueForMode(modeIdFor(t.mode), figma.variables.createVariableAlias(target))
    aliases++
    if (existing) updated++
    else { created++; byName.set(name, variable) }
  }

  if (msg.tokens.some((t) => t.type === 'shadow')) messages.push('Shadow tokens were skipped: Figma variables cannot hold shadows. Create effect styles by hand or with Tokens Studio.')
  if (msg.tokens.some((t) => t.type === 'typography')) messages.push('Composite typography tokens were skipped; their size, weight and line-height numbers were imported individually when present.')
  figma.ui.postMessage({ type: 'import-result', dryRun: msg.dryRun, created, updated, skipped, unsupported, aliases, messages })
}

/* ------------------------------------------------------------------ selection */

function paintToHex(p: FigmaPaint): string | null {
  if (p.type !== 'SOLID' || p.visible === false) return null
  const to = (n: number) => Math.round(n * 255).toString(16).padStart(2, '0')
  const hex = `#${to(p.color.r)}${to(p.color.g)}${to(p.color.b)}`
  return p.opacity !== undefined && p.opacity < 1 ? `${hex} @ ${Math.round(p.opacity * 100)}%` : hex
}

function readSelection(): void {
  const nodes: SelectionReport['nodes'] = []
  for (const n of figma.currentPage.selection) {
    const fills = Array.isArray(n.fills) ? (n.fills as ReadonlyArray<FigmaPaint>).map(paintToHex).filter((x): x is string => x !== null) : []
    const strokes = Array.isArray(n.strokes) ? n.strokes.map(paintToHex).filter((x): x is string => x !== null) : []
    const bound = Object.entries(n.boundVariables ?? {}).filter(([, v]) => v !== undefined).map(([k]) => k)
    nodes.push({
      id: n.id,
      name: n.name,
      nodeType: n.type,
      fills,
      strokes,
      cornerRadius: typeof n.cornerRadius === 'number' ? n.cornerRadius : typeof n.topLeftRadius === 'number' ? n.topLeftRadius : null,
      fontSize: typeof n.fontSize === 'number' ? n.fontSize : null,
      itemSpacing: n.layoutMode && n.layoutMode !== 'NONE' && typeof n.itemSpacing === 'number' ? n.itemSpacing : null,
      bound,
    })
  }
  figma.ui.postMessage({ type: 'selection-report', nodes })
}

/* ------------------------------------------------------------------ apply to selection */

const close = (a: number, b: number) => Math.abs(a - b) < 0.5 / 255

/** Bind variables from one collection to selected nodes where a variable's value equals the node's current value */
async function applyToSelection(msg: ApplyToSelectionMessage): Promise<void> {
  const messages: string[] = []
  let bound = 0, skipped = 0
  const collections = await figma.variables.getLocalVariableCollectionsAsync()
  const collection = collections.find((c) => c.name === msg.collectionName) ?? collections[0]
  if (!collection) { figma.ui.postMessage({ type: 'apply-result', bound: 0, skipped: 0, messages: ['No variable collection in this file. Create variables first.'] }); return }
  const vars = (await figma.variables.getLocalVariablesAsync()).filter((v) => v.variableCollectionId === collection.id)
  const modeId = collection.defaultModeId
  const colorVars = vars.filter((v) => v.resolvedType === 'COLOR')
  const floatVars = vars.filter((v) => v.resolvedType === 'FLOAT')
  const findColor = (c: FigmaRGB) => colorVars.find((v) => { const val = v.valuesByMode[modeId] as FigmaRGBA | undefined; return !!val && typeof val === 'object' && 'r' in val && close(val.r, c.r) && close(val.g, c.g) && close(val.b, c.b) })
  const findFloat = (n: number, prefix: RegExp) => floatVars.find((v) => prefix.test(v.name) && v.valuesByMode[modeId] === n)

  for (const n of figma.currentPage.selection) {
    let touched = false
    if (Array.isArray(n.fills)) {
      const next = (n.fills as ReadonlyArray<FigmaPaint>).map((p) => {
        if (p.type !== 'SOLID') return p
        const v = findColor(p.color)
        if (!v) return p
        touched = true
        return figma.variables.setBoundVariableForPaint(p, 'color', v)
      })
      if (touched) n.fills = next
    }
    if (Array.isArray(n.strokes)) {
      let strokeTouched = false
      const next = n.strokes.map((p) => {
        if (p.type !== 'SOLID') return p
        const v = findColor(p.color)
        if (!v) return p
        strokeTouched = true
        return figma.variables.setBoundVariableForPaint(p, 'color', v)
      })
      if (strokeTouched) { n.strokes = next; touched = true }
    }
    if (typeof n.cornerRadius === 'number' && n.setBoundVariable) {
      const v = findFloat(n.cornerRadius, /^radius\//)
      if (v) { for (const f of ['topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius'] as const) n.setBoundVariable(f, v); touched = true }
    }
    if (n.layoutMode && n.layoutMode !== 'NONE' && typeof n.itemSpacing === 'number' && n.setBoundVariable) {
      const v = findFloat(n.itemSpacing, /^(spacing|sizing)\//)
      if (v) { n.setBoundVariable('itemSpacing', v); touched = true }
    }
    if (touched) bound++
    else { skipped++; messages.push(`${n.name}: no variable in "${collection.name}" matches its fill, stroke, radius or spacing`) }
  }
  if (figma.currentPage.selection.length === 0) messages.push('Select at least one layer.')
  messages.push('Font size, shadows and text styles are not bound: Figma does not support variables for them in this plugin.')
  figma.ui.postMessage({ type: 'apply-result', bound, skipped, messages })
}

/* ------------------------------------------------------------------ dispatch */

figma.ui.onmessage = async (msg: UiToPlugin) => {
  try {
    switch (msg.type) {
      case 'import-tokens': await importTokens(msg); break
      case 'read-selection': readSelection(); break
      case 'apply-to-selection': await applyToSelection(msg); break
      case 'close': figma.closePlugin(); break
    }
  } catch (e) {
    figma.ui.postMessage({ type: 'error', message: (e as Error).message || String(e) })
  }
}
