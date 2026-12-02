import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import type { DesignSystem } from '../types/designSystem'
import { createBlankSystem, createExampleSystem, migrateSystem } from '../engine/generator'
import { newId } from '../utils/id'
import { useChangeTracking } from './changeTracking'

const STORAGE_KEY = 'dsg.systems.v1'
const ACTIVE_KEY = 'dsg.activeId.v1'
const VERSIONS_KEY = 'dsg.versions.v1'
const MAX_VERSIONS = 25

export type SaveState = 'saved' | 'dirty' | 'saving'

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
  | { type: 'duplicate'; id: string }
  | { type: 'delete'; id: string }
  | { type: 'snapshot'; systemId: string; label: string; auto?: boolean }
  | { type: 'restore'; snapshotId: string }
  | { type: 'delete-snapshot'; snapshotId: string }
  | { type: 'mark'; saveState: SaveState; at?: string }

function touch(ds: DesignSystem): DesignSystem {
  return { ...ds, updatedAt: new Date().toISOString() }
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'set-active':
      return { ...state, activeId: action.id, saveState: 'dirty' }
    case 'add':
      return { ...state, systems: [action.system, ...state.systems], activeId: action.activate === false ? state.activeId : action.system.id, saveState: 'dirty' }
    case 'update':
      return { ...state, systems: state.systems.map((s) => (s.id === action.id ? touch(action.updater(s)) : s)), saveState: 'dirty' }
    case 'replace':
      return { ...state, systems: state.systems.map((s) => (s.id === action.system.id ? touch(action.system) : s)), saveState: 'dirty' }
    case 'rename':
      return { ...state, systems: state.systems.map((s) => (s.id === action.id ? touch({ ...s, name: action.name.trim() || s.name }) : s)), saveState: 'dirty' }
    case 'duplicate': {
      const src = state.systems.find((s) => s.id === action.id)
      if (!src) return state
      const copy: DesignSystem = { ...structuredClone(src), id: newId('ds'), name: `${src.name} copy`, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
      return { ...state, systems: [copy, ...state.systems], activeId: copy.id, saveState: 'dirty' }
    }
    case 'delete': {
      let systems = state.systems.filter((s) => s.id !== action.id)
      if (systems.length === 0) systems = [createExampleSystem()]
      const activeId = state.activeId === action.id ? systems[0].id : state.activeId
      return { ...state, systems, activeId, versions: state.versions.filter((v) => v.systemId !== action.id), saveState: 'dirty' }
    }
    case 'snapshot': {
      const src = state.systems.find((s) => s.id === action.systemId)
      if (!src) return state
      const snap: Snapshot = { id: newId('ver'), systemId: src.id, at: new Date().toISOString(), label: action.label.trim() || `Version ${state.versions.filter((v) => v.systemId === src.id).length + 1}`, auto: action.auto ?? false, system: structuredClone(src) }
      const own = state.versions.filter((v) => v.systemId === src.id)
      // Keep the newest MAX_VERSIONS per system; automatic snapshots go first
      const trimmed = own.length >= MAX_VERSIONS ? [...own].sort((a, b) => Number(b.auto) - Number(a.auto) || a.at.localeCompare(b.at)).slice(0, own.length - MAX_VERSIONS + 1).map((v) => v.id) : []
      return { ...state, versions: [...state.versions.filter((v) => !trimmed.includes(v.id)), snap], saveState: 'dirty' }
    }
    case 'restore': {
      const snap = state.versions.find((v) => v.id === action.snapshotId)
      if (!snap) return state
      const current = state.systems.find((s) => s.id === snap.systemId)
      const restored: DesignSystem = { ...structuredClone(snap.system), id: snap.systemId, updatedAt: new Date().toISOString() }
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
    const raw = localStorage.getItem(VERSIONS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((v): v is Snapshot => !!v && typeof v === 'object' && 'system' in v && 'systemId' in v).map((v) => ({ ...v, system: migrateSystem(v.system) }))
  } catch {
    return []
  }
}

function load(): State {
  let systems: DesignSystem[] = []
  let activeId = ''
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) systems = parsed.filter((s): s is DesignSystem => !!s && typeof s === 'object' && 'colors' in s && 'themes' in s).map(migrateSystem)
    }
    activeId = localStorage.getItem(ACTIVE_KEY) ?? ''
  } catch {
    systems = []
  }
  if (systems.length === 0) systems = [createExampleSystem()]
  if (!systems.some((s) => s.id === activeId)) activeId = systems[0].id
  return { systems, activeId, versions: loadVersions(), saveState: 'saved', lastSavedAt: null }
}

function persist(state: State) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.systems))
  localStorage.setItem(ACTIVE_KEY, state.activeId)
  try {
    localStorage.setItem(VERSIONS_KEY, JSON.stringify(state.versions))
  } catch {
    // Quota: drop the oldest automatic snapshots and retry once
    const slim = [...state.versions].sort((a, b) => Number(b.auto) - Number(a.auto) || a.at.localeCompare(b.at)).slice(Math.ceil(state.versions.length / 2))
    try { localStorage.setItem(VERSIONS_KEY, JSON.stringify(slim)) } catch { /* give up silently; systems themselves are saved */ }
  }
}

interface StoreApi {
  systems: DesignSystem[]
  active: DesignSystem
  activeTheme: DesignSystem['themes'][number]
  saveState: SaveState
  lastSavedAt: string | null
  setActive: (id: string) => void
  addSystem: (system: DesignSystem, activate?: boolean) => void
  updateActive: (updater: (ds: DesignSystem) => DesignSystem) => void
  replaceSystem: (system: DesignSystem) => void
  renameSystem: (id: string, name: string) => void
  duplicateSystem: (id: string) => void
  deleteSystem: (id: string) => void
  createBlank: (name?: string) => void
  setActiveTheme: (themeId: string) => void
  saveNow: () => void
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
      persist(stateRef.current)
      dispatch({ type: 'mark', saveState: 'saved', at: new Date().toISOString() })
    }, 600)
    return () => { if (timer.current) window.clearTimeout(timer.current) }
  }, [state.saveState, state.systems, state.activeId, state.versions])

  // Flush on tab close so the last edit is never lost
  useEffect(() => {
    const flush = () => { if (stateRef.current.saveState === 'dirty') persist(stateRef.current) }
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    return () => { window.removeEventListener('pagehide', flush); window.removeEventListener('beforeunload', flush) }
  }, [])

  useChangeTracking(state.systems)

  const active = state.systems.find((s) => s.id === state.activeId) ?? state.systems[0]
  const activeTheme = active.themes.find((t) => t.id === active.activeThemeId) ?? active.themes[0]

  const updateActive = useCallback((updater: (ds: DesignSystem) => DesignSystem) => {
    dispatch({ type: 'update', id: stateRef.current.activeId, updater })
  }, [])

  const api = useMemo<StoreApi>(() => ({
    systems: state.systems,
    active,
    activeTheme,
    saveState: state.saveState,
    lastSavedAt: state.lastSavedAt,
    setActive: (id) => dispatch({ type: 'set-active', id }),
    addSystem: (system, activate) => dispatch({ type: 'add', system, activate }),
    updateActive,
    replaceSystem: (system) => dispatch({ type: 'replace', system }),
    renameSystem: (id, name) => dispatch({ type: 'rename', id, name }),
    duplicateSystem: (id) => dispatch({ type: 'duplicate', id }),
    deleteSystem: (id) => dispatch({ type: 'delete', id }),
    createBlank: (name) => dispatch({ type: 'add', system: createBlankSystem(name) }),
    setActiveTheme: (themeId) => updateActive((ds) => ({ ...ds, activeThemeId: themeId })),
    saveNow: () => {
      persist(stateRef.current)
      dispatch({ type: 'mark', saveState: 'saved', at: new Date().toISOString() })
    },
    versions: state.versions,
    versionsOf: (systemId) => state.versions.filter((v) => v.systemId === systemId).sort((a, b) => b.at.localeCompare(a.at)),
    saveVersion: (systemId, label) => dispatch({ type: 'snapshot', systemId, label }),
    restoreVersion: (snapshotId) => dispatch({ type: 'restore', snapshotId }),
    deleteVersion: (snapshotId) => dispatch({ type: 'delete-snapshot', snapshotId }),
    importSystem: (system) => { dispatch({ type: 'add', system }); dispatch({ type: 'snapshot', systemId: system.id, label: 'As imported', auto: true }) },
  }), [state.systems, state.versions, state.saveState, state.lastSavedAt, active, activeTheme, updateActive])

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>
}

export function useDesignSystem(): StoreApi {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useDesignSystem must be used inside DesignSystemProvider')
  return ctx
}
