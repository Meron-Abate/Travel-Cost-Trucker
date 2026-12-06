<script setup lang="ts">
import { computed } from 'vue'
import type { CurrencyCode } from '@/types'
import { useRatesStore } from '@/stores/rates'
import { useSettingsStore } from '@/stores/settings'
import { convertAmount } from '@/services/conversion'
import { formatMoney, formatRate } from '@/services/money'
import RateBadge from '@/components/ui/RateBadge.vue'

/**
 * Display-only equivalents at today's rate. Stored expenses are not touched:
 * the trip-currency totals come from each expense's saved conversion.
 */
const props = defineProps<{ currency: CurrencyCode; spent: number; remaining: number; budget: number }>()
const rates = useRatesStore()
const settings = useSettingsStore()

const rows = computed(() =>
  settings.settings.equivalentCurrencies
    .filter((c) => c !== props.currency)
    .map((code) => {
      const r = rates.bestRate(props.currency, code)
      return {
        code,
        rate: r,
        spent: r ? convertAmount(props.spent, r.rate, code) : null,
        remaining: r ? convertAmount(props.remaining, r.rate, code) : null,
        budget: r ? convertAmount(props.budget, r.rate, code) : null,
      }
    }),
)
</script>

<template>
  <section class="card p-5">
    <div class="flex items-center justify-between">
      <h2 class="text-sm font-semibold">Equivalents</h2>
      <span class="text-xs text-muted">at current rates</span>
    </div>
    <!-- Stacked rows instead of a table, so long amounts never get cut off in a narrow column -->
    <ul class="num mt-3 divide-y divide-line text-sm">
      <li class="py-3">
        <p class="font-semibold">{{ currency }} <span class="text-xs font-normal text-muted">trip currency</span></p>
        <dl class="mt-1.5 grid grid-cols-2 gap-2">
          <div><dt class="text-[11px] text-muted">Spent</dt><dd class="truncate">{{ formatMoney(spent, currency) }}</dd></div>
          <div>
            <dt class="text-[11px] text-muted">Remaining</dt>
            <dd class="truncate" :class="{ 'text-danger': remaining < 0 }">{{ formatMoney(remaining, currency) }}</dd>
          </div>
        </dl>
      </li>
      <li v-for="row in rows" :key="row.code" class="py-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-semibold">{{ row.code }}</span>
          <span v-if="row.rate" class="flex items-center gap-1.5 text-[11px] text-muted">
            1 {{ currency }} = {{ formatRate(row.rate.rate) }}
            <RateBadge :kind="row.rate.source === 'online' ? rates.onlineStatus : row.rate.source" />
          </span>
          <span v-else class="text-[11px] text-warn">No rate available</span>
        </div>
        <dl class="mt-1.5 grid grid-cols-2 gap-2">
          <div><dt class="text-[11px] text-muted">Spent</dt><dd class="truncate">{{ row.spent !== null ? formatMoney(row.spent, row.code) : '—' }}</dd></div>
          <div>
            <dt class="text-[11px] text-muted">Remaining</dt>
            <dd class="truncate" :class="{ 'text-danger': (row.remaining ?? 0) < 0 }">
              {{ row.remaining !== null ? formatMoney(row.remaining, row.code) : '—' }}
            </dd>
          </div>
        </dl>
      </li>
    </ul>
  </section>
</template>
