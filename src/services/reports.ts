import type { CurrencyCode, Expense, ExpenseCategory, PaymentMethod, Trip } from '@/types'
import { dateKeyOf, daysInclusive, eachDay } from './dates'
import { roundTo, sumMoney } from './money'

export interface ExpenseFilter {
  from?: string
  to?: string
  categories?: ExpenseCategory[]
  paymentMethod?: PaymentMethod | ''
  currency?: CurrencyCode | ''
  search?: string
}

export function filterExpenses(list: Expense[], f: ExpenseFilter): Expense[] {
  const q = f.search?.trim().toLowerCase() ?? ''
  return list.filter((e) => {
    const day = dateKeyOf(e.dateTime)
    if (f.from && day < f.from) return false
    if (f.to && day > f.to) return false
    if (f.categories?.length && !f.categories.includes(e.category)) return false
    if (f.paymentMethod && e.paymentMethod !== f.paymentMethod) return false
    if (f.currency && e.currency !== f.currency) return false
    if (q && !`${e.description} ${e.notes}`.toLowerCase().includes(q)) return false
    return true
  })
}

export function sortByDateDesc(list: Expense[]): Expense[] {
  return [...list].sort((a, b) => b.dateTime.localeCompare(a.dateTime) || b.createdAt.localeCompare(a.createdAt))
}

/** Total of the stored converted amounts (the trip currency). */
export function totalConverted(list: Expense[], currency?: string): number {
  return sumMoney(
    list.map((e) => e.convertedAmount),
    currency,
  )
}

export interface CategoryTotal {
  category: ExpenseCategory
  total: number
  count: number
  share: number
}

export function categoryBreakdown(list: Expense[], currency?: string): CategoryTotal[] {
  const groups = new Map<ExpenseCategory, number[]>()
  for (const e of list) {
    const arr = groups.get(e.category) ?? []
    arr.push(e.convertedAmount)
    groups.set(e.category, arr)
  }
  const grand = totalConverted(list, currency)
  return [...groups.entries()]
    .map(([category, values]) => {
      const total = sumMoney(values, currency)
      return { category, total, count: values.length, share: grand > 0 ? total / grand : 0 }
    })
    .sort((a, b) => b.total - a.total)
}

export interface DayTotal {
  date: string
  total: number
  count: number
}

/** One entry per calendar day in the range, including days with no spending. */
export function dailyTotals(list: Expense[], start: string, end: string, currency?: string): DayTotal[] {
  const byDay = new Map<string, number[]>()
  for (const e of list) {
    const day = dateKeyOf(e.dateTime)
    const arr = byDay.get(day) ?? []
    arr.push(e.convertedAmount)
    byDay.set(day, arr)
  }
  return eachDay(start, end).map((date) => {
    const values = byDay.get(date) ?? []
    return { date, total: sumMoney(values, currency), count: values.length }
  })
}

export function cumulative(days: DayTotal[]): DayTotal[] {
  let running = 0
  return days.map((d) => {
    running = roundTo(running + d.total, 2)
    return { ...d, total: running }
  })
}

/** Range covering both the trip dates and any expense recorded outside them (e.g. flights booked early). */
export function reportRange(trip: Trip, list: Expense[]): { start: string; end: string } {
  let start = trip.startDate
  let end = trip.endDate
  for (const e of list) {
    const d = dateKeyOf(e.dateTime)
    if (d < start) start = d
    if (d > end) end = d
  }
  return { start, end }
}

export interface BudgetSummary {
  budget: number
  spent: number
  remaining: number
  utilization: number
  overBudget: boolean
  todaySpent: number
  daysTotal: number
  daysElapsed: number
  daysLeft: number
  dailyAverage: number
  /** Remaining budget spread over the remaining trip days (including today). */
  dailyAllowance: number | null
}

export function budgetSummary(trip: Trip, list: Expense[], today: string): BudgetSummary {
  const spent = totalConverted(list, trip.currency)
  const remaining = roundTo(trip.budget - spent, 2)
  const daysTotal = Math.max(1, daysInclusive(trip.startDate, trip.endDate))
  let daysElapsed = 0
  let daysLeft = daysTotal
  if (today > trip.endDate) {
    daysElapsed = daysTotal
    daysLeft = 0
  } else if (today >= trip.startDate) {
    daysElapsed = daysInclusive(trip.startDate, today)
    daysLeft = daysInclusive(today, trip.endDate)
  }
  const todaySpent = totalConverted(
    list.filter((e) => dateKeyOf(e.dateTime) === today),
    trip.currency,
  )
  return {
    budget: trip.budget,
    spent,
    remaining,
    utilization: trip.budget > 0 ? spent / trip.budget : 0,
    overBudget: spent > trip.budget,
    todaySpent,
    daysTotal,
    daysElapsed,
    daysLeft,
    dailyAverage: daysElapsed > 0 ? roundTo(spent / daysElapsed, 2) : 0,
    dailyAllowance: daysLeft > 0 && remaining > 0 ? roundTo(remaining / daysLeft, 2) : null,
  }
}

export interface GroupTotal<K extends string> {
  key: K
  original: number
  converted: number
  count: number
}

/** Totals by the currency the money was actually paid in. */
export function currencyMix(list: Expense[]): GroupTotal<CurrencyCode>[] {
  const map = new Map<CurrencyCode, Expense[]>()
  for (const e of list) map.set(e.currency, [...(map.get(e.currency) ?? []), e])
  return [...map.entries()]
    .map(([key, items]) => ({
      key,
      original: sumMoney(
        items.map((i) => i.amount),
        key,
      ),
      converted: totalConverted(items),
      count: items.length,
    }))
    .sort((a, b) => b.converted - a.converted)
}

export function paymentMix(list: Expense[]): GroupTotal<PaymentMethod>[] {
  const map = new Map<PaymentMethod, Expense[]>()
  for (const e of list) map.set(e.paymentMethod, [...(map.get(e.paymentMethod) ?? []), e])
  return [...map.entries()]
    .map(([key, items]) => ({ key, original: 0, converted: totalConverted(items), count: items.length }))
    .sort((a, b) => b.converted - a.converted)
}
