import type { ExpenseCategory, PaymentMethod } from '@/types'

export const CATEGORIES: { id: ExpenseCategory; label: string }[] = [
  { id: 'food', label: 'Food and Drinks' },
  { id: 'transport', label: 'Transportation' },
  { id: 'accommodation', label: 'Accommodation' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'entertainment', label: 'Entertainment' },
  { id: 'flights', label: 'Travel and Flights' },
  { id: 'connectivity', label: 'SIM Card and Internet' },
  { id: 'other', label: 'Other' },
]

export const PAYMENT_METHODS: { id: PaymentMethod; label: string }[] = [
  { id: 'cash', label: 'Cash' },
  { id: 'card', label: 'Card' },
  { id: 'bank_transfer', label: 'Bank transfer' },
  { id: 'other', label: 'Other' },
]

export function categoryLabel(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? 'Other'
}

export function paymentLabel(id: string): string {
  return PAYMENT_METHODS.find((p) => p.id === id)?.label ?? 'Other'
}
