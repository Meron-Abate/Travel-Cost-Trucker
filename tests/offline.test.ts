import { describe, expect, it } from 'vitest'
import { buildExpense, settlePendingExpense, validateExpenseInput } from '@/services/expenses'
import { totalConverted } from '@/services/reports'
import type { ExpenseInput, OnlineRateSnapshot } from '@/types'

const live: OnlineRateSnapshot = {
  id: 'latest',
  base: 'USD',
  rates: { USD: 1, AED: 3.6725, ETB: 150 },
  provider: 'test',
  providerUpdatedAt: '2026-12-11T00:00:00.000Z',
  fetchedAt: '2026-12-11T08:00:00.000Z',
}

const base: ExpenseInput = {
  tripId: 't1',
  description: 'Taxi',
  amount: 36.725,
  currency: 'AED',
  category: 'transport',
  dateTime: '2026-12-10T21:15',
  paymentMethod: 'cash',
  rate: 0,
  rateSource: 'online',
  rateAsOf: null,
  convertedCurrency: 'ETB',
  notes: '',
  isSample: false,
}

describe('offline expenses waiting for a rate', () => {
  it('can be saved without any rate when marked pending', () => {
    expect(validateExpenseInput(base).errors.rate).toBeDefined()
    const pending = { ...base, ratePending: true }
    expect(validateExpenseInput(pending).ok).toBe(true)
    const e = buildExpense(pending)
    expect(e.ratePending).toBe(true)
    expect(e.rate).toBe(0)
    expect(e.convertedAmount).toBe(0)
  })

  it('keeps a provisional amount when a saved (cached) rate was available', () => {
    const e = buildExpense({ ...base, amount: 100, rate: 40, ratePending: true })
    expect(e.convertedAmount).toBe(4000)
    expect(e.ratePending).toBe(true)
  })

  it('is re-converted with the live online rate once back online', () => {
    const e = buildExpense({ ...base, amount: 100, rate: 40, ratePending: true })
    const settled = settlePendingExpense(e, live)!
    expect(settled.id).toBe(e.id)
    expect(settled.createdAt).toBe(e.createdAt)
    expect(settled.ratePending).toBe(false)
    expect(settled.rateSource).toBe('online')
    expect(settled.rateAsOf).toBe(live.providerUpdatedAt)
    // 1 AED = 150 / 3.6725 ETB
    expect(settled.rate).toBeCloseTo(40.84411164, 6)
    expect(settled.convertedAmount).toBe(4084.41)
    expect(totalConverted([settled], 'ETB')).toBe(4084.41)
  })

  it('leaves final expenses and unknown currencies alone', () => {
    const final = buildExpense({ ...base, rate: 40 })
    expect(final.ratePending).toBe(false)
    expect(settlePendingExpense(final, live)).toBeNull()
    const unknown = buildExpense({ ...base, currency: 'GBP', ratePending: true })
    expect(settlePendingExpense(unknown, live)).toBeNull()
  })

  it('never marks a same-currency expense as pending', () => {
    const e = buildExpense({ ...base, currency: 'ETB', rate: 1, ratePending: true })
    expect(e.ratePending).toBe(false)
    expect(e.rateSource).toBe('same')
  })
})
