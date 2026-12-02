import type { RouteId } from '../../hooks/useHashRoute'
import ComponentBuilderPage from './ComponentBuilderPage'

/** Same editor, opened on the tree panel with a composition template as the starting point */
export default function CompositionBuilderPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  return <ComponentBuilderPage onNavigate={onNavigate} composition />
}
