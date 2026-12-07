import { BellRing, Image, LayoutGrid, Navigation, PanelsTopLeft, Rows3, Shapes, TextCursorInput, type LucideIcon } from 'lucide-react'
import type { CatalogCategory } from '../../../studio/catalog'

export const CATEGORY_ICON: Record<CatalogCategory | 'all', LucideIcon> = {
  all: LayoutGrid,
  navigation: Navigation,
  inputs: TextCursorInput,
  feedback: BellRing,
  'data-display': Rows3,
  layout: PanelsTopLeft,
  media: Image,
  others: Shapes,
}
