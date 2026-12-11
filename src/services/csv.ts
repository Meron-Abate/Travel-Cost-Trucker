import type { Expense, Trip } from '@/types'
import { categoryLabel, paymentLabel } from '@/constants/categories'

type Cell = string | number | boolean | null | undefined

function escapeCell(cell: Cell): string {
  if (cell === null || cell === undefined) return ''
  let s = String(cell)
  // Prevent spreadsheet formula injection from user-entered text.
  if (typeof cell === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(headers: string[], rows: Cell[][]): string {
  return [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\r\n')
}

export function expensesToCsv(expenses: Expense[]): string {
  const headers = [
    'Date',
    'Time',
    'Description',
    'Category',
    'Payment method',
    'Amount',
    'Currency',
    'Exchange rate',
    'Rate source',
    'Rate as of',
    'Converted amount',
    'Converted currency',
    'Notes',
    'Receipt photo',
    'Sample data',
  ]
  const rows = expenses.map((e) => [
    e.dateTime.slice(0, 10),
    e.dateTime.slice(11, 16),
    e.description,
    categoryLabel(e.category),
    paymentLabel(e.paymentMethod),
    e.amount.toFixed(2),
    e.currency,
    e.rate,
    e.ratePending ? 'pending (saved offline)' : e.rateSource,
    e.rateAsOf ?? '',
    e.convertedAmount.toFixed(2),
    e.convertedCurrency,
    e.notes,
    e.hasReceipt ? 'yes' : 'no',
    e.isSample ? 'yes' : 'no',
  ])
  return toCsv(headers, rows)
}

export function csvFileName(trip: Trip, suffix = 'expenses'): string {
  const slug = trip.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip'
  return `${slug}-${suffix}.csv`
}

export function downloadText(filename: string, content: string, mime = 'text/csv;charset=utf-8'): void {
  // BOM so Excel opens UTF-8 correctly.
  const blob = new Blob(['﻿', content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
