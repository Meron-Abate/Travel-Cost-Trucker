import { describe, expect, it } from 'vitest'
import { buildPlan, openEstimates, planProgress, sortPlans } from '@/services/plans'
import type { PlanInput, PlanItem } from '@/types'

const base: PlanInput = {
  tripId: 't',
  title: 'x',
  kind: 'buy',
  priority: 'should',
  estimate: null,
  estimateCurrency: null,
  plannedDate: null,
  notes: '',
  isSample: false,
}
const mk = (over: Partial<PlanInput>, done = false, createdAt = '2026-12-01'): PlanItem => ({
  ...buildPlan({ ...base, ...over }),
  done,
  doneAt: done ? '2026-12-05' : null,
  createdAt,
})

describe('plans', () => {
  it('keeps open items on top, ordered by priority then planned date', () => {
    const list = [
      mk({ title: 'nice', priority: 'nice' }),
      mk({ title: 'done must', priority: 'must' }, true),
      mk({ title: 'should late', priority: 'should', plannedDate: '2026-12-09' }),
      mk({ title: 'must', priority: 'must' }),
      mk({ title: 'should early', priority: 'should', plannedDate: '2026-12-07' }),
    ]
    expect(sortPlans(list).map((p) => p.title)).toEqual(['must', 'should early', 'should late', 'nice', 'done must'])
  })
  it('reports progress', () => {
    expect(planProgress([mk({}, true), mk({}), mk({}), mk({}, true)])).toEqual({ done: 2, total: 4, ratio: 0.5 })
    expect(planProgress([]).ratio).toBe(0)
  })
  it('sums estimates of open items per currency', () => {
    const list = [
      mk({ estimate: 120, estimateCurrency: 'AED' }),
      mk({ estimate: 300.5, estimateCurrency: 'AED' }),
      mk({ estimate: 1000, estimateCurrency: 'AED' }, true),
      mk({ estimate: 20, estimateCurrency: 'USD' }),
    ]
    expect(openEstimates(list)).toEqual([
      { currency: 'AED', total: 420.5 },
      { currency: 'USD', total: 20 },
    ])
  })
  it('drops an empty estimate and its currency', () => {
    const p = buildPlan({ ...base, title: '  Dates  ', estimate: 0, estimateCurrency: 'AED' })
    expect(p.title).toBe('Dates')
    expect(p.estimate).toBeNull()
    expect(p.estimateCurrency).toBeNull()
  })
})
