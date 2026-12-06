import type { CurrencyCode, PlanInput, PlanItem, PlanKind, PlanPriority } from '@/types'
import { createId } from './id'
import { roundMoney, sumMoney } from './money'

export const PLAN_KINDS: { id: PlanKind; label: string; verb: string }[] = [
  { id: 'buy', label: 'To buy', verb: 'Buy' },
  { id: 'visit', label: 'To visit & do', verb: 'Visit' },
]

export const PRIORITIES: { id: PlanPriority; label: string; rank: number }[] = [
  { id: 'must', label: 'Must', rank: 0 },
  { id: 'should', label: 'Should', rank: 1 },
  { id: 'nice', label: 'Nice to have', rank: 2 },
]

export const priorityLabel = (p: PlanPriority) => PRIORITIES.find((x) => x.id === p)?.label ?? p
const rank = (p: PlanPriority) => PRIORITIES.find((x) => x.id === p)?.rank ?? 9

/** Open items first; open items by priority, then planned date, then oldest first. Done items: most recent first. */
export function sortPlans(list: PlanItem[]): PlanItem[] {
  return [...list].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1
    if (a.done) return (b.doneAt ?? '').localeCompare(a.doneAt ?? '')
    return (
      rank(a.priority) - rank(b.priority) ||
      (a.plannedDate ?? '9999').localeCompare(b.plannedDate ?? '9999') ||
      a.createdAt.localeCompare(b.createdAt)
    )
  })
}

export function planProgress(list: PlanItem[]) {
  const done = list.filter((p) => p.done).length
  return { done, total: list.length, ratio: list.length ? done / list.length : 0 }
}

/** Sum of estimates of open items, grouped by currency (estimates can be in different currencies). */
export function openEstimates(list: PlanItem[]): { currency: CurrencyCode; total: number }[] {
  const map = new Map<CurrencyCode, number[]>()
  for (const p of list) {
    if (p.done || p.estimate === null || !p.estimateCurrency) continue
    map.set(p.estimateCurrency, [...(map.get(p.estimateCurrency) ?? []), p.estimate])
  }
  return [...map.entries()].map(([currency, values]) => ({ currency, total: sumMoney(values, currency) }))
}

export function buildPlan(input: PlanInput, existing?: PlanItem): PlanItem {
  const now = new Date().toISOString()
  const estimate = input.estimate !== null && input.estimate > 0 ? roundMoney(input.estimate, input.estimateCurrency ?? undefined) : null
  return {
    ...input,
    title: input.title.trim(),
    notes: input.notes.trim(),
    estimate,
    estimateCurrency: estimate !== null ? input.estimateCurrency : null,
    plannedDate: input.plannedDate || null,
    id: existing?.id ?? createId(),
    done: existing?.done ?? false,
    doneAt: existing?.doneAt ?? null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
}
