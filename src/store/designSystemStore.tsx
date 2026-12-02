import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import type { DesignSystem } from '../types/designSystem'
import { createBlankSystem, createExampleSystem } from '../engine/generator'
import { newId } from '../utils/id'

const STORAGE_KEY = 'dsg.systems.v1'
const ACTIVE_KEY = 'dsg.activeId.v1'

export type SaveState = 'saved' | 'dirty' | 'saving'

interface State {
  systems: DesignSystem[]
  activeId: string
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
      return { ...state, systems, activeId, saveState: 'dirty' }
    }
    case 'mark':
      return { ...state, saveState: action.saveState, lastSavedAt: action.at ?? state.lastSavedAt }
  }
}

function load(): State {
  let systems: DesignSystem[] = []
  let activeId = ''
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) systems = parsed.filter((s): s is DesignSystem => !!s && typeof s === 'object' && 'colors' in s && 'themes' in s)
    }
    activeId = localStorage.getItem(ACTIVE_KEY) ?? ''
  } catch {
    systems = []
  }
  if (systems.length === 0) systems = [createExampleSystem()]
  if (!systems.some((s) => s.id === activeId)) activeId = systems[0].id
  return { systems, activeId, saveState: 'saved', lastSavedAt: null }
}

function persist(state: State) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.systems))
  localStorage.setItem(ACTIVE_KEY, state.activeId)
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
  }, [state.saveState, state.systems, state.activeId])

  // Flush on tab close so the last edit is never lost
  useEffect(() => {
    const flush = () => { if (stateRef.current.saveState === 'dirty') persist(stateRef.current) }
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    return () => { window.removeEventListener('pagehide', flush); window.removeEventListener('beforeunload', flush) }
  }, [])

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
  }), [state.systems, state.saveState, state.lastSavedAt, active, activeTheme, updateActive])

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>
}

export function useDesignSystem(): StoreApi {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useDesignSystem must be used inside DesignSystemProvider')
  return ctx
}
