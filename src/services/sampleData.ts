import type { CurrencyCode, Expense, ExpenseCategory, PaymentMethod, PlanItem, PlanKind, PlanPriority, Trip } from '@/types'
import { addDays, toDateKey } from './dates'
import { buildExpense } from './expenses'
import { buildPlan } from './plans'
import { createId } from './id'

/**
 * Development/preview data. Every record is flagged `isSample: true`, shown with a
 * "Sample" badge, and can be removed in one step from Settings.
 */
const SAMPLE_RATES_TO_USD: Record<CurrencyCode, number> = {
  USD: 1,
  AED: 0.2723,
  ETB: 0.00702,
  EUR: 1.08,
  SAR: 0.2666,
  GBP: 1.27,
}

type Row = [dayOffset: number, time: string, description: string, amount: number, currency: CurrencyCode, category: ExpenseCategory, payment: PaymentMethod]

const ROWS: Row[] = [
  [-21, '10:15', 'Return flight ADD–DXB', 61500, 'ETB', 'flights', 'bank_transfer'],
  [-14, '19:40', 'Hotel deposit, 7 nights', 1650, 'AED', 'accommodation', 'card'],
  [0, '07:55', 'Airport taxi to hotel', 85, 'AED', 'transport', 'cash'],
  [0, '09:10', 'Tourist eSIM, 20 GB', 29, 'USD', 'connectivity', 'card'],
  [0, '13:30', 'Lunch at Al Ustad', 64, 'AED', 'food', 'cash'],
  [1, '10:00', 'Metro Nol card top-up', 50, 'AED', 'transport', 'cash'],
  [1, '16:20', 'Burj Khalifa, level 124', 179, 'AED', 'entertainment', 'card'],
  [1, '20:45', 'Dinner, Dubai Mall', 212, 'AED', 'food', 'card'],
  [2, '11:30', 'Gold Souk bracelet', 980, 'AED', 'shopping', 'cash'],
  [2, '14:05', 'Abra crossing & coffee', 23, 'AED', 'food', 'cash'],
  [2, '18:00', 'Desert safari', 250, 'AED', 'entertainment', 'card'],
  [3, '09:15', 'Breakfast', 48, 'AED', 'food', 'cash'],
  [3, '12:40', 'Perfume, Deira', 160, 'SAR', 'shopping', 'cash'],
]

export function buildSampleTrip(today = toDateKey()): { trip: Trip; expenses: Expense[]; plans: PlanItem[] } {
  const start = addDays(today, -3)
  const now = new Date().toISOString()
  const trip: Trip = {
    id: createId(),
    name: 'Dubai getaway (sample)',
    destination: 'Dubai, UAE',
    startDate: start,
    endDate: addDays(start, 7),
    budget: 360000,
    currency: 'ETB',
    localCurrency: 'AED',
    status: 'auto',
    isSample: true,
    createdAt: now,
    updatedAt: now,
  }
  const expenses = ROWS.map(([offset, time, description, amount, currency, category, paymentMethod], i) =>
    buildExpense({
      tripId: trip.id,
      description,
      amount,
      currency,
      category,
      dateTime: `${addDays(start, offset)}T${time}`,
      paymentMethod,
      rate: SAMPLE_RATES_TO_USD[currency] / SAMPLE_RATES_TO_USD[trip.currency],
      rateSource: currency === trip.currency ? 'same' : i % 3 === 0 ? 'custom' : 'online',
      rateAsOf: now,
      convertedCurrency: trip.currency,
      notes: '',
      isSample: true,
    }),
  )
  const plans = PLAN_ROWS.map(([title, kind, priority, estimate, done, dayOffset]) => ({
    ...buildPlan({
      tripId: trip.id,
      title,
      kind,
      priority,
      estimate,
      estimateCurrency: estimate !== null ? ('AED' as const) : null,
      plannedDate: dayOffset !== null ? addDays(start, dayOffset) : null,
      notes: '',
      isSample: true,
    }),
    done,
    doneAt: done ? now : null,
  }))
  return { trip, expenses, plans }
}

const PLAN_ROWS: [string, PlanKind, PlanPriority, number | null, boolean, number | null][] = [
  ['Burj Khalifa at sunset', 'visit', 'must', 179, true, 1],
  ['Desert safari', 'visit', 'must', 250, true, 2],
  ['Dubai Frame', 'visit', 'should', 50, false, 4],
  ['Museum of the Future', 'visit', 'should', 149, false, 5],
  ['Al Fahidi old town walk', 'visit', 'nice', null, false, null],
  ['Gold bracelet for Mum', 'buy', 'must', 1000, true, null],
  ['Dates & sweets box', 'buy', 'must', 120, false, 6],
  ['Oud perfume', 'buy', 'should', 300, false, null],
  ['Sneakers, Dubai Mall', 'buy', 'nice', 450, false, null],
]
