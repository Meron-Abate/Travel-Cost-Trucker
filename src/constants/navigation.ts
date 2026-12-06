import type { IconName } from '@/components/ui/icons'

export const NAV_ITEMS: { to: string; label: string; short: string; icon: IconName }[] = [
  { to: '/dashboard', label: 'Dashboard', short: 'Home', icon: 'dashboard' },
  { to: '/plans', label: 'Plans', short: 'Plans', icon: 'checklist' },
  { to: '/convert', label: 'Currency Converter', short: 'Convert', icon: 'convert' },
  { to: '/expenses', label: 'Expenses', short: 'Expenses', icon: 'receipt' },
  { to: '/reports', label: 'Reports', short: 'Reports', icon: 'chart' },
  { to: '/settings', label: 'Settings', short: 'Settings', icon: 'settings' },
]
