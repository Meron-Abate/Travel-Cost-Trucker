<script setup lang="ts">
import type { Expense } from '@/types'
import { categoryLabel, paymentLabel } from '@/constants/categories'
import { formatMoney, formatRate } from '@/services/money'
import { formatDay, formatTime } from '@/services/dates'
import { useUiStore } from '@/stores/ui'
import SampleBadge from '@/components/ui/SampleBadge.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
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
      <p class="flex items-center gap-1.5 text-sm font-medium">
        <span class="truncate">{{ expense.description }}</span>
        <AppIcon v-if="expense.hasReceipt" name="paperclip" :size="13" class="shrink-0 text-muted" aria-label="Receipt attached" />
      </p>
      <p class="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
        <SampleBadge v-if="expense.isSample" class="shrink-0" />
        <span class="truncate">{{ categoryLabel(expense.category) }} · {{ showDate ? formatDay(expense.dateTime.slice(0, 10)) + ', ' : '' }}{{ formatTime(expense.dateTime) }} ·
        {{ paymentLabel(expense.paymentMethod) }}</span>
      </p>
    </div>
    <div class="shrink-0 text-right">
      <p v-if="expense.ratePending && expense.rate === 0" class="num text-sm font-semibold">
        {{ formatMoney(expense.amount, expense.currency) }}
      </p>
      <p v-else class="num text-sm font-semibold">
        {{ expense.ratePending ? '≈ ' : '' }}{{ formatMoney(expense.convertedAmount, expense.convertedCurrency) }}
      </p>
      <p v-if="expense.ratePending" class="mt-0.5 flex items-center justify-end gap-1 text-xs font-medium text-warn" title="Saved offline. Converted at the live online rate when back online.">
        <AppIcon name="clock" :size="12" /> rate pending
      </p>
      <p v-else-if="expense.rateSource !== 'same'" class="num mt-0.5 text-xs text-muted" :title="`Rate ${formatRate(expense.rate)} (${expense.rateSource})`">
        {{ formatMoney(expense.amount, expense.currency) }}
        <span class="ml-1 hidden min-[380px]:inline" :class="expense.rateSource === 'custom' ? 'text-cloud/70' : 'text-electric/80'">
          {{ expense.rateSource === 'custom' ? 'custom' : 'online' }}
        </span>
      </p>
    </div>
  </button>
</template>
