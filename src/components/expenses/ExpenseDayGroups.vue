<script setup lang="ts">
import { computed } from 'vue'
import type { Expense } from '@/types'
import { dateKeyOf, formatDay, toDateKey, addDays } from '@/services/dates'
import { totalConverted } from '@/services/reports'
import { formatMoney } from '@/services/money'
import ExpenseRow from './ExpenseRow.vue'

const props = defineProps<{ expenses: Expense[]; currency: string }>()

const groups = computed(() => {
  const map = new Map<string, Expense[]>()
  for (const e of props.expenses) {
    const day = dateKeyOf(e.dateTime)
    map.set(day, [...(map.get(day) ?? []), e])
  }
  return [...map.entries()].map(([day, items]) => ({ day, items, total: totalConverted(items, props.currency) }))
})

const today = toDateKey()
const yesterday = addDays(today, -1)
const dayLabel = (d: string) => (d === today ? 'Today' : d === yesterday ? 'Yesterday' : formatDay(d))
</script>

<template>
  <div class="space-y-5">
    <section v-for="g in groups" :key="g.day">
      <header class="flex items-baseline justify-between px-2 pb-1 sm:px-3">
        <h3 class="text-xs font-semibold text-muted">{{ dayLabel(g.day) }}</h3>
        <span class="num text-xs text-muted">{{ formatMoney(g.total, currency) }}</span>
      </header>
      <ExpenseRow v-for="e in g.items" :key="e.id" :expense="e" />
    </section>
  </div>
</template>
