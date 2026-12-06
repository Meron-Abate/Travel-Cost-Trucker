<script setup lang="ts">
import type { Expense } from '@/types'
import { categoryLabel, paymentLabel } from '@/constants/categories'
import { formatMoney, formatRate } from '@/services/money'
import { formatDay, formatTime } from '@/services/dates'
import { useUiStore } from '@/stores/ui'
import SampleBadge from '@/components/ui/SampleBadge.vue'
import CategoryGlyph from './CategoryGlyph.vue'

defineProps<{ expense: Expense; showDate?: boolean }>()
const ui = useUiStore()
</script>

<template>
  <button
    type="button"
    class="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-navy-2 sm:px-3"
    :aria-label="`Edit ${expense.description}`"
    @click="ui.openEditExpense(expense.id)"
  >
    <CategoryGlyph :category="expense.category" />
    <div class="min-w-0 flex-1">
      <p class="flex items-center gap-2 truncate text-sm font-medium">
        <span class="truncate">{{ expense.description }}</span>
        <SampleBadge v-if="expense.isSample" />
      </p>
      <p class="mt-0.5 truncate text-xs text-muted">
        {{ categoryLabel(expense.category) }} · {{ showDate ? formatDay(expense.dateTime.slice(0, 10)) + ', ' : '' }}{{ formatTime(expense.dateTime) }} ·
        {{ paymentLabel(expense.paymentMethod) }}
      </p>
    </div>
    <div class="shrink-0 text-right">
      <p class="num text-sm font-semibold">{{ formatMoney(expense.convertedAmount, expense.convertedCurrency) }}</p>
      <p v-if="expense.rateSource !== 'same'" class="num mt-0.5 text-xs text-muted" :title="`Rate ${formatRate(expense.rate)} (${expense.rateSource})`">
        {{ formatMoney(expense.amount, expense.currency) }}
        <span class="ml-1" :class="expense.rateSource === 'custom' ? 'text-cloud/70' : 'text-electric/80'">
          {{ expense.rateSource === 'custom' ? 'custom' : 'online' }}
        </span>
      </p>
    </div>
  </button>
</template>
