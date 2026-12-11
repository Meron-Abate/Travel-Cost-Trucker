import { describe, expect, it } from 'vitest'
import { coachTips, newWarnings, tidyUp, type CoachInput } from '@/services/coach'
import type { Expense, ExpenseCategory, PlanItem, Trip } from '@/types'

// A 10-day trip (1–10 Dec), 10,000 ETB budget; today is day 5, so 6 days are left including today.
const trip: Trip = {
  id: 't',
  name: 'Dubai',
  destination: 'Dubai',
  startDate: '2026-12-01',
  endDate: '2026-12-10',
  budget: 10_000,
  currency: 'ETB',
  localCurrency: 'AED',
  status: 'auto',
  isSample: false,
  createdAt: '',
  updatedAt: '',
}
const TODAY = '2026-12-05'

let n = 0
function exp(day: string, amount: number, category: ExpenseCategory = 'food'): Expense {
  return {
    id: `e${++n}`,
    tripId: 't',
    description: 'x',
    amount,
    currency: 'ETB',
    category,
    dateTime: `${day}T12:00`,
    paymentMethod: 'cash',
    rate: 1,
    rateSource: 'same',
    rateAsOf: null,
    convertedAmount: amount,
    convertedCurrency: 'ETB',
    notes: '',
    isSample: false,
    createdAt: '',
    updatedAt: '',
  }
}
function plan(title: string, estimate: number | null, extra: Partial<PlanItem> = {}): PlanItem {
  return {
    id: title,
    tripId: 't',
    title,
    kind: 'visit',
    priority: 'should',
    done: false,
    doneAt: null,
    estimate,
    estimateCurrency: estimate === null ? null : 'AED',
    plannedDate: null,
    notes: '',
    isSample: false,
    createdAt: '',
    updatedAt: '',
    ...extra,
  }
}
const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']
/** 1 AED = 40 ETB */
const base = (over: Partial<CoachInput> = {}): CoachInput => ({
  trip,
  expenses: [],
  plans: [],
  today: TODAY,
  toHome: (amount, currency) => (currency === 'AED' ? amount * 40 : currency === 'ETB' ? amount : null),
  homeToLocal: 1 / 40,
  ...over,
})
const ids = (input: CoachInput) => coachTips(input).map((t) => t.id)

describe('budget coach', () => {
  it('says all is well when spending is under pace, with the daily limit in both currencies', () => {
    const tips = coachTips(base({ expenses: days.map((d) => exp(d, 500)) }))
    expect(tips[0]!.id).toBe('pace-ok')
    expect(tips[0]!.tone).toBe('good')
    // 2,500 spent; 500/day × 5 more days → 5,000 projected; limit = (10,000 − 2,000) / 6 = 1,333.33
    expect(tips[0]!.body).toContain('ETB 5,000')
    expect(tips[0]!.body).toContain('ETB 1,333 (≈ AED 33.33)')
    // 5,000 projected of 10,000 → half the budget left
    expect(tips[0]!.margin).toBeCloseTo(0.5)
  })

  it('warns when the pace leads over budget, with a daily limit and a new budget to suggest', () => {
    const tips = coachTips(base({ expenses: days.map((d) => exp(d, 1500)) }))
    const pace = tips.find((t) => t.id === 'pace-over')!
    // 7,500 spent, 1,500/day × 5 more days → 15,000 projected → 5,000 over
    expect(pace.tone).toBe('alert')
    expect(pace.body).toContain('ETB 15,000')
    expect(pace.body).toContain('ETB 5,000 more than your budget')
    // limit = (10,000 − 6,000) / 6 = 666.67
    expect(pace.body).toContain('ETB 667 (≈ AED 16.67)')
    expect(pace.action).toBe('raise-budget')
    expect(pace.suggestedBudget).toBe(15_800) // 15,000 × 1.05 = 15,750 → tidy 15,800
    expect(pace.margin).toBeCloseTo(-0.5) // 15,000 needed of 10,000
  })

  it('ignores flights and hotel when working out the daily pace', () => {
    const expenses = [exp('2026-12-01', 6000, 'flights'), ...days.map((d) => exp(d, 300))]
    const tips = coachTips(base({ expenses }))
    expect(tips[0]!.id).toBe('pace-ok')
    expect(tips[0]!.body).toContain('ETB 300 a day')
  })

  it('does not lecture about a category when it is the only one and the budget is fine', () => {
    expect(ids(base({ expenses: days.map((d) => exp(d, 500)) }))).not.toContain('cat-food')
  })

  it('does not project one big purchase onto every remaining day', () => {
    // 400/day plus a 2,500 bracelet today: spent 4,500, pace stays 400 → 6,500 projected, on budget.
    const expenses = [...days.map((d) => exp(d, 400)), exp(TODAY, 2500, 'shopping')]
    const tips = coachTips(base({ expenses }))
    expect(tips[0]!.id).toBe('pace-ok')
    expect(tips[0]!.body).toContain('ETB 400 a day')
    expect(tips[0]!.body).toContain('ETB 6,500')
    // …but today's limit is still exceeded, so the traveller is told.
    expect(tips.map((t) => t.id)).toContain('today-over')
  })

  it('gives the same forecast after the budget is raised (no feedback loop)', () => {
    const expenses = [...days.map((d) => exp(d, 400)), exp(TODAY, 2500, 'shopping')]
    const before = coachTips(base({ expenses }))[0]!.body
    const after = coachTips(base({ expenses, trip: { ...trip, budget: 50_000 } }))[0]!.body
    const forecast = (b: string) => b.match(/finish around (ETB \d[\d,]*\d)/)?.[1]
    expect(forecast(before)).toBe('ETB 6,500')
    expect(forecast(after)).toBe(forecast(before))
  })

  it('flags when today is above the daily limit', () => {
    const expenses = [...days.slice(0, 4).map((d) => exp(d, 500)), exp(TODAY, 2500)]
    expect(ids(base({ expenses }))).toContain('today-over')
  })

  it('says how much over budget and suggests a new budget', () => {
    const tips = coachTips(base({ expenses: [exp('2026-12-01', 11_000, 'shopping')] }))
    expect(tips[0]!.id).toBe('over-budget')
    expect(tips[0]!.title).toBe("You're ETB 1,000 over budget")
    expect(tips[0]!.suggestedBudget).toBeGreaterThan(11_000)
  })

  it('points at the category that dominates, with a saving idea', () => {
    const expenses = days.flatMap((d) => [exp(d, 1200, 'transport'), exp(d, 200)])
    const cat = coachTips(base({ expenses })).find((t) => t.id === 'cat-transport')!
    expect(cat.title).toBe('Transportation is 86% of your daily spending')
    expect(cat.body).toContain('metro')
    // 20% of 1,200/day × 5 more days = 1,200
    expect(cat.body).toContain('ETB 1,200 over the next 5 days')
  })

  it('keeps money aside for open plans and reminds about tomorrow', () => {
    const plans = [plan('Museum', 15, { plannedDate: '2026-12-06' }), plan('Desert safari', 25), plan('Done', 99, { done: true })]
    const tips = coachTips(base({ expenses: days.map((d) => exp(d, 500)), plans }))
    const keep = tips.find((t) => t.id === 'plans-fit')!
    expect(keep.title).toBe('Keep ETB 1,600 aside for your 2 plans')
    const soon = tips.find((t) => t.id === 'soon-Museum')!
    expect(soon.title).toBe('Tomorrow: Museum')
    expect(soon.body).toContain('ETB 600 (≈ AED 15.00)')
  })

  it('suggests skipping nice-to-have plans when plans do not fit', () => {
    const plans = [plan('Burj', 50, { priority: 'must' }), plan('Helicopter', 100, { priority: 'nice' })]
    const tips = coachTips(base({ expenses: days.map((d) => exp(d, 900)), plans }))
    const short = tips.find((t) => t.id === 'plans-short')!
    expect(short.tone).toBe('warn')
    expect(short.body).toContain('Helicopter')
    expect(short.body).toContain('ETB 4,000')
  })

  it("warns about side purchases while today's plan is still open", () => {
    const plans = [plan('PC', 25, { plannedDate: TODAY, kind: 'buy' })]
    const expenses = [...days.slice(0, 4).map((d) => exp(d, 300)), exp(TODAY, 70)]
    const tip = coachTips(base({ expenses, plans })).find((t) => t.id === 'today-unplanned')!
    expect(tip.title).toBe('ETB 70.00 spent today on things not on your plan')
    expect(tip.body).toContain('PC (ETB 1,000 (≈ AED 25.00) set aside)')
    // Once the planned item is bought, side purchases are no longer flagged.
    const bought = { ...exp(TODAY, 1000), planId: 'PC' }
    expect(ids(base({ expenses: [...expenses, bought], plans: [{ ...plans[0]!, done: true }] }))).not.toContain('today-unplanned')
  })

  it('does not count the planned purchase itself as unplanned', () => {
    const plans = [plan('PC', 25, { plannedDate: TODAY }), plan('Perfume', 10, { plannedDate: TODAY })]
    const expenses = [{ ...exp(TODAY, 1000), planId: 'PC' }]
    expect(ids(base({ expenses, plans: [{ ...plans[0]!, done: true }, plans[1]!] }))).not.toContain('today-unplanned')
  })

  it('asks for costs on plans without an estimate', () => {
    expect(ids(base({ expenses: [exp(TODAY, 100)], plans: [plan('Dates box', null)] }))).toContain('plans-unpriced')
  })

  it('gives a daily budget before the trip, after what is already booked', () => {
    const tips = coachTips(base({ today: '2026-11-25', expenses: [exp('2026-11-20', 3000, 'flights')] }))
    expect(tips[0]!.id).toBe('pre-daily')
    expect(tips[0]!.title).toContain('ETB 700') // (10,000 − 3,000) / 10 days
  })

  it('sums up a finished trip', () => {
    expect(ids(base({ today: '2026-12-20', expenses: [exp('2026-12-02', 9000)] }))).toEqual(['done-under'])
  })

  it('reports only warnings that are new after an expense', () => {
    const before = coachTips(base({ expenses: days.slice(0, 4).map((d) => exp(d, 500)) }))
    const after = coachTips(base({ expenses: [...days.slice(0, 4).map((d) => exp(d, 500)), exp(TODAY, 2500)] }))
    expect(newWarnings(before, after).map((t) => t.id)).toContain('today-over')
    expect(newWarnings(after, after)).toEqual([])
  })

  it('rounds suggested budgets to tidy numbers', () => {
    expect(tidyUp(1234)).toBe(1240)
    expect(tidyUp(14_175)).toBe(14_200)
    expect(tidyUp(123_456)).toBe(124_000)
  })
})
