/**
 * Product mark: a token grid with one accent cell. One accent among neutral
 * cells is what a design system is, and it stays legible at 16px for the favicon.
 */
export function BrandMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden focusable="false">
      <rect width="32" height="32" rx="9" fill="#0f172a" />
      <rect x="8" y="8" width="7" height="7" rx="2" fill="#ffffff" />
      <rect x="17" y="8" width="7" height="7" rx="2" fill="#ffffff" opacity="0.45" />
      <rect x="8" y="17" width="7" height="7" rx="2" fill="#ffffff" opacity="0.45" />
      <rect x="17" y="17" width="7" height="7" rx="2" fill="#a78bfa" />
    </svg>
  )
}
