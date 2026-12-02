import { Moon, Sun } from 'lucide-react'
import { SegmentedControl } from '../common'
import { useDesignSystem } from '../../store/designSystemStore'

/** Switches the system's active theme so every preview on the page follows */
export function ThemeToggle({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const { active, setActiveTheme } = useDesignSystem()
  if (active.themes.length < 2) return <span className="text-[12px] text-ink-3">{active.themes[0]?.name} only</span>
  return (
    <SegmentedControl
      ariaLabel="Preview theme"
      size={size}
      value={active.activeThemeId}
      onChange={setActiveTheme}
      options={active.themes.map((t) => ({ value: t.id, label: <><span aria-hidden>{t.mode === 'dark' ? <Moon size={12} /> : <Sun size={12} />}</span>{t.name}</>, title: `${t.name} theme` }))}
    />
  )
}
