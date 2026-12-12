<script setup lang="ts">
import PendingRatesBanner from '@/components/expenses/PendingRatesBanner.vue'
import QuickAddCard from '@/components/expenses/QuickAddCard.vue'
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useCurrentTrip } from '@/composables/useCurrentTrip'
import { useUiStore } from '@/stores/ui'
import { filterExpenses, totalConverted } from '@/services/reports'
import { csvFileName, downloadText, expensesToCsv } from '@/services/csv'
import { formatMoney } from '@/services/money'
import AppIcon from '@/components/ui/AppIcon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import ExpenseDayGroups from '@/components/expenses/ExpenseDayGroups.vue'
import ExpenseFilters from '@/components/expenses/ExpenseFilters.vue'
import type { ExpenseFilterState } from '@/types'

const ui = useUiStore()
const { trip, expenses } = useCurrentTrip()

const filters = ref<ExpenseFilterState>({ search: '', category: '', paymentMethod: '', currency: '', from: '', to: '' })
const showFilters = ref(false)

// Arriving from the search box: "?q=taxi" filters, "?search=1" opens the search field.
const route = useRoute()
watch(
  () => [route.query.q, route.query.search],
  ([q, open]) => {
    if (typeof q === 'string' && q) filters.value = { ...filters.value, search: q }
    if (q || open) {
      showFilters.value = true
      void nextTick(() => document.querySelector<HTMLInputElement>('#expense-search')?.focus())
    }
  },
  { immediate: true },
)
const filtering = computed(() => Object.values(filters.value).some((v) => v !== ''))

const filtered = computed(() =>
  filterExpenses(expenses.value, {
    search: filters.value.search,
    categories: filters.value.category ? [filters.value.category] : [],
    paymentMethod: filters.value.paymentMethod,
    currency: filters.value.currency,
    from: filters.value.from || undefined,
    to: filters.value.to || undefined,
  }),
)
const total = computed(() => totalConverted(filtered.value, trip.value.currency))

function exportCsv() {
  downloadText(csvFileName(trip.value), expensesToCsv(filtered.value))
  ui.toast(`Exported ${filtered.value.length} expense${filtered.value.length === 1 ? '' : 's'} to CSV`)
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Expenses</h1>
        <p class="num mt-0.5 text-sm text-muted">
          {{ filtered.length }} {{ filtering ? 'matching' : 'recorded' }} · {{ formatMoney(total, trip.currency) }}
        </p>
      </div>
      <div class="flex gap-2">
        <button
          type="button"
          class="btn btn-secondary"
          :class="{ 'border-electric/60': filtering }"
          :aria-expanded="showFilters"
          data-tour="exp-filters"
          @click="showFilters = !showFilters"
        >
          <AppIcon name="filter" :size="16" /> Filters<span v-if="filtering" class="size-1.5 rounded-full bg-electric" />
        </button>
        <button type="button" class="btn btn-secondary" :disabled="!filtered.length" data-tour="exp-export" @click="exportCsv">
          <AppIcon name="download" :size="16" /> <span class="hidden sm:inline">Export</span> CSV
        </button>
      </div>
    </div>

    <PendingRatesBanner />

    <QuickAddCard data-tour="quick-add" />

    <section v-if="showFilters" class="card p-4">
      <ExpenseFilters v-model="filters" />
    </section>

    <section class="card p-2 sm:p-3" data-tour="exp-list">
      <EmptyState
        v-if="!expenses.length"
        icon="receipt"
        title="No expenses yet"
        description="Add what you spend as you go. Each expense keeps the exchange rate it was recorded with."
      >
        <button type="button" class="btn btn-primary btn-sm" @click="ui.openNewExpense()">
          <AppIcon name="plus" :size="15" /> Add expense
        </button>
      </EmptyState>
      <EmptyState v-else-if="!filtered.length" icon="search" title="No matching expenses" description="Try a different search or clear the filters." />
      <ExpenseDayGroups v-else :expenses="filtered" :currency="trip.currency" class="py-2" />
    </section>
  </div>
</template>
