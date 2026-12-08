import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import type { DesignSystem, ProjectMeta } from '../types/designSystem'
import { createExampleSystem, migrateSystem } from '../engine/generator'
import { blankWithDefaults } from '../workspace/defaults'
import { isArchived } from '../workspace/projects'
import { newId } from '../utils/id'
import { markNextChange, useChangeTracking } from './changeTracking'
import { activityLog, logActivity } from '../workspace/activity'
import { ensureSchema, persistence, readText, setAsideUnreadable, storageHealth, writeText, type WriteResult } from '../workspace/storage'

const STORAGE_KEY = 'dsg.systems.v1'
const ACTIVE_KEY = 'dsg.activeId.v1'
const VERSIONS_KEY = 'dsg.versions.v1'
const MAX_VERSIONS = 25

export type SaveState = 'saved' | 'dirty' | 'saving' | 'error'

/** A frozen copy of a system at a point in time */
export interface Snapshot {
  id: string
  systemId: string
  at: string
  label: string
  /** Created by the app (before a rollback or an import) rather than by the user */
  auto: boolean
  system: DesignSystem
}

interface State {
  systems: DesignSystem[]
  activeId: string
  versions: Snapshot[]
  saveState: SaveState
  lastSavedAt: string | null
}

type Action =
  | { type: 'set-active'; id: string }
  | { type: 'add'; system: DesignSystem; activate?: boolean }
  | { type: 'update'; id: string; updater: (ds: DesignSystem) => DesignSystem }
  | { type: 'replace'; system: DesignSystem }
  | { type: 'rename'; id: string; name: string }
  | { type: 'duplicate'; id: string; copyId: string }
  | { type: 'delete'; id: string }
  | { type: 'meta'; id: string; patch: Partial<ProjectMeta> }
  | { type: 'archive'; id: string }
  | { type: 'snapshot'; systemId: string; label: string; auto?: boolean; id?: string }
  | { type: 'restore'; snapshotId: string }
  | { type: 'delete-snapshot'; snapshotId: string }
  | { type: 'mark'; saveState: SaveState; at?: string }

function touch(ds: DesignSystem): DesignSystem {
  return { ...ds, updatedAt: new Date().toISOString() }
}

/** Workspace bookkeeping is not an edit, so it leaves `updatedAt` alone */
const withMeta = (ds: DesignSystem, patch: Partial<ProjectMeta>): DesignSystem => ({ ...ds, meta: { ...ds.meta, ...patch } })
const opened = (ds: DesignSystem): DesignSystem => withMeta(ds, { lastOpenedAt: new Date().toISOString() })

/** The example project as seeded and never edited (its two timestamps are set together at creation) */
export function isPristineExample(ds: DesignSystem): boolean {
  return ds.id === 'ds_example' && Math.abs(Date.parse(ds.updatedAt) - Date.parse(ds.createdAt)) < 2000
}


/** The project to fall back to when the active one goes away: the most recently opened one that is not archived */
function nextActive(systems: DesignSystem[], excludeId: string): DesignSystem | undefined {
  const rest = systems.filter((s) => s.id !== excludeId)
  const open = rest.filter((s) => !isArchived(s))
  return [...open].sort((a, b) => (b.meta?.lastOpenedAt ?? b.updatedAt).localeCompare(a.meta?.lastOpenedAt ?? a.updatedAt))[0] ?? rest[0]
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'set-active':
      if (!state.systems.some((s) => s.id === action.id)) return state
      return { ...state, activeId: action.id, systems: state.systems.map((s) => (s.id === action.id ? opened(s) : s)), saveState: 'dirty' }
    case 'add': {
      const activate = action.activate !== false
      // The seeded example steps aside for the first real project, unless someone has edited it
      const rest = state.systems.filter((s) => !isPristineExample(s))
      return { ...state, systems: [activate ? opened(action.system) : action.system, ...rest], activeId: activate || !rest.some((s) => s.id === state.activeId) ? action.system.id : state.activeId, versions: state.versions.filter((v) => rest.some((s) => s.id === v.systemId) || v.systemId === action.system.id), saveState: 'dirty' }
    }
    case 'update':
      return { ...state, systems: state.systems.map((s) => (s.id === action.id ? touch(action.updater(s)) : s)), saveState: 'dirty' }
    case 'replace':
      return { ...state, systems: state.systems.map((s) => (s.id === action.system.id ? touch({ ...action.system, meta: action.system.meta ?? s.meta }) : s)), saveState: 'dirty' }
    case 'rename':
      return { ...state, systems: state.systems.map((s) => (s.id === action.id ? touch({ ...s, name: action.name.trim() || s.name }) : s)), saveState: 'dirty' }
    case 'duplicate': {
      const src = state.systems.find((s) => s.id === action.id)
      if (!src) return state
      const now = new Date().toISOString()
      const copy: DesignSystem = { ...structuredClone(src), id: action.copyId, name: `${src.name} copy`, createdAt: now, updatedAt: now, meta: { templateId: src.meta?.templateId, lastOpenedAt: now } }
      return { ...state, systems: [copy, ...state.systems], activeId: copy.id, saveState: 'dirty' }
    }
    case 'delete': {
      let systems = state.systems.filter((s) => s.id !== action.id)
      if (systems.length === 0) systems = [createExampleSystem()]
      const activeId = state.activeId === action.id ? (nextActive(systems, action.id) ?? systems[0]).id : state.activeId
      return { ...state, systems, activeId, versions: state.versions.filter((v) => v.systemId !== action.id), saveState: 'dirty' }
    }
    case 'meta':
      return { ...state, systems: state.systems.map((s) => (s.id === action.id ? withMeta(s, action.patch) : s)), saveState: 'dirty' }
    case 'archive': {
      // The workspace always needs one open project, so the last one cannot be archived
      const fallback = state.systems.find((s) => s.id !== action.id && !isArchived(s))
      if (!fallback) return state
      const activeId = state.activeId === action.id ? (nextActive(state.systems, action.id) ?? fallback).id : state.activeId
      return { ...state, activeId, systems: state.systems.map((s) => (s.id === action.id ? withMeta(s, { archivedAt: new Date().toISOString(), favorite: false }) : s)), saveState: 'dirty' }
    }
    case 'snapshot': {
      const src = state.systems.find((s) => s.id === action.systemId)
      if (!src) return state
      const snap: Snapshot = { id: action.id ?? newId('ver'), systemId: src.id, at: new Date().toISOString(), label: action.label.trim() || `Version ${state.versions.filter((v) => v.systemId === src.id).length + 1}`, auto: action.auto ?? false, system: structuredClone(src) }
      const own = state.versions.filter((v) => v.systemId === src.id)
      // Keep the newest MAX_VERSIONS per system; automatic snapshots go first
      const trimmed = own.length >= MAX_VERSIONS ? [...own].sort((a, b) => Number(b.auto) - Number(a.auto) || a.at.localeCompare(b.at)).slice(0, own.length - MAX_VERSIONS + 1).map((v) => v.id) : []
      return { ...state, versions: [...state.versions.filter((v) => !trimmed.includes(v.id)), snap], saveState: 'dirty' }
    }
    case 'restore': {
      const snap = state.versions.find((v) => v.id === action.snapshotId)
      if (!snap) return state
      const current = state.systems.find((s) => s.id === snap.systemId)
      // Workspace bookkeeping (favourite, archive, status) belongs to the project, not to the version being restored
      const restored: DesignSystem = { ...structuredClone(snap.system), id: snap.systemId, updatedAt: new Date().toISOString(), meta: { ...(current?.meta ?? snap.system.meta), archivedAt: undefined, lastOpenedAt: new Date().toISOString() } }
      const before: Snapshot | null = current ? { id: newId('ver'), systemId: current.id, at: new Date().toISOString(), label: `Before rollback to “${snap.label}”`, auto: true, system: structuredClone(current) } : null
      return {
        ...state,
        systems: current ? state.systems.map((s) => (s.id === snap.systemId ? restored : s)) : [restored, ...state.systems],
        activeId: snap.systemId,
        versions: before ? [...state.versions, before] : state.versions,
        saveState: 'dirty',
      }
    }
    case 'delete-snapshot':
      return { ...state, versions: state.versions.filter((v) => v.id !== action.snapshotId), saveState: 'dirty' }
    case 'mark':
      return { ...state, saveState: action.saveState, lastSavedAt: action.at ?? state.lastSavedAt }
  }
}

function loadVersions(): Snapshot[] {
  try {
    const raw = readText(VERSIONS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((v): v is Snapshot => !!v && typeof v === 'object' && 'system' in v && 'systemId' in v).map((v) => ({ ...v, system: migrateSystem(v.system) }))
  } catch {
    return []
  }
}

const looksLikeSystem = (s: unknown): s is DesignSystem => !!s && typeof s === 'object' && 'colors' in s && 'themes' in s

function load(): State {
  ensureSchema(STORAGE_KEY)
  let systems: DesignSystem[] = []
  const raw = readText(STORAGE_KEY)
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown
      if (!Array.isArray(parsed)) throw new Error('not a list')
      for (const item of parsed) {
        if (!looksLikeSystem(item)) continue
        // One damaged project must not take the others down with it
        try { systems.push(migrateSystem(item)) } catch { /* skipped; the raw data is set aside below */ }
      }
      if (parsed.length > 0 && systems.length < parsed.length) setAsideUnreadable(STORAGE_KEY, raw, systems.length ? parsed.length - systems.length : undefined)
    } catch {
      // Without this the next autosave would overwrite the only copy with the example system
      setAsideUnreadable(STORAGE_KEY, raw)
      systems = []
    }
  }
  let activeId = readText(ACTIVE_KEY) ?? ''
  if (systems.length === 0) systems = [createExampleSystem()]
  if (!systems.some((s) => s.id === activeId)) activeId = (systems.find((s) => !isArchived(s)) ?? systems[0]).id
  return { systems, activeId, versions: loadVersions(), saveState: 'saved', lastSavedAt: null }
}

/** Oldest automatic snapshots go first when history has to shrink */
const slimVersions = (versions: Snapshot[]) => [...versions].sort((a, b) => Number(b.auto) - Number(a.auto) || a.at.localeCompare(b.at)).slice(Math.ceil(versions.length / 2))

function persist(state: State): WriteResult {
  if (persistence.suspended) return { ok: true }
  const systems = JSON.stringify(state.systems)
  let res = writeText(STORAGE_KEY, systems)
  if (!res.ok && res.reason === 'quota') {
    // Projects matter more than history: shrink stored history to make room, then try once more
    writeText(VERSIONS_KEY, JSON.stringify(slimVersions(state.versions)))
    res = writeText(STORAGE_KEY, systems)
  }
  if (!res.ok) {
    storageHealth.report({ reason: res.reason, key: STORAGE_KEY, message: res.reason === 'quota' ? 'Browser storage is full, so recent changes are not saved. Free space in Settings, Data, or export a backup now.' : `Changes could not be saved: ${res.message}` })
    return res
  }
  writeText(ACTIVE_KEY, state.activeId)
  let history = writeText(VERSIONS_KEY, JSON.stringify(state.versions))
  if (!history.ok && history.reason === 'quota') history = writeText(VERSIONS_KEY, JSON.stringify(slimVersions(state.versions)))
  if (!history.ok) {
    storageHealth.report({ reason: history.reason, key: VERSIONS_KEY, message: 'Projects are saved, but there is no room for version history. Delete old versions or free space in Settings, Data.' })
    return { ok: true }
  }
  storageHealth.resolveWrites()
  return res
}

interface StoreApi {
  systems: DesignSystem[]
  active: DesignSystem
  activeTheme: DesignSystem['themes'][number]
  saveState: SaveState
  lastSavedAt: string | null
  setActive: (id: string) => void
  /** `origin` describes how the system came to be, for the activity timeline */
  addSystem: (system: DesignSystem, activate?: boolean, origin?: string) => void
  updateActive: (updater: (ds: DesignSystem) => DesignSystem) => void
  /** Edit any project, active or not (project settings) */
  updateSystem: (id: string, updater: (ds: DesignSystem) => DesignSystem) => void
  replaceSystem: (system: DesignSystem) => void
  renameSystem: (id: string, name: string) => void
  duplicateSystem: (id: string) => void
  deleteSystem: (id: string) => void
  createBlank: (name?: string) => void
  setActiveTheme: (themeId: string) => void
  saveNow: () => boolean
  /** Workspace bookkeeping: favourite, status, archive */
  setFavorite: (id: string, favorite: boolean) => void
  setStatus: (id: string, status: NonNullable<ProjectMeta['status']>) => void
  /** Returns false when the project is the only one still open */
  canArchive: (id: string) => boolean
  archiveSystem: (id: string) => void
  unarchiveSystem: (id: string) => void
  /** Version history */
  versions: Snapshot[]
  versionsOf: (systemId: string) => Snapshot[]
  saveVersion: (systemId: string, label: string) => void
  restoreVersion: (snapshotId: string) => void
  deleteVersion: (snapshotId: string) => void
  /** Adds an imported system and keeps a snapshot of it as received */
  importSystem: (system: DesignSystem) => void
}

const StoreContext = createContext<StoreApi | null>(null)

function describeOrigin(system: DesignSystem): string {
  if (system.source?.kind === 'analysis') return `Generated from the analysis of ${system.source.reference}`
  if (system.origin?.kind === 'codebase') return `Generated from the codebase ${system.origin.source}`
  if (system.meta?.templateId) return 'Created from a template'
  switch (system.input.mode) {
    case 'prompt': return 'Generated from a prompt'
    case 'url': return 'Generated from a website reference'
    case 'screenshot': return 'Generated from a screenshot'
    case 'brand': return 'Generated from brand colours'
    default: return 'Started from scratch'
  }
}

export function DesignSystemProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load)
  const timer = useRef<number | null>(null)
  const stateRef = useRef(state)
  useEffect(() => { stateRef.current = state }, [state])

  // Autosave: debounce writes so dragging a slider doesn't hammer localStorage
  useEffect(() => {
    if (state.saveState !== 'dirty') return
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const res = persist(stateRef.current)
      dispatch(res.ok ? { type: 'mark', saveState: 'saved', at: new Date().toISOString() } : { type: 'mark', saveState: 'error' })
    }, 600)
    return () => { if (timer.current) window.clearTimeout(timer.current) }
  }, [state.saveState, state.systems, state.activeId, state.versions])

  // Flush on tab close so the last edit is never lost
  useEffect(() => {
    const flush = () => { if (stateRef.current.saveState === 'dirty' || stateRef.current.saveState === 'error') persist(stateRef.current) }
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    return () => { window.removeEventListener('pagehide', flush); window.removeEventListener('beforeunload', flush) }
  }, [])

  useChangeTracking(state.systems)

  const active = state.systems.find((s) => s.id === state.activeId) ?? state.systems[0]
  const activeTheme = active.themes.find((t) => t.id === active.activeThemeId) ?? active.themes[0]

  // Events logged without an explicit system (downloads, audits) belong to the active one
  useEffect(() => { activityLog.setContext({ systemId: active.id, systemName: active.name }) }, [active.id, active.name])

  const updateActive = useCallback((updater: (ds: DesignSystem) => DesignSystem) => {
    dispatch({ type: 'update', id: stateRef.current.activeId, updater })
  }, [])

  const api = useMemo<StoreApi>(() => {
    const find = (id: string) => stateRef.current.systems.find((s) => s.id === id)
    const about = (s: DesignSystem) => ({ systemId: s.id, systemName: s.name })
    return {
      systems: state.systems,
      active,
      activeTheme,
      saveState: state.saveState,
      lastSavedAt: state.lastSavedAt,
      setActive: (id) => dispatch({ type: 'set-active', id }),
      addSystem: (system, activate, origin) => {
        dispatch({ type: 'add', system, activate })
        logActivity({ kind: 'project', title: `Created ${system.name}`, detail: origin ?? describeOrigin(system), href: '#/overview', ...about(system) })
      },
      updateActive,
      updateSystem: (id, updater) => dispatch({ type: 'update', id, updater }),
      replaceSystem: (system) => dispatch({ type: 'replace', system }),
      renameSystem: (id, name) => {
        const s = find(id)
        const next = name.trim()
        dispatch({ type: 'rename', id, name })
        if (s && next && next !== s.name) logActivity({ kind: 'project', title: `Renamed ${s.name} to ${next}`, href: '#/project', systemId: id, systemName: next })
      },
      duplicateSystem: (id) => {
        const s = find(id)
        const copyId = newId('ds')
        dispatch({ type: 'duplicate', id, copyId })
        if (s) logActivity({ kind: 'project', title: `Duplicated ${s.name}`, detail: `New project: ${s.name} copy`, href: '#/overview', systemId: copyId, systemName: `${s.name} copy` })
      },
      deleteSystem: (id) => {
        const s = find(id)
        dispatch({ type: 'delete', id })
        if (s) logActivity({ kind: 'project', title: `Deleted ${s.name}`, detail: 'The project and its version history were removed', ...about(s) })
      },
      createBlank: (name) => {
        const system = blankWithDefaults(name)
        dispatch({ type: 'add', system })
        logActivity({ kind: 'project', title: `Created ${system.name}`, detail: 'Started from scratch', href: '#/overview', ...about(system) })
      },
      setActiveTheme: (themeId) => updateActive((ds) => ({ ...ds, activeThemeId: themeId })),
      saveNow: () => {
        const res = persist(stateRef.current)
        dispatch(res.ok ? { type: 'mark', saveState: 'saved', at: new Date().toISOString() } : { type: 'mark', saveState: 'error' })
        return res.ok
      },
      setFavorite: (id, favorite) => dispatch({ type: 'meta', id, patch: { favorite } }),
      setStatus: (id, status) => dispatch({ type: 'meta', id, patch: { status } }),
      canArchive: (id) => stateRef.current.systems.some((s) => s.id !== id && !isArchived(s)),
      archiveSystem: (id) => {
        const s = find(id)
        if (!s || !stateRef.current.systems.some((x) => x.id !== id && !isArchived(x))) return
        dispatch({ type: 'archive', id })
        logActivity({ kind: 'project', title: `Archived ${s.name}`, href: '#/home', ...about(s) })
      },
      unarchiveSystem: (id) => {
        const s = find(id)
        dispatch({ type: 'meta', id, patch: { archivedAt: undefined } })
        if (s) logActivity({ kind: 'project', title: `Restored ${s.name} from the archive`, href: '#/home', ...about(s) })
      },
      versions: state.versions,
      versionsOf: (systemId) => state.versions.filter((v) => v.systemId === systemId).sort((a, b) => b.at.localeCompare(a.at)),
      saveVersion: (systemId, label) => {
        const s = find(systemId)
        const id = newId('ver')
        const finalLabel = label.trim() || `Version ${stateRef.current.versions.filter((v) => v.systemId === systemId).length + 1}`
        dispatch({ type: 'snapshot', systemId, label: finalLabel, id })
        if (s) logActivity({ kind: 'version', title: `Saved version “${finalLabel}”`, href: '#/systems', snapshotId: id, ...about(s) })
      },
      restoreVersion: (snapshotId) => {
        const snap = stateRef.current.versions.find((v) => v.id === snapshotId)
        if (!snap) return
        markNextChange('restore', `Restored version ${snap.label}`)
        dispatch({ type: 'restore', snapshotId })
        logActivity({ kind: 'version', title: `Restored version “${snap.label}”`, detail: 'The state before the rollback was kept as an automatic version', href: '#/systems', systemId: snap.systemId, systemName: find(snap.systemId)?.name ?? snap.system.name })
      },
      deleteVersion: (snapshotId) => {
        const snap = stateRef.current.versions.find((v) => v.id === snapshotId)
        dispatch({ type: 'delete-snapshot', snapshotId })
        if (snap) logActivity({ kind: 'version', title: `Deleted version “${snap.label}”`, href: '#/systems', systemId: snap.systemId, systemName: find(snap.systemId)?.name ?? snap.system.name })
      },
      importSystem: (system) => {
        dispatch({ type: 'add', system })
        dispatch({ type: 'snapshot', systemId: system.id, label: 'As imported', auto: true })
        logActivity({ kind: 'import', title: `Imported ${system.name}`, detail: 'Design system file', href: '#/overview', ...about(system) })
      },
    }
  }, [state.systems, state.versions, state.saveState, state.lastSavedAt, active, activeTheme, updateActive])

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>
}

export function useDesignSystem(): StoreApi {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useDesignSystem must be used inside DesignSystemProvider')
  return ctx
}
