<script setup lang="ts">
import { computed, ref } from 'vue'
import { useExpensesStore } from '@/stores/expenses'
import { useRatesStore } from '@/stores/rates'
import { useUiStore } from '@/stores/ui'
import { useOnline } from '@/composables/useOnline'
import { syncPendingRates } from '@/services/pendingRateSync'
import AppIcon from '@/components/ui/AppIcon.vue'

const expenses = useExpensesStore()
const rates = useRatesStore()
const ui = useUiStore()
const online = useOnline()
const busy = ref(false)

const count = computed(() => expenses.currentPending.length)
const unconverted = computed(() => expenses.currentPending.filter((e) => e.rate === 0).length)

async function convertNow() {
  busy.value = true
  await syncPendingRates()
  busy.value = false
  if (expenses.currentPending.length) ui.toast(rates.lastError ?? 'Could not get the online rate yet. It will retry automatically.', 'error')
}
</script>

<template>
  <div
    v-if="count"
    class="flex flex-col gap-3 rounded-2xl border border-warn/40 bg-warn/5 px-4 py-3 text-sm sm:flex-row sm:items-center"
    role="status"
  >
    <AppIcon name="clock" class="hidden shrink-0 text-warn sm:block" />
    <p class="flex-1 text-cloud/90">
      <span class="font-semibold text-warn">{{ count }} expense{{ count === 1 ? '' : 's' }} saved offline.</span>
      {{
        unconverted
          ? `${unconverted} ${unconverted === 1 ? 'is' : 'are'} not in the totals yet.`
          : 'Totals use the last saved rate for now.'
      }}
      They are converted at the live online rate as soon as you're connected.
    </p>
    <button v-if="online" type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="convertNow">
      <AppIcon name="refresh" :size="14" :class="{ 'animate-spin': busy }" /> Convert now
    </button>
  </div>
</template>
