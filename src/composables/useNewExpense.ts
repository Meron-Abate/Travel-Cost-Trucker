import { useRatesStore } from '@/stores/rates'
import { useSettingsStore } from '@/stores/settings'
import { useExpensesStore } from '@/stores/expenses'
import { usePlansStore } from '@/stores/plans'
import { useUiStore } from '@/stores/ui'
import { newWarnings, type CoachTip } from '@/services/coach'
import { matchPlan } from '@/services/quickEntry'
import { toDateKey } from '@/services/dates'
import { formatMoney } from '@/services/money'
import { syncPendingRates } from '@/services/pendingRateSync'
import type { CurrencyCode, Expense, ExpenseInput, PlanItem, RateChoice, RateSource, Trip } from '@/types'
import { useCoach } from './useCoach'

const whole = (v: number, c: string) => formatMoney(Math.abs(v) >= 100 ? Math.round(v) : v, c).replace(/[.,]00$/, '')

/**
 * Shared logic for recording a new expense from anywhere (quick add, the full form):
 * the exchange rate to apply, matching it to a plan, and telling the traveller right away
 * when they buy something that is not on today's plan.
 */
export function useNewExpense() {
  const rates = useRatesStore()
  const settings = useSettingsStore()
  const expenses = useExpensesStore()
  const plans = usePlansStore()
  const ui = useUiStore()
  const coach = useCoach()

  /** Same rules as the expense form: preferred source, the other as fallback, offline → wait for the live rate. */
  function rateFor(currency: CurrencyCode, target: CurrencyCode): Pick<ExpenseInput, 'rate' | 'rateSource' | 'rateAsOf' | 'ratePending'> {
    if (currency === target) return { rate: 1, rateSource: 'same', rateAsOf: null, ratePending: false }
    const preferred = settings.settings.preferredRateSource
    const other: RateChoice = preferred === 'online' ? 'custom' : 'online'
    const r = rates.getRate(currency, target, preferred) ?? rates.getRate(currency, target, other)
    if (!r) return { rate: 0, rateSource: 'online', rateAsOf: null, ratePending: true }
    return {
      rate: r.rate,
      rateSource: r.source as RateSource,
      rateAsOf: r.asOf,
      ratePending: r.source === 'online' && rates.onlineStatus !== 'live',
    }
  }

  /** The open plan this purchase pays for, if any. */
  function planFor(trip: Trip, description: string): PlanItem | null {
    return matchPlan(description, plans.plans.filter((p) => p.tripId === trip.id), toDateKey())
  }

  /** Call before saving; pass the result to `afterSave`. */
  function snapshot(): CoachTip[] {
    return coach.tips.value
  }

  function toHome(trip: Trip, amount: number, currency: CurrencyCode): number | null {
    if (currency === trip.currency) return amount
    const r = rates.bestRate(currency, trip.currency)
    return r ? amount * r.rate : null
  }

  /** Tick off the matched plan and say how it went, or warn about an unplanned purchase. */
  async function afterSave(trip: Trip, saved: Expense, tipsBefore: CoachTip[]) {
    if (saved.ratePending) void syncPendingRates()
    const today = toDateKey()

    const plan = saved.planId ? plans.byId(saved.planId) : null
    if (plan) {
      await plans.setDone(plan.id, true)
      let verdict = ''
      if (plan.estimate !== null && plan.estimateCurrency) {
        // Compare in the plan's own currency when the expense was paid in it, else in the budget currency.
        const paid = saved.currency === plan.estimateCurrency ? saved.amount : saved.convertedAmount
        const budget = saved.currency === plan.estimateCurrency ? plan.estimate : toHome(trip, plan.estimate, plan.estimateCurrency)
        const cur = saved.currency === plan.estimateCurrency ? plan.estimateCurrency : trip.currency
        if (budget !== null && !(saved.ratePending && saved.rate === 0)) {
          const diff = paid - budget
          verdict =
            Math.abs(diff) < budget * 0.01
              ? ', right on budget'
              : diff < 0
                ? `, ${whole(-diff, cur)} under your budget`
                : `, ${whole(diff, cur)} over your budget`
        }
      }
      setTimeout(() => ui.toast(`✓ ${plan.title} ticked off your plan${verdict}`, verdict.includes('over') ? 'warn' : 'success'), 500)
      return
    }

    // Not a planned purchase while today's plan still has things to buy: the "distraction" check.
    const stillToBuy = plans.plans.filter((p) => p.tripId === trip.id && p.plannedDate === today && !p.done)
    if (stillToBuy.length) {
      // In the destination currency, like the prices in the shop (and the Today's plan card).
      const local = trip.localCurrency ?? trip.currency
      const inLocal = (e: Expense) => {
        if (e.currency === local) return e.amount
        const r = rates.bestRate(e.currency, local)
        return r ? e.amount * r.rate : 0
      }
      const unplanned = expenses
        .forTrip(trip.id)
        .filter((e) => e.dateTime.startsWith(today) && !e.planId)
        .reduce((sum, e) => sum + inLocal(e), 0)
      const list = stillToBuy
        .slice(0, 2)
        .map((p) => (p.estimate !== null && p.estimateCurrency ? `${p.title} (${whole(p.estimate, p.estimateCurrency)})` : p.title))
        .join(', ')
      setTimeout(
        () =>
          ui.toast(
            `Not on today's plan. Still to buy: ${list}${stillToBuy.length > 2 ? '…' : ''}. Unplanned today: ${whole(unplanned, local)}.`,
            'warn',
          ),
        500,
      )
      return
    }

    // Otherwise: a new budget warning from the coach, if this expense caused one.
    const warning = newWarnings(tipsBefore, coach.tips.value)[0]
    if (warning) setTimeout(() => ui.toast(`${warning.title}. See Budget coach on Home for what to do.`, 'warn'), 600)
  }

  /** "≈ ETB 886, rate updates when online" style amount for confirmation messages. */
  function savedAmount(saved: Expense): string {
    if (!saved.ratePending) return formatMoney(saved.convertedAmount, saved.convertedCurrency)
    return saved.rate > 0
      ? `≈ ${formatMoney(saved.convertedAmount, saved.convertedCurrency)}, rate updates when online`
      : `${formatMoney(saved.amount, saved.currency)}, converted when online`
  }

  return { rateFor, planFor, snapshot, afterSave, savedAmount }
}

