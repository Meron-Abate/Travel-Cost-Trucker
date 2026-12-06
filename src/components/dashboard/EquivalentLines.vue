<script setup lang="ts">
import { computed } from 'vue'
import type { CurrencyCode } from '@/types'
import { useRatesStore } from '@/stores/rates'
import { convertAmount } from '@/services/conversion'
import { formatMoney } from '@/services/money'

/**
 * Secondary lines under a figure. `amount` is in `currency` (the trip's budget currency).
 * `rateOverrides` pins specific rates (e.g. the trip's own home → local rate) so every
 * number on the dashboard uses the same rate.
 */
const props = defineProps<{
  amount: number
  currency: CurrencyCode
  show: CurrencyCode[]
  rateOverrides?: Partial<Record<CurrencyCode, number>>
}>()
const rates = useRatesStore()

const lines = computed(() =>
  props.show.map((code) => {
    if (code === props.currency) return { code, text: formatMoney(props.amount, code), exact: true }
    const rate = props.rateOverrides?.[code] ?? rates.bestRate(props.currency, code)?.rate
    return { code, text: rate ? formatMoney(convertAmount(props.amount, rate, code), code) : `${code} —`, exact: false }
  }),
)
</script>

<template>
  <div v-if="lines.length" class="mt-2 space-y-0.5 border-t border-line pt-2">
    <p v-for="l in lines" :key="l.code" class="num truncate text-xs text-cloud/80">
      {{ l.exact ? '=' : '≈' }} {{ l.text }}
    </p>
  </div>
</template>
