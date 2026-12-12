<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ExpenseCategory } from '@/types'
import { useCurrentTrip } from '@/composables/useCurrentTrip'
import { useUiStore } from '@/stores/ui'
import { useRouter } from 'vue-router'
import { CATEGORIES, categoryLabel, paymentLabel } from '@/constants/categories'
import {
  categoryBreakdown,
  cumulative,
  currencyMix,
  dailyTotals,
  filterExpenses,
  paymentMix,
  reportRange,
  totalConverted,
} from '@/services/reports'
import { addDays, eachDay, formatDateRange, toDateKey } from '@/services/dates'
import { csvFileName, downloadText, expensesToCsv } from '@/services/csv'
import { formatMoney, formatPercent, roundTo } from '@/services/money'
import AppIcon from '@/components/ui/AppIcon.vue'
import BudgetMeter from '@/components/ui/BudgetMeter.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import StatCard from '@/components/ui/StatCard.vue'
import CategoryBars from '@/components/charts/CategoryBars.vue'
import DailyBarChart from '@/components/charts/DailyBarChart.vue'
import TrendChart from '@/components/charts/TrendChart.vue'

type Period = 'trip' | '7d' | 'today' | 'custom'

const ui = useUiStore()
const router = useRouter()
const { trip, expenses, summary } = useCurrentTrip()
const today = toDateKey()

const period = ref<Period>('trip')
const fullRange = computed(() => reportRange(trip.value, expenses.value))
const customFrom = ref(fullRange.value.start)
const customTo = ref(fullRange.value.end)
const categories = ref<ExpenseCategory[]>([])

watch(trip, () => {
  period.value = 'trip'
  categories.value = []
  customFrom.value = fullRange.value.start
  customTo.value = fullRange.value.end
})

const range = computed(() => {
  switch (period.value) {
    case '7d':
      return { start: addDays(today, -6), end: today }
    case 'today':
      return { start: today, end: today }
    case 'custom':
      return customFrom.value <= customTo.value
        ? { start: customFrom.value, end: customTo.value }
        : { start: customTo.value, end: customFrom.value }
    default:
      return fullRange.value
  }
})

function toggleCategory(id: ExpenseCategory) {
  categories.value = categories.value.includes(id) ? categories.value.filter((c) => c !== id) : [...categories.value, id]
}

const filtered = computed(() =>
  filterExpenses(expenses.value, { from: range.value.start, to: range.value.end, categories: categories.value }),
)
const currency = computed(() => trip.value.currency)
const total = computed(() => totalConverted(filtered.value, currency.value))
const daily = computed(() => dailyTotals(filtered.value, range.value.start, range.value.end, currency.value))
const trend = computed(() => cumulative(daily.value))
const byCategory = computed(() => categoryBreakdown(filtered.value, currency.value))
const byCurrency = computed(() => currencyMix(filtered.value))
const byPayment = computed(() => paymentMix(filtered.value))

/** Average over the days of the period that have already happened. */
const elapsedDays = computed(() => {
  const end = range.value.end < today ? range.value.end : today
  return Math.max(1, eachDay(range.value.start, end).length)
})
const dailyAverage = computed(() => roundTo(total.value / elapsedDays.value, 2))
const peakDay = computed(() => daily.value.reduce((best, d) => (d.total > (best?.total ?? 0) ? d : best), null as (typeof daily.value)[number] | null))

const money = (v: number) => formatMoney(v, currency.value)

/** The printable report for the same period and categories; the print sheet saves it as a PDF. */
function openPdf() {
  void router.push({
    path: '/reports/print',
    query: { from: range.value.start, to: range.value.end, ...(categories.value.length ? { cats: categories.value.join(',') } : {}) },
  })
}

function exportCsv() {
  downloadText(csvFileName(trip.value, 'report'), expensesToCsv(filtered.value))
  ui.toast(`Exported ${filtered.value.length} expense${filtered.value.length === 1 ? '' : 's'} to CSV`)
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Reports</h1>
        <p class="mt-0.5 text-sm text-muted">{{ formatDateRange(range.start, range.end) }} · in {{ currency }}</p>
      </div>
      <div class="flex gap-2" data-tour="rep-export">
        <button type="button" class="btn btn-primary" :disabled="!filtered.length" @click="openPdf">
          <AppIcon name="receipt" :size="16" /> PDF report
        </button>
        <button type="button" class="btn btn-secondary" :disabled="!filtered.length" @click="exportCsv">
          <AppIcon name="download" :size="16" /> Export CSV
        </button>
      </div>
    </div>

    <!-- Filters: one row above the charts -->
    <section class="card space-y-4 p-4" data-tour="rep-filters">
      <div class="flex flex-wrap items-end gap-3">
        <SegmentedControl
          v-model="period"
          block
          class="sm:w-auto"
          label="Period"
          :options="[
            { value: 'trip', label: 'Whole trip' },
            { value: '7d', label: '7 days' },
            { value: 'today', label: 'Today' },
            { value: 'custom', label: 'Custom' },
          ]"
        />
        <template v-if="period === 'custom'">
          <div class="min-w-0 flex-1 sm:flex-none">
            <label for="r-from" class="label">From</label>
            <input id="r-from" v-model="customFrom" type="date" class="input h-11 w-full sm:w-40" />
          </div>
          <div class="min-w-0 flex-1 sm:flex-none">
            <label for="r-to" class="label">To</label>
            <input id="r-to" v-model="customTo" type="date" class="input h-11 w-full sm:w-40" />
          </div>
        </template>
      </div>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Categories">
        <button type="button" class="chip" :class="{ 'chip-active': !categories.length }" @click="categories = []">All categories</button>
        <button
          v-for="c in CATEGORIES"
          :key="c.id"
          type="button"
          class="chip"
          :class="{ 'chip-active': categories.includes(c.id) }"
          :aria-pressed="categories.includes(c.id)"
          @click="toggleCategory(c.id)"
        >
          {{ c.label }}
        </button>
      </div>
    </section>

    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard label="Total spending" :value="money(total)" :hint="`${filtered.length} expense${filtered.length === 1 ? '' : 's'}`" />
      <StatCard label="Daily average" :value="money(dailyAverage)" :hint="peakDay ? `Peak ${money(peakDay.total)}` : 'No spending in period'" />
      <StatCard label="Budget used" :value="formatPercent(summary.utilization)" :hint="`${money(summary.spent)} of ${money(summary.budget)}`" />
      <StatCard
        label="Remaining balance"
        :value="money(summary.remaining)"
        :tone="summary.remaining < 0 ? 'negative' : 'default'"
        hint="Whole trip, all categories"
      />
    </div>

    <EmptyState
      v-if="!filtered.length"
      class="card"
      icon="chart"
      title="Nothing to report for this selection"
      description="Change the period or categories, or add expenses to see your spending."
    />

    <template v-else>
      <section class="card p-5" data-tour="rep-charts">
        <h2 class="text-sm font-semibold">Daily spending</h2>
        <p class="mb-4 text-xs text-muted">Tap or hover a day for details. Today is highlighted.</p>
        <DailyBarChart :data="daily" :currency="currency" :highlight-date="today" />
      </section>

      <div class="grid gap-5 lg:grid-cols-5">
        <section class="card p-5 lg:col-span-3">
          <h2 class="mb-1 text-sm font-semibold">Spending trend</h2>
          <p class="mb-3 text-xs text-muted">Cumulative spending in this period against the trip budget.</p>
          <TrendChart :data="trend" :budget="trip.budget" :currency="currency" />
        </section>
        <section class="card p-5 lg:col-span-2">
          <h2 class="mb-1 text-sm font-semibold">Budget utilization</h2>
          <p class="mb-4 text-xs text-muted">Whole trip, all categories.</p>
          <p class="num text-3xl font-semibold tracking-tight">{{ formatPercent(summary.utilization) }}</p>
          <BudgetMeter class="mt-3" :utilization="summary.utilization" />
          <dl class="num mt-5 space-y-2.5 text-sm">
            <div class="flex justify-between"><dt class="text-muted">Budget</dt><dd>{{ money(summary.budget) }}</dd></div>
            <div class="flex justify-between"><dt class="text-muted">Spent</dt><dd>{{ money(summary.spent) }}</dd></div>
            <div class="flex justify-between border-t border-line pt-2.5 font-semibold">
              <dt>Remaining</dt>
              <dd :class="{ 'text-danger': summary.remaining < 0 }">{{ money(summary.remaining) }}</dd>
            </div>
            <div v-if="summary.dailyAllowance !== null" class="flex justify-between text-xs text-muted">
              <dt>Per remaining day</dt><dd>{{ money(summary.dailyAllowance) }}</dd>
            </div>
          </dl>
        </section>
      </div>

      <div class="grid gap-5 lg:grid-cols-3">
        <section class="card p-5 lg:col-span-1">
          <h2 class="mb-4 text-sm font-semibold">By category</h2>
          <CategoryBars :data="byCategory" :currency="currency" />
        </section>
        <section class="card p-5">
          <h2 class="mb-4 text-sm font-semibold">By payment currency</h2>
          <table class="num w-full text-sm">
            <thead>
              <tr class="text-left text-xs text-muted">
                <th class="pb-2 font-medium">Paid in</th>
                <th class="pb-2 text-right font-medium">Original</th>
                <th class="pb-2 text-right font-medium">{{ currency }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="r in byCurrency" :key="r.key">
                <td class="py-2.5 font-medium">{{ r.key }}</td>
                <td class="py-2.5 text-right whitespace-nowrap">{{ formatMoney(r.original, r.key) }}</td>
                <td class="py-2.5 pl-2 text-right whitespace-nowrap">{{ money(r.converted) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section class="card p-5">
          <h2 class="mb-4 text-sm font-semibold">By payment method</h2>
          <ul class="divide-y divide-line text-sm">
            <li v-for="r in byPayment" :key="r.key" class="flex justify-between py-2.5">
              <span>{{ paymentLabel(r.key) }} <span class="text-xs text-muted">· {{ r.count }}</span></span>
              <span class="num">{{ money(r.converted) }}</span>
            </li>
          </ul>
          <p v-if="categories.length" class="mt-3 text-xs text-muted">
            Showing {{ categories.map(categoryLabel).join(', ') }}
          </p>
        </section>
      </div>
    </template>
  </div>
</template>
