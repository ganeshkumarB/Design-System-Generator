import { AlertTriangle, ArrowLeft, ArrowRight, Bell, Calendar, Check, ChevronDown, ChevronRight, CircleCheck, CircleX, Download, ExternalLink, Heart, Image, Info, Mail, Menu, MoreHorizontal, Pencil, Plus, Search, Settings, ShoppingCart, Star, Trash2, TrendingDown, TrendingUp, Upload, User, X, type LucideIcon } from 'lucide-react'
import type { IconName } from '../types/component.types'

export const ICONS: Record<IconName, LucideIcon> = {
  plus: Plus, 'arrow-right': ArrowRight, 'arrow-left': ArrowLeft, check: Check, x: X, search: Search, settings: Settings, trash: Trash2, edit: Pencil, download: Download, upload: Upload,
  'chevron-down': ChevronDown, 'chevron-right': ChevronRight, star: Star, heart: Heart, user: User, mail: Mail, bell: Bell, calendar: Calendar, info: Info, 'alert-triangle': AlertTriangle,
  'circle-check': CircleCheck, 'circle-x': CircleX, 'trending-up': TrendingUp, 'trending-down': TrendingDown, 'more-horizontal': MoreHorizontal, 'external-link': ExternalLink, image: Image, 'shopping-cart': ShoppingCart, menu: Menu,
}
