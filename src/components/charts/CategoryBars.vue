<script setup lang="ts">
import { computed } from 'vue'
import type { CategoryTotal } from '@/services/reports'
import { categoryLabel } from '@/constants/categories'
import { formatMoney, formatPercent } from '@/services/money'

/** Labelled horizontal bars: doubles as the data table, so identity never relies on colour. */
const props = defineProps<{ data: CategoryTotal[]; currency: string; limit?: number }>()
const rows = computed(() => (props.limit ? props.data.slice(0, props.limit) : props.data))
const max = computed(() => Math.max(0, ...props.data.map((d) => d.total)))
</script>

<template>
  <ul class="space-y-3.5">
    <li v-for="row in rows" :key="row.category">
      <div class="flex items-baseline justify-between gap-3 text-sm">
        <span class="truncate">{{ categoryLabel(row.category) }}</span>
        <span class="num shrink-0 font-medium">
          {{ formatMoney(row.total, currency) }}
          <span class="ml-1.5 inline-block w-10 text-right text-xs font-normal text-muted">{{ formatPercent(row.share) }}</span>
        </span>
      </div>
      <div class="mt-1.5 h-1.5 rounded-full bg-midnight">
        <div class="h-full rounded-full bg-electric" :style="{ width: `${max > 0 ? (row.total / max) * 100 : 0}%` }" />
      </div>
      <span class="sr-only">{{ row.count }} expenses</span>
    </li>
  </ul>
</template>
