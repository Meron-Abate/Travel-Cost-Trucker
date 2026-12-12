import type { CurrencyCode, Expense, ExpenseCategory, PlanItem, Trip } from '@/types'
import { categoryLabel } from '@/constants/categories'
import { addDays, dateKeyOf, daysInclusive, tripStatus } from './dates'
import { formatMoney, roundTo, sumMoney } from './money'
import { budgetSummary } from './reports'

/**
 * Budget coach: plain-language advice computed on the device from the trip's own numbers
 * (no network, no AI service). Pure, so every rule is unit-tested.
 */

export type TipTone = 'alert' | 'warn' | 'info' | 'good'

export interface CoachTip {
  /** Stable id, used to notice when a new warning appears after an expense is added. */
  id: string
  tone: TipTone
  title: string
  body: string
  action?: 'raise-budget' | 'plans'
  /** For 'raise-budget': a budget that covers the projected spending and open plans. */
  suggestedBudget?: number
  /** Forecast share of the budget left at the end (negative when over), for the pace tips. */
  margin?: number
}

export interface CoachInput {
  trip: Trip
  /** Expenses of this trip. */
  expenses: Expense[]
  /** Plans of this trip. */
  plans: PlanItem[]
  /** YYYY-MM-DD */
  today: string
  /** Convert an amount into the trip's budget currency, or null when there is no rate. */
  toHome: (amount: number, currency: CurrencyCode) => number | null
  /** Rate budget currency → destination currency, to show limits in local money too. */
  homeToLocal?: number | null
}

/** Paid once (often before the trip) and not part of the day-to-day pace. */
const ONE_OFF: ExpenseCategory[] = ['flights', 'accommodation']

const SAVING_IDEAS: Partial<Record<ExpenseCategory, string>> = {
  food: 'Try supermarket breakfasts, lunch set menus and places where locals eat.',
  transport: 'Take the metro or bus (a day pass is often cheaper) instead of taxis, or share rides.',
  shopping: 'Set a daily shopping limit and compare prices in two or three shops before buying.',
  entertainment: 'Look for free attractions, combo tickets and online discounts before you book.',
  connectivity: 'A local SIM or eSIM data pack is usually far cheaper than roaming.',
  other: 'Check what is under "Other": small unplanned costs add up.',
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

/** Coach amounts are for reading, not accounting: whole numbers from 100 up ("ETB 20,889", "AED 12.50"). */
function readable(value: number, currency: string): string {
  return Math.abs(value) >= 100 ? formatMoney(Math.round(value), currency).replace(/[.,]00$/, '') : formatMoney(roundTo(value, 2), currency)
}

const TONE_ORDER: Record<TipTone, number> = { alert: 0, warn: 1, info: 2, good: 3 }

/** Round a suggested budget up to a tidy number (nearest 10 / 100 / 1,000). */
export function tidyUp(value: number): number {
  const step = value >= 100_000 ? 1000 : value >= 10_000 ? 100 : 10
  return Math.ceil(value / step) * step
}

export function coachTips(input: CoachInput): CoachTip[] {
  const { trip, expenses, plans, today, toHome } = input
  const home = trip.currency
  const local = trip.localCurrency
  const money = (v: number) => readable(v, home)
  /** Amount in the budget currency, with the local equivalent when it differs: "ETB 3,000 (≈ AED 68)". */
  const moneyLocal = (v: number) =>
    input.homeToLocal && local && local !== home ? `${money(v)} (≈ ${readable(v * input.homeToLocal, local)})` : money(v)

  const tips: CoachTip[] = []
  const status = tripStatus(trip, today)
  const summary = budgetSummary(trip, expenses, today)

  // --- Open plans: what still needs money ------------------------------------
  const open = plans.filter((p) => !p.done)
  let planNeed = 0
  const unpriced: PlanItem[] = []
  const priced: { plan: PlanItem; home: number }[] = []
  for (const p of open) {
    const value = p.estimate !== null && p.estimateCurrency ? toHome(p.estimate, p.estimateCurrency) : null
    if (value === null) unpriced.push(p)
    else {
      priced.push({ plan: p, home: value })
      planNeed += value
    }
  }
  planNeed = roundTo(planNeed, 2)
  const planWord = (n: number) => `${n} plan${n === 1 ? '' : 's'}`

  // --- Trip finished -----------------------------------------------------------
  if (status === 'completed') {
    tips.push(
      summary.remaining >= 0
        ? { id: 'done-under', tone: 'good', title: 'Trip finished within budget', body: `You spent ${money(summary.spent)} and kept ${money(summary.remaining)} of your ${money(trip.budget)} budget.` }
        : { id: 'done-over', tone: 'warn', title: 'Trip finished over budget', body: `You spent ${money(summary.spent)}, ${money(-summary.remaining)} more than planned. Use this trip's Reports to set a more realistic budget next time.` },
    )
    return tips
  }

  // --- Before the trip ---------------------------------------------------------
  if (status === 'upcoming') {
    const days = summary.daysTotal
    const free = trip.budget - summary.spent - planNeed
    const startsIn = daysInclusive(today, trip.startDate) - 1
    if (free <= 0) {
      tips.push({
        id: 'pre-short',
        tone: 'alert',
        title: 'Your budget is already used up',
        body: `Booked so far: ${money(summary.spent)}${planNeed ? `, plus ~${money(planNeed)} for your ${planWord(priced.length)}` : ''}. That leaves nothing for daily spending. Raise the budget or drop some plans.`,
        action: 'raise-budget',
      })
    } else {
      tips.push({
        id: 'pre-daily',
        tone: 'info',
        title: `Your daily budget: ${moneyLocal(free / days)}`,
        body: `The trip starts in ${startsIn} day${startsIn === 1 ? '' : 's'}. After what you've already paid${planNeed ? ` and ~${money(planNeed)} for your plans` : ''}, ${money(free)} is left for ${days} day${days === 1 ? '' : 's'}.`,
      })
    }
    if (unpriced.length) tips.push(unpricedTip(unpriced))
    return sortTips(tips)
  }

  // --- During the trip ---------------------------------------------------------
  if (!expenses.length) {
    tips.push({
      id: 'start',
      tone: 'info',
      title: `You can spend about ${moneyLocal(Math.max(0, trip.budget - planNeed) / summary.daysLeft)} a day`,
      body: 'Add your expenses as you go (or scan the receipt) and the coach will tell you how you are doing.',
    })
    if (unpriced.length) tips.push(unpricedTip(unpriced))
    return tips
  }

  const duringTrip = expenses.filter(
    (e) => !ONE_OFF.includes(e.category) && dateKeyOf(e.dateTime) >= trip.startDate && dateKeyOf(e.dateTime) <= today,
  )
  // A purchase far above your typical expense (a gold bracelet, a tour) is a one-off: it reduces
  // what is left, but must not be projected onto every remaining day. Judged against your own
  // spending, never the budget, so raising the budget cannot change the forecast.
  const bigPurchase = duringTrip.length >= 5 ? 4 * median(duringTrip.map((e) => e.convertedAmount)) : Infinity
  const dayToDay = duringTrip.filter((e) => e.convertedAmount <= bigPurchase)
  const daysSoFar = Math.max(1, summary.daysElapsed)
  const dailyPace = sumMoney(dayToDay.map((e) => e.convertedAmount), home) / daysSoFar
  const daysAfterToday = Math.max(0, summary.daysLeft - 1)
  const projected = summary.spent + dailyPace * daysAfterToday
  const need = projected + planNeed
  /** What can be spent per day from today on, keeping money aside for open plans. */
  const spentBeforeToday = summary.spent - summary.todaySpent
  const dailyLimit = (trip.budget - spentBeforeToday - planNeed) / Math.max(1, summary.daysLeft)
  const suggested = tidyUp(Math.max(need, summary.spent + planNeed) * 1.05)
  const overPace = need > trip.budget * 1.02

  // Budget status
  if (summary.remaining < 0) {
    tips.push({
      id: 'over-budget',
      tone: 'alert',
      title: `You're ${money(-summary.remaining)} over budget`,
      body:
        `You've spent ${money(summary.spent)} of ${money(trip.budget)}.` +
        (summary.daysLeft > 1
          ? ` Your day-to-day spending (not counting flights, hotel and big one-off buys) is about ${money(dailyPace)} a day.` +
            ` For the ${daysAfterToday} day${daysAfterToday === 1 ? '' : 's'} after today${planNeed ? ' plus your plans' : ''} that comes to about ${money(need)} in total;` +
            ` a budget of ${money(suggested)} covers it with a small cushion.`
          : '') +
        ' Raise the budget so your totals stay meaningful.',
      action: 'raise-budget',
      suggestedBudget: suggested,
    })
  } else if (overPace) {
    const severe = need > trip.budget * 1.15
    tips.push({
      id: 'pace-over',
      tone: severe ? 'alert' : 'warn',
      title: 'At this pace you will go over budget',
      body:
        `You spend about ${money(dailyPace)} a day (not counting flights, hotel and big one-off buys). By the end that's ${money(projected)}` +
        (planNeed ? `, plus ~${money(planNeed)} for your plans` : '') +
        `: ${money(need - trip.budget)} more than your budget. ` +
        (dailyLimit > 0
          ? `To stay on budget, keep to ${moneyLocal(dailyLimit)} a day, or raise the budget to ${money(suggested)}.`
          : `Your plans alone need more than what's left. Drop a plan or raise the budget to ${money(suggested)}.`),
      action: 'raise-budget',
      suggestedBudget: suggested,
      margin: trip.budget > 0 ? (trip.budget - need) / trip.budget : undefined,
    })
  } else {
    const spare = trip.budget - need
    tips.push({
      id: 'pace-ok',
      tone: 'good',
      title: spare > trip.budget * 0.15 ? "You're doing well" : "You're on track",
      body:
        `At about ${money(dailyPace)} a day you'll finish around ${money(projected)}` +
        (planNeed ? ` (${money(need)} with your plans)` : '') +
        `, with ~${money(spare)} to spare. You can spend up to ${moneyLocal(Math.max(0, dailyLimit))} a day.`,
      margin: trip.budget > 0 ? spare / trip.budget : undefined,
    })
  }

  // Today
  if (summary.daysLeft > 0 && dailyLimit > 0 && summary.todaySpent > dailyLimit) {
    tips.push({
      id: 'today-over',
      tone: 'warn',
      title: "Today you're above your daily limit",
      body: `Spent today: ${money(summary.todaySpent)}. To stay on budget the limit is ${moneyLocal(dailyLimit)} a day. Go easy for the rest of today, and tomorrow's limit adjusts.`,
    })
  }

  // Where the money goes
  const byCat = new Map<ExpenseCategory, number>()
  for (const e of dayToDay) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.convertedAmount)
  const dayToDayTotal = [...byCat.values()].reduce((a, b) => a + b, 0)
  const top = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0]
  if (top && dayToDay.length >= 3 && dayToDayTotal > 0) {
    const [cat, total] = top
    const share = total / dayToDayTotal
    // Only worth saying when money is tight, or one of several categories clearly dominates.
    if (SAVING_IDEAS[cat] && ((overPace && share >= 0.35) || (byCat.size >= 2 && share >= 0.6))) {
      const saving = (total / daysSoFar) * 0.2 * Math.max(1, daysAfterToday)
      tips.push({
        id: `cat-${cat}`,
        tone: overPace ? 'warn' : 'info',
        title: `${categoryLabel(cat)} is ${Math.round(share * 100)}% of your daily spending`,
        body: `${SAVING_IDEAS[cat]} Spending 20% less here saves about ${money(saving)}${daysAfterToday ? ` over the next ${daysAfterToday} day${daysAfterToday === 1 ? '' : 's'}` : ''}.`,
      })
    }
  }

  // Today's plan vs what was actually bought
  const todaysPlans = plans.filter((p) => p.plannedDate === today)
  const openToday = todaysPlans.filter((p) => !p.done)
  if (openToday.length) {
    const unplanned = expenses.filter((e) => dateKeyOf(e.dateTime) === today && !e.planId)
    const unplannedTotal = unplanned.reduce((sum, e) => sum + e.convertedAmount, 0)
    if (unplannedTotal > 0) {
      const reserved = openToday.reduce((sum, p) => sum + (priced.find((x) => x.plan.id === p.id)?.home ?? 0), 0)
      tips.push({
        id: 'today-unplanned',
        tone: 'warn',
        title: `${money(unplannedTotal)} spent today on things not on your plan`,
        body:
          `Still to do: ${openToday.map((p) => p.title).slice(0, 3).join(', ')}${reserved ? ` (${moneyLocal(reserved)} set aside)` : ''}. ` +
          'Buy the planned things first, so side purchases do not eat their money.',
        action: 'plans',
      })
    }
  }

  // Plans coming up
  const tomorrow = addDays(today, 1)
  const soon = open.filter((p) => p.plannedDate === today || p.plannedDate === tomorrow)
  for (const p of soon.slice(0, 2)) {
    const value = priced.find((x) => x.plan.id === p.id)?.home
    tips.push({
      id: `soon-${p.id}`,
      tone: 'info',
      title: `${p.plannedDate === today ? 'Today' : 'Tomorrow'}: ${p.title}`,
      body: value !== undefined ? `Set aside about ${moneyLocal(value)} for it.` : 'Add an estimated cost so the coach can keep money aside for it.',
      action: 'plans',
    })
  }

  // Open plans: keep money aside, or skip the optional ones
  if (planNeed > 0) {
    const fits = trip.budget - summary.spent - dailyPace * daysAfterToday >= planNeed
    const optional = priced.filter((x) => x.plan.priority === 'nice')
    const optionalTotal = optional.reduce((a, x) => a + x.home, 0)
    tips.push({
      id: fits ? 'plans-fit' : 'plans-short',
      tone: fits ? 'info' : 'warn',
      title: `Keep ${money(planNeed)} aside for your ${planWord(priced.length)}`,
      body: fits
        ? `Your open plans fit in the budget at your current pace. ${optional.length ? '' : 'Nice.'}`.trim()
        : optional.length
          ? `They don't all fit at your current pace. Skipping the nice-to-have ones (${optional.map((x) => x.plan.title).slice(0, 3).join(', ')}) saves ~${money(optionalTotal)}.`
          : "They don't all fit at your current pace. Spend less day to day, or raise the budget.",
      action: 'plans',
    })
  }
  if (unpriced.length) tips.push(unpricedTip(unpriced))

  return sortTips(tips)
}

function unpricedTip(unpriced: PlanItem[]): CoachTip {
  const names = unpriced.slice(0, 3).map((p) => p.title).join(', ')
  return {
    id: 'plans-unpriced',
    tone: 'info',
    title: `Add a cost to ${unpriced.length} plan${unpriced.length === 1 ? '' : 's'}`,
    body: `${names}${unpriced.length > 3 ? '…' : ''}: with an estimated cost the coach can keep money aside for ${unpriced.length === 1 ? 'it' : 'them'}.`,
    action: 'plans',
  }
}

/** The headline budget status always comes first, then the rest by how urgent they are. */
const HEADLINE = new Set(['over-budget', 'pace-over', 'pace-ok', 'pre-short', 'pre-daily'])
function sortTips(tips: CoachTip[]): CoachTip[] {
  const key = (t: CoachTip) => (HEADLINE.has(t.id) ? -1 : TONE_ORDER[t.tone])
  return tips
    .map((t, i) => ({ t, i }))
    .sort((a, b) => key(a.t) - key(b.t) || a.i - b.i)
    .map((x) => x.t)
}

/** Warnings that appeared since `before` (e.g. right after an expense was added). */
export function newWarnings(before: CoachTip[], after: CoachTip[]): CoachTip[] {
  const seen = new Set(before.map((t) => t.id))
  // Plan warnings are told by the spending watch itself, so they are not repeated here.
  return after.filter(
    (t) => (t.tone === 'alert' || t.tone === 'warn') && !seen.has(t.id) && !t.id.startsWith('plans-') && t.id !== 'today-unplanned',
  )
}
