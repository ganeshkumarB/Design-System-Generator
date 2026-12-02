import { cx } from '../../utils/format'

/** Small colour chip with a checkerboard beneath so transparent values read correctly */
export function ColorSwatch({ color, size = 16, className, rounded = 4, title }: { color: string; size?: number; className?: string; rounded?: number; title?: string }) {
  return (
    <span
      title={title}
      aria-hidden
      className={cx('inline-block shrink-0 border border-black/10', className)}
      style={{
        width: size,
        height: size,
        borderRadius: rounded,
        background: `linear-gradient(${color}, ${color}), repeating-conic-gradient(#e2e8f0 0% 25%, #fff 0% 50%) 0 0 / 8px 8px`,
      }}
    />
  )
}

export function ColorInput({ value, onChange, id, label, className, size = 'md' }: { value: string; onChange: (hex: string) => void; id?: string; label?: string; className?: string; size?: 'sm' | 'md' }) {
  return (
    <label className={cx('relative inline-flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-control border border-line shadow-xs', size === 'sm' ? 'h-8 w-8' : 'h-9 w-9', className)} title={label}>
      <input
        id={id}
        type="color"
        value={value}
        aria-label={label ?? 'Pick colour'}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-[-8px] h-[calc(100%+16px)] w-[calc(100%+16px)] cursor-pointer appearance-none border-0 bg-transparent p-0"
      />
    </label>
  )
}
