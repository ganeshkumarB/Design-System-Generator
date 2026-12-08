import { BellRing, Image, LayoutGrid, MousePointerClick, Navigation, PanelsTopLeft, Rows3, TextCursorInput, Type, type LucideIcon } from 'lucide-react'
import type { CatalogCategory } from '../../../studio/catalog'

export const CATEGORY_ICON: Record<CatalogCategory | 'all', LucideIcon> = {
  all: LayoutGrid,
  actions: MousePointerClick,
  navigation: Navigation,
  inputs: TextCursorInput,
  feedback: BellRing,
  'data-display': Rows3,
  layout: PanelsTopLeft,
  media: Image,
  typography: Type,
}
