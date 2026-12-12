<script setup lang="ts">
import PendingRatesBanner from '@/components/expenses/PendingRatesBanner.vue'
import { computed } from 'vue'
import type { CurrencyCode } from '@/types'
import type { ResolvedRate } from '@/services/conversion'
import { CURRENCY_CODES } from '@/constants/currencies'
import { useCurrentTrip } from '@/composables/useCurrentTrip'
import { useUiStore } from '@/stores/ui'
import { useRatesStore } from '@/stores/rates'
import { useSettingsStore } from '@/stores/settings'
import { categoryBreakdown } from '@/services/reports'
import { convertAmount } from '@/services/conversion'
import { formatMoney } from '@/services/money'
import { tripStatus } from '@/services/dates'
import AppIcon from '@/components/ui/AppIcon.vue'
import BudgetMeter from '@/components/ui/BudgetMeter.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import StatCard from '@/components/ui/StatCard.vue'
import CategoryBars from '@/components/charts/CategoryBars.vue'
import ExpenseRow from '@/components/expenses/ExpenseRow.vue'
import EquivalentsCard from '@/components/dashboard/EquivalentsCard.vue'
import EquivalentLines from '@/components/dashboard/EquivalentLines.vue'
import TripRateCard from '@/components/dashboard/TripRateCard.vue'
import TripPass from '@/components/dashboard/TripPass.vue'
import PlansCard from '@/components/dashboard/PlansCard.vue'
import CoachCard from '@/components/dashboard/CoachCard.vue'
import TodayPlanCard from '@/components/dashboard/TodayPlanCard.vue'
import QuickAddCard from '@/components/expenses/QuickAddCard.vue'
import SampleDataBanner from '@/components/SampleDataBanner.vue'
import DashboardGreeting from '@/components/dashboard/DashboardGreeting.vue'

const ui = useUiStore()
const rates = useRatesStore()
const settings = useSettingsStore()
const { trip, expenses, summary } = useCurrentTrip()

const status = computed(() => tripStatus(trip.value))
const recent = computed(() => expenses.value.slice(0, 6))

// --- Which currency the dashboard shows -----------------------------------
// All totals are exact in the budget (home) currency. Any other currency is shown
// converted at the trip rate for it: your own custom rate if saved, else the online rate.
const home = computed(() => trip.value.currency)
const local = computed(() => trip.value.localCurrency ?? trip.value.currency)
const hasLocal = computed(() => local.value !== home.value)

/**
 * Currencies offered in "Show amounts in": local, budget, USD and ETB, the dashboard
 * equivalents from Settings, and every currency you have saved a custom rate for.
 */
const choices = computed<CurrencyCode[]>(() => {
  const wanted = new Set<CurrencyCode>([local.value, home.value, 'USD', 'ETB', ...settings.settings.equivalentCurrencies])
  for (const r of rates.customRates) {
    wanted.add(r.from)
    wanted.add(r.to)
  }
  const rest = CURRENCY_CODES.filter((c) => wanted.has(c) && c !== local.value && c !== home.value)
  return [...new Set([local.value, home.value, ...rest])]
})

/** home → currency rate for every choice (null when no rate is available yet). */
const rateMap = computed(() => {
  const m: Partial<Record<CurrencyCode, ResolvedRate | null>> = {}
  for (const c of choices.value) m[c] = c === home.value ? null : rates.tripRate(home.value, c)
  return m
})
const hasRate = (c: CurrencyCode) => c === home.value || !!rateMap.value[c]

const modeOptions = computed(() =>
  choices.value.map((c) => ({ value: c, label: c, disabled: !hasRate(c) })),
)

/** The currency actually shown: the saved choice, falling back to the budget currency when it has no rate. */
const display = computed<CurrencyCode>(() => {
  const wanted = settings.settings.dashboardCurrency
  const code: CurrencyCode = wanted === 'home' ? home.value : wanted === 'local' ? local.value : wanted
  return hasRate(code) ? code : home.value
})
const isHome = computed(() => display.value === home.value)
const displayMode = computed({
  get: () => display.value,
  set: (v: CurrencyCode) => void settings.update({ dashboardCurrency: v }),
})

const displayRate = computed(() => (isHome.value ? 1 : rateMap.value[display.value]?.rate ?? 1))
const toDisplay = (v: number) => (isHome.value ? v : convertAmount(v, displayRate.value, display.value))
const money = (v: number) => formatMoney(toDisplay(v), display.value)

/** The exact budget-currency figure (or the local estimate) under the big numbers. */
function counterpart(v: number): string | null {
  if (!isHome.value) return `= ${formatMoney(v, home.value)}`
  const r = rateMap.value[local.value]
  if (hasLocal.value && r) return `≈ ${formatMoney(convertAmount(v, r.rate, local.value), local.value)}`
  return null
}

/** Secondary currencies under each figure: budget, local, then the chosen equivalents (e.g. USD, ETB). */
const secondary = computed<CurrencyCode[]>(() => {
  const list: CurrencyCode[] = [home.value]
  if (hasLocal.value) list.push(local.value)
  for (const c of settings.settings.equivalentCurrencies) list.push(c)
  return [...new Set(list)].filter((c) => c !== display.value)
})
/** Pin every secondary line to the same rate the switch uses, so all numbers agree. */
const overrides = computed(() => {
  const o: Partial<Record<CurrencyCode, number>> = {}
  for (const c of choices.value) {
    const r = rateMap.value[c]
    if (r) o[c] = r.rate
  }
  return o
})

/**
 * The rate card always explains the numbers on screen: it follows the selected currency.
 * In budget-currency view it shows the local rate (or the next currency with a rate).
 */
const rateCardTarget = computed<CurrencyCode | null>(() => {
  if (!isHome.value) return display.value
  if (hasLocal.value) return local.value
  return choices.value.find((c) => c !== home.value) ?? null
})

const categories = computed(() =>
  categoryBreakdown(expenses.value, home.value).map((c) => ({ ...c, total: toDisplay(c.total) })),
)
</script>

<template>
  <div class="space-y-5">
    <DashboardGreeting :trip="trip" />
    <SampleDataBanner v-if="trip.isSample" />
    <PendingRatesBanner />

    <!-- In a hurry: one line, e.g. "mentos 20 aed" -->
    <QuickAddCard data-tour="quick-add" />

    <!-- Morning plan with budgets; side purchases are flagged -->
    <TodayPlanCard data-tour="today-plan" />

    <!-- Trip pass: destination, dates, money route, countdown + quick actions -->
    <TripPass data-tour="trip-pass" :trip="trip" :days-elapsed="summary.daysElapsed" :days-total="summary.daysTotal" />

    <!-- Budget coach: advice from the trip's own numbers -->
    <CoachCard data-tour="coach" />

    <!-- Exchange rate + display preference -->
    <div v-if="rateCardTarget || modeOptions.length > 1" class="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-stretch">
      <TripRateCard v-if="rateCardTarget" :key="rateCardTarget" :home="home" :target="rateCardTarget" />
      <div
        v-if="modeOptions.length > 1"
        class="card flex flex-row flex-wrap items-center justify-between gap-3 p-4 lg:flex-col lg:items-start lg:justify-center"
      >
        <p class="text-xs font-medium text-muted">Show amounts in</p>
        <SegmentedControl v-model="displayMode" label="Show amounts in" :options="modeOptions" class="max-w-full overflow-x-auto" />
      </div>
    </div>

    <!-- Budget hero -->
    <section class="card p-5 sm:p-6" data-tour="budget">
      <div class="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p class="text-xs font-medium text-muted">Remaining budget</p>
          <p class="num mt-1 text-4xl font-semibold tracking-tight" :class="{ 'text-danger': summary.remaining < 0 }">
            {{ money(summary.remaining) }}
          </p>
          <p v-if="counterpart(summary.remaining)" class="num mt-1 text-base text-cloud/80">{{ counterpart(summary.remaining) }}</p>
          <p class="num mt-1.5 text-sm text-muted">
            {{ money(summary.spent) }} spent of {{ money(summary.budget) }}
          </p>
        </div>
        <div class="text-sm lg:text-right">
          <p v-if="summary.dailyAllowance !== null && status !== 'completed'" class="num">
            <span class="font-semibold text-lime">{{ money(summary.dailyAllowance) }}</span>
            <span class="text-muted"> / day for the remaining {{ summary.daysLeft }} day{{ summary.daysLeft === 1 ? '' : 's' }}</span>
          </p>
          <p v-if="summary.daysElapsed > 0" class="num mt-1 text-muted">Average {{ money(summary.dailyAverage) }} per trip day</p>
        </div>
      </div>
      <BudgetMeter class="mt-5" :utilization="summary.utilization" />
    </section>

    <!-- Key figures -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard label="Total budget" :value="money(summary.budget)" :hint="!isHome ? `Set in ${home}` : `${home} · budget currency`">
        <EquivalentLines :amount="summary.budget" :currency="home" :show="secondary" :rate-overrides="overrides" />
      </StatCard>
      <StatCard label="Total spent" :value="money(summary.spent)" :hint="`${expenses.length} expense${expenses.length === 1 ? '' : 's'}`">
        <EquivalentLines :amount="summary.spent" :currency="home" :show="secondary" :rate-overrides="overrides" />
      </StatCard>
      <StatCard
        label="Remaining"
        :value="money(summary.remaining)"
        :tone="summary.remaining < 0 ? 'negative' : 'default'"
        :hint="summary.overBudget ? 'Over budget' : 'Left to spend'"
      >
        <EquivalentLines :amount="summary.remaining" :currency="home" :show="secondary" :rate-overrides="overrides" />
      </StatCard>
      <StatCard label="Today" :value="money(summary.todaySpent)" hint="Spent today">
        <EquivalentLines :amount="summary.todaySpent" :currency="home" :show="secondary" :rate-overrides="overrides" />
      </StatCard>
    </div>

    <div class="grid gap-5 lg:grid-cols-5">
      <!-- Recent transactions -->
      <section class="card p-3 sm:p-4 lg:col-span-3">
        <div class="flex items-center justify-between px-2 pb-2">
          <h2 class="text-sm font-semibold">Recent transactions</h2>
          <RouterLink v-if="expenses.length" to="/expenses" class="flex items-center gap-1 text-xs font-medium text-electric hover:text-cloud">
            View all <AppIcon name="chevronRight" :size="14" />
          </RouterLink>
        </div>
        <EmptyState v-if="!recent.length" icon="receipt" title="No expenses yet" description="Record your first purchase and it will appear here.">
          <button type="button" class="btn btn-primary btn-sm" @click="ui.openNewExpense()">
            <AppIcon name="plus" :size="15" /> Add expense
          </button>
        </EmptyState>
        <ExpenseRow v-for="e in recent" :key="e.id" :expense="e" show-date />
      </section>

      <div class="space-y-5 lg:col-span-2">
        <PlansCard />
        <!-- Spending by category -->
        <section class="card p-5">
          <div class="flex items-center justify-between pb-4">
            <h2 class="text-sm font-semibold">Spending by category</h2>
            <RouterLink v-if="categories.length" to="/reports" class="text-xs font-medium text-electric hover:text-cloud">Reports</RouterLink>
          </div>
          <CategoryBars v-if="categories.length" :data="categories" :currency="display" :limit="5" />
          <p v-else class="py-6 text-center text-sm text-muted">Categories appear once you add expenses.</p>
        </section>

        <EquivalentsCard :currency="home" :spent="summary.spent" :remaining="summary.remaining" :budget="summary.budget" />
      </div>
    </div>
  </div>
</template>
