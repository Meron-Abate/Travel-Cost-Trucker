<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { ExpenseCategory } from '@/types'
import { useTripsStore } from '@/stores/trips'
import { useExpensesStore } from '@/stores/expenses'
import { CATEGORIES, categoryLabel, paymentLabel } from '@/constants/categories'
import { budgetSummary, categoryBreakdown, dailyTotals, filterExpenses, reportRange, sortByDateDesc, totalConverted } from '@/services/reports'
import { eachDay, formatDateRange, formatLongDate, formatShortDate, isValidDateKey, toDateKey } from '@/services/dates'
import { formatMoney, formatPercent, roundTo } from '@/services/money'
import BrandMark from '@/components/layout/BrandMark.vue'
import AppIcon from '@/components/ui/AppIcon.vue'

/**
 * A printable trip report: open it, then "Save as PDF" (or print) from the system sheet.
 * Always light, A4, with the period and categories chosen on the Reports page.
 */
const route = useRoute()
const router = useRouter()
const trips = useTripsStore()
const expensesStore = useExpensesStore()
const today = toDateKey()

const trip = computed(() => trips.currentTrip!)
const all = computed(() => expensesStore.current)
const full = computed(() => reportRange(trip.value, all.value))
const q = (k: string) => (typeof route.query[k] === 'string' ? (route.query[k] as string) : '')
const range = computed(() => {
  const from = isValidDateKey(q('from')) ? q('from') : full.value.start
  const to = isValidDateKey(q('to')) ? q('to') : full.value.end
  return from <= to ? { start: from, end: to } : { start: to, end: from }
})
const categories = computed(() => q('cats').split(',').filter((c): c is ExpenseCategory => CATEGORIES.some((x) => x.id === c)))
const isWholeTrip = computed(() => range.value.start === full.value.start && range.value.end === full.value.end && !categories.value.length)

const list = computed(() => filterExpenses(all.value, { from: range.value.start, to: range.value.end, categories: categories.value }))
const rows = computed(() => sortByDateDesc(list.value).reverse())
const cur = computed(() => trip.value.currency)
const money = (v: number) => formatMoney(v, cur.value)
const total = computed(() => totalConverted(list.value, cur.value))
const summary = computed(() => budgetSummary(trip.value, all.value, today))
const byCategory = computed(() => categoryBreakdown(list.value, cur.value))
const daily = computed(() => dailyTotals(list.value, range.value.start, range.value.end, cur.value))
const peak = computed(() => Math.max(1, ...daily.value.map((d) => d.total)))
const elapsed = computed(() => {
  const end = range.value.end < today ? range.value.end : today
  return Math.max(1, end >= range.value.start ? eachDay(range.value.start, end).length : 1)
})
const average = computed(() => roundTo(total.value / elapsed.value, 2))

const tiles = computed(() =>
  isWholeTrip.value
    ? [
        { label: 'Budget', value: money(summary.value.budget) },
        { label: 'Spent', value: money(summary.value.spent), sub: formatPercent(summary.value.utilization) + ' of budget' },
        {
          label: summary.value.remaining < 0 ? 'Over budget' : 'Remaining',
          value: money(Math.abs(summary.value.remaining)),
          bad: summary.value.remaining < 0,
        },
        { label: 'Daily average', value: money(average.value), sub: `${summary.value.daysTotal} days` },
      ]
    : [
        { label: 'Spent in this period', value: money(total.value) },
        { label: 'Expenses', value: String(list.value.length) },
        { label: 'Daily average', value: money(average.value), sub: `${elapsed.value} day${elapsed.value === 1 ? '' : 's'}` },
        { label: 'Trip budget', value: money(trip.value.budget) },
      ],
)

const generated = formatLongDate(today)
const slug = computed(() => trip.value.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip')

function print() {
  window.print()
}

const previousTitle = document.title
onMounted(async () => {
  // Browsers suggest the page title as the PDF's file name.
  document.title = `${slug.value}-report`
  document.documentElement.classList.add('printing-report')
  await nextTick()
  if (list.value.length) setTimeout(print, 400)
})
onBeforeUnmount(() => {
  document.title = previousTitle
  document.documentElement.classList.remove('printing-report')
})
</script>

<template>
  <div class="report-page min-h-dvh">
    <!-- Not printed -->
    <div class="no-print sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#dbe6f3] bg-white/90 px-4 py-3 backdrop-blur">
      <button type="button" class="report-btn" @click="router.back()"><AppIcon name="chevronRight" :size="16" class="rotate-180" /> Back</button>
      <p class="hidden text-xs text-[#5a6b85] sm:block">Choose “Save as PDF” in the print sheet to keep it as a file.</p>
      <button type="button" class="report-btn report-btn-primary" @click="print"><AppIcon name="download" :size="16" /> Save as PDF</button>
    </div>

    <article class="report mx-auto max-w-[210mm] px-6 py-8 sm:px-10">
      <header class="flex items-start justify-between gap-6 border-b-2 border-[#1f6fe5] pb-4">
        <div>
          <BrandMark class="report-brand mb-3" />
          <h1 class="text-2xl font-bold tracking-tight">{{ trip.name }}</h1>
          <p class="mt-0.5 text-sm text-[#5a6b85]">
            <template v-if="trip.destination">{{ trip.destination }} · </template>{{ formatDateRange(trip.startDate, trip.endDate) }}
          </p>
        </div>
        <div class="text-right text-xs text-[#5a6b85]">
          <p class="font-semibold text-[#0d1b33]">Trip report</p>
          <p>{{ isWholeTrip ? 'Whole trip' : formatDateRange(range.start, range.end) }}</p>
          <p v-if="categories.length">{{ categories.map(categoryLabel).join(', ') }}</p>
          <p>Amounts in {{ cur }} · made {{ generated }}</p>
        </div>
      </header>

      <p v-if="!list.length" class="py-16 text-center text-[#5a6b85]">No expenses in this period.</p>

      <template v-else>
        <section class="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div v-for="t in tiles" :key="t.label" class="avoid-break rounded-lg border border-[#dbe6f3] p-3">
            <p class="text-[10px] font-semibold tracking-wide text-[#5a6b85] uppercase">{{ t.label }}</p>
            <p class="num mt-1 text-[15px] font-bold whitespace-nowrap sm:text-base" :class="t.bad ? 'text-[#d9463f]' : ''">{{ t.value }}</p>
            <p v-if="t.sub" class="text-[11px] text-[#5a6b85]">{{ t.sub }}</p>
          </div>
        </section>

        <section class="avoid-break mt-6">
          <h2 class="report-h2">Spending by day</h2>
          <svg :viewBox="`0 0 ${Math.max(daily.length, 1) * 20} 110`" class="h-32 w-full" preserveAspectRatio="none" role="img" :aria-label="`Daily spending, highest ${money(peak)}`">
            <line x1="0" :x2="daily.length * 20" y1="100" y2="100" stroke="#dbe6f3" stroke-width="1" />
            <rect
              v-for="(d, i) in daily"
              :key="d.date"
              :x="i * 20 + 4"
              :y="100 - (d.total / peak) * 92"
              width="12"
              :height="Math.max(d.total > 0 ? 1.5 : 0, (d.total / peak) * 92)"
              rx="2"
              fill="#1f6fe5"
            />
          </svg>
          <div class="flex justify-between text-[10px] text-[#5a6b85]">
            <span>{{ formatShortDate(range.start) }}</span>
            <span>Highest day: {{ money(peak) }}</span>
            <span>{{ formatShortDate(range.end) }}</span>
          </div>
        </section>

        <section class="avoid-break mt-6">
          <h2 class="report-h2">By category</h2>
          <table class="w-full text-sm">
            <tbody>
              <tr v-for="c in byCategory" :key="c.category" class="border-b border-[#eef3f9]">
                <td class="w-40 py-1.5 pr-3">{{ categoryLabel(c.category) }}</td>
                <td class="py-1.5 pr-3">
                  <div class="h-2 rounded-full bg-[#eef3f9]">
                    <div class="h-2 rounded-full bg-[#1f6fe5]" :style="{ width: `${Math.max(2, c.share * 100)}%` }" />
                  </div>
                </td>
                <td class="num w-14 py-1.5 text-right text-[#5a6b85]">{{ formatPercent(c.share) }}</td>
                <td class="num w-32 py-1.5 text-right font-semibold">{{ money(c.total) }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="mt-6">
          <h2 class="report-h2">Expenses ({{ list.length }})</h2>
          <table class="report-table w-full text-[12px]">
            <thead>
              <tr>
                <th class="text-left">Date</th>
                <th class="text-left">Description</th>
                <th class="text-left">Category</th>
                <th class="text-left">Paid by</th>
                <th class="text-right">Amount</th>
                <th class="text-right">In {{ cur }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="e in rows" :key="e.id">
                <td class="num whitespace-nowrap">{{ formatShortDate(e.dateTime.slice(0, 10)) }}</td>
                <td>{{ e.description || '—' }}</td>
                <td>{{ categoryLabel(e.category) }}</td>
                <td>{{ paymentLabel(e.paymentMethod) }}</td>
                <td class="num text-right whitespace-nowrap">{{ formatMoney(e.amount, e.currency) }}</td>
                <td class="num text-right font-semibold whitespace-nowrap">{{ money(e.convertedAmount) }}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td colspan="5" class="text-right font-semibold">Total</td>
                <td class="num text-right font-bold whitespace-nowrap">{{ money(total) }}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        <footer class="mt-6 border-t border-[#dbe6f3] pt-3 text-[10px] text-[#5a6b85]">
          Each expense is converted at the exchange rate saved with it when it was recorded, so totals do not change with later rates.
          Made with Travel Ledger.
        </footer>
      </template>
    </article>
  </div>
</template>

<style scoped>
/* Always light, whatever the app theme */
.report-page {
  background: #f3f6fb;
  color: #0d1b33;
  --color-cloud: #0d1b33;
  --color-muted: #5a6b85;
  --color-electric: #1f6fe5;
}
.report {
  background: #fff;
  box-shadow: 0 10px 40px -20px rgb(13 27 51 / 0.25);
}
.report-h2 {
  margin-bottom: 0.5rem;
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #1f6fe5;
}
.report-table th {
  padding: 0.4rem 0.4rem;
  border-bottom: 1.5px solid #0d1b33;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: #5a6b85;
}
.report-table td {
  padding: 0.35rem 0.4rem;
  border-bottom: 1px solid #eef3f9;
  vertical-align: top;
}
.report-table thead {
  display: table-header-group; /* repeats on every printed page */
}
.report-table tr {
  break-inside: avoid;
}
.report-table tfoot {
  display: table-row-group; /* the total only once, at the end */
}
.report-table tfoot td {
  border-top: 1.5px solid #0d1b33;
  border-bottom: 0;
  padding-top: 0.5rem;
}
.report-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  height: 2.5rem;
  padding: 0 0.9rem;
  border-radius: 0.75rem;
  border: 1px solid #dbe6f3;
  background: #fff;
  font-size: 0.875rem;
  font-weight: 600;
  color: #0d1b33;
}
.report-btn-primary {
  border-color: transparent;
  background: #1f6fe5;
  color: #fff;
}
.report-brand :deep(span) {
  color: #0d1b33;
}
.avoid-break {
  break-inside: avoid;
}

@media print {
  .no-print {
    display: none !important;
  }
  .report-page {
    background: #fff;
  }
  .report {
    max-width: none;
    padding: 0;
    box-shadow: none;
  }
}
@page {
  size: A4;
  margin: 14mm 12mm;
}
</style>
