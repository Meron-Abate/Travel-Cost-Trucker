import { describe, expect, it } from 'vitest'
import { convertAmount, findCustomRate, onlineCrossRate, resolveRate, resolveTripRate } from '@/services/conversion'
import { parseAmount, roundTo, sumMoney } from '@/services/money'
import { buildExpense, validateExpenseInput } from '@/services/expenses'
import { budgetSummary, categoryBreakdown, cumulative, dailyTotals, filterExpenses } from '@/services/reports'
import { deriveTripStatus, eachDay } from '@/services/dates'
import { toCsv } from '@/services/csv'
import type { CustomRate, Expense, ExpenseInput, OnlineRateSnapshot, Trip } from '@/types'

const snapshot: OnlineRateSnapshot = {
  id: 'latest',
  base: 'USD',
  rates: { USD: 1, AED: 3.6725, ETB: 143.5, EUR: 0.92, SAR: 3.75, GBP: 0.79 },
  provider: 'test',
  providerUpdatedAt: '2026-12-06T00:00:00.000Z',
  fetchedAt: '2026-12-06T08:00:00.000Z',
}

const custom: CustomRate[] = [
  { id: 'USD-ETB', from: 'USD', to: 'ETB', rate: 155, createdAt: '', updatedAt: '2026-12-05T10:00:00.000Z' },
]

describe('money', () => {
  it('rounds half away from zero without float artefacts', () => {
    expect(roundTo(1.005)).toBe(1.01)
    expect(roundTo(2.675)).toBe(2.68)
    expect(roundTo(-1.005)).toBe(-1.01)
    expect(roundTo(0.1 + 0.2)).toBe(0.3)
  })
  it('sums money exactly', () => {
    expect(sumMoney([0.1, 0.2, 0.3])).toBe(0.6)
    expect(sumMoney(Array(10).fill(0.1))).toBe(1)
  })
  it('parses user amounts', () => {
    expect(parseAmount('1,234.50')).toBe(1234.5)
    expect(parseAmount(' 12 ')).toBe(12)
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('-5')).toBeNull()
    expect(parseAmount('')).toBeNull()
  })
})

describe('conversion', () => {
  it('computes cross rates through the base currency', () => {
    expect(onlineCrossRate(snapshot, 'AED', 'ETB')).toBeCloseTo(143.5 / 3.6725, 8)
    expect(onlineCrossRate(snapshot, 'USD', 'AED')).toBe(3.6725)
    expect(onlineCrossRate(snapshot, 'AED', 'AED')).toBe(1)
    expect(onlineCrossRate(null, 'AED', 'ETB')).toBeNull()
  })
  it('prefers a direct custom rate and derives the reverse pair', () => {
    expect(findCustomRate(custom, 'USD', 'ETB')?.rate).toBe(155)
    const rev = findCustomRate(custom, 'ETB', 'USD')
    expect(rev?.inverted).toBe(true)
    expect(rev?.rate).toBeCloseTo(1 / 155, 12)
    expect(findCustomRate(custom, 'AED', 'ETB')).toBeNull()
  })
  it('keeps online and custom sources independent', () => {
    expect(resolveRate('online', 'USD', 'ETB', snapshot, custom)?.rate).toBe(143.5)
    expect(resolveRate('custom', 'USD', 'ETB', snapshot, custom)?.rate).toBe(155)
    expect(resolveRate('custom', 'AED', 'ETB', snapshot, custom)).toBeNull()
    expect(resolveRate('online', 'GBP', 'GBP', null, [])?.source).toBe('same')
  })
  it('uses your own trip rate over the online estimate, in either direction', () => {
    // No custom rate yet: online estimate (ETB → AED).
    const est = resolveTripRate('ETB', 'AED', snapshot, [])
    expect(est?.source).toBe('online')
    expect(est?.rate).toBeCloseTo(3.6725 / 143.5, 10)
    // Rate entered the way exchange offices quote it: 1 AED = 40 ETB.
    const mine: CustomRate[] = [{ id: 'AED-ETB', from: 'AED', to: 'ETB', rate: 40, createdAt: '', updatedAt: '' }]
    const own = resolveTripRate('ETB', 'AED', snapshot, mine)
    expect(own?.source).toBe('custom')
    expect(convertAmount(360000, own!.rate, 'AED')).toBe(9000)
  })
  it('converts and rounds to the target minor unit', () => {
    expect(convertAmount(100, 3.6725, 'AED')).toBe(367.25)
    expect(convertAmount(64, 0.2722940776, 'USD')).toBe(17.43)
  })
})

describe('expenses', () => {
  const input: ExpenseInput = {
    tripId: 't1',
    description: ' Taxi ',
    amount: 85,
    currency: 'AED',
    category: 'transport',
    dateTime: '2026-12-06T08:00',
    paymentMethod: 'cash',
    rate: 0.2723,
    rateSource: 'online',
    rateAsOf: null,
    convertedCurrency: 'USD',
    notes: '',
    isSample: false,
  }

  it('stores the rate and converted amount captured at save time', () => {
    const e = buildExpense(input)
    expect(e.convertedAmount).toBe(23.15)
    expect(e.rate).toBe(0.2723)
    expect(e.description).toBe('Taxi')
  })
  it('does not change a stored expense when the rate it was built from changes', () => {
    const e = buildExpense(input)
    const ratesLater = { ...snapshot, rates: { ...snapshot.rates, AED: 4 } }
    expect(onlineCrossRate(ratesLater, 'AED', 'USD')).toBe(0.25)
    expect(e.convertedAmount).toBe(23.15)
  })
  it('recomputes from its own rate when edited', () => {
    const e = buildExpense(input)
    const edited = buildExpense({ ...input, amount: 100, rate: e.rate }, e)
    expect(edited.id).toBe(e.id)
    expect(edited.createdAt).toBe(e.createdAt)
    expect(edited.convertedAmount).toBe(27.23)
  })
  it('forces rate 1 for same-currency expenses', () => {
    const e = buildExpense({ ...input, currency: 'USD', rate: 1 })
    expect(e.rateSource).toBe('same')
    expect(e.convertedAmount).toBe(85)
  })
  it('validates input', () => {
    expect(validateExpenseInput({ ...input, amount: 0 }).errors.amount).toBeTruthy()
    expect(validateExpenseInput({ ...input, rate: 0 }).errors.rate).toBeTruthy()
    expect(validateExpenseInput(input).ok).toBe(true)
  })
})

describe('reports', () => {
  const trip: Trip = {
    id: 't1',
    name: 'Dubai',
    destination: 'Dubai',
    startDate: '2026-12-04',
    endDate: '2026-12-10',
    budget: 1000,
    currency: 'USD',
    localCurrency: 'AED',
    status: 'auto',
    isSample: false,
    createdAt: '',
    updatedAt: '',
  }
  const mk = (day: string, converted: number, category: Expense['category']): Expense => ({
    ...buildExpense({
      tripId: 't1',
      description: 'x',
      amount: converted,
      currency: 'USD',
      category,
      dateTime: `${day}T12:00`,
      paymentMethod: 'card',
      rate: 1,
      rateSource: 'same',
      rateAsOf: null,
      convertedCurrency: 'USD',
      notes: '',
      isSample: false,
    }),
  })
  const list = [mk('2026-12-04', 100.1, 'food'), mk('2026-12-04', 50.2, 'transport'), mk('2026-12-06', 200.3, 'food')]

  it('summarises the budget', () => {
    const s = budgetSummary(trip, list, '2026-12-06')
    expect(s.spent).toBe(350.6)
    expect(s.remaining).toBe(649.4)
    expect(s.todaySpent).toBe(200.3)
    expect(s.daysTotal).toBe(7)
    expect(s.daysElapsed).toBe(3)
    expect(s.daysLeft).toBe(5)
    expect(s.dailyAllowance).toBe(129.88)
  })
  it('groups by category and day', () => {
    const cats = categoryBreakdown(list, 'USD')
    expect(cats[0]).toMatchObject({ category: 'food', total: 300.4, count: 2 })
    const days = dailyTotals(list, '2026-12-04', '2026-12-06', 'USD')
    expect(days.map((d) => d.total)).toEqual([150.3, 0, 200.3])
    expect(cumulative(days).map((d) => d.total)).toEqual([150.3, 150.3, 350.6])
  })
  it('filters by date and category', () => {
    expect(filterExpenses(list, { from: '2026-12-05' })).toHaveLength(1)
    expect(filterExpenses(list, { categories: ['transport'] })).toHaveLength(1)
  })
})

describe('dates & csv', () => {
  it('derives trip status from dates', () => {
    expect(deriveTripStatus('2026-12-04', '2026-12-10', '2026-12-01')).toBe('upcoming')
    expect(deriveTripStatus('2026-12-04', '2026-12-10', '2026-12-10')).toBe('active')
    expect(deriveTripStatus('2026-12-04', '2026-12-10', '2026-12-11')).toBe('completed')
  })
  it('walks across month boundaries', () => {
    expect(eachDay('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  })
  it('escapes CSV cells and neutralises formulas', () => {
    expect(toCsv(['a'], [['He said "hi", ok'], ['=SUM(A1)'], [-5]])).toBe('a\r\n"He said ""hi"", ok"\r\n\'=SUM(A1)\r\n-5')
  })
})
