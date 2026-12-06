<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CurrencyCode } from '@/types'
import { useRatesStore } from '@/stores/rates'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import { formatRate, parseAmount } from '@/services/money'
import { formatTimestamp } from '@/services/dates'
import AppIcon from '@/components/ui/AppIcon.vue'
import RateBadge from '@/components/ui/RateBadge.vue'

/** A home → target rate behind the dashboard figures, quoted the way exchange offices do: 1 AED = x ETB, 1 USD = y ETB. */
const props = defineProps<{ home: CurrencyCode; target: CurrencyCode }>()

const rates = useRatesStore()
const settings = useSettingsStore()
const ui = useUiStore()

const resolved = computed(() => rates.tripRate(props.home, props.target))
/** Home currency per 1 unit of target currency. */
const homePerLocal = computed(() => (resolved.value ? 1 / resolved.value.rate : null))
const isOwnRate = computed(() => resolved.value?.source === 'custom')

const editing = ref(false)
const text = ref('')
const error = ref<string | null>(null)

function startEdit() {
  text.value = homePerLocal.value ? String(Number(homePerLocal.value.toPrecision(6))) : ''
  error.value = null
  editing.value = true
}

async function save() {
  const v = parseAmount(text.value)
  if (v === null || v <= 0) {
    error.value = 'Enter a rate greater than zero.'
    return
  }
  await rates.saveTripRate(props.home, props.target, v)
  // The traveller's own rate should drive new expenses from now on.
  if (settings.settings.preferredRateSource !== 'custom') await settings.update({ preferredRateSource: 'custom' })
  editing.value = false
  ui.toast(`Saved: 1 ${props.target} = ${formatRate(v)} ${props.home}. New expenses will use your rate.`)
}
</script>

<template>
  <section class="card p-4 sm:p-5" :class="{ 'border-warn/40': !isOwnRate }">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="flex items-center gap-2 text-xs font-medium text-muted">
          Exchange rate · {{ home }} → {{ target }}
          <RateBadge v-if="resolved" :kind="isOwnRate ? 'custom' : rates.onlineStatus" />
        </p>
        <p v-if="homePerLocal" class="num mt-1 text-lg font-semibold">
          1 {{ target }} = {{ formatRate(homePerLocal) }} {{ home }}
        </p>
        <p v-else class="mt-1 text-lg font-semibold text-warn">No rate yet</p>
        <p class="mt-0.5 text-xs text-muted">
          <template v-if="isOwnRate && resolved?.asOf">Your rate, set {{ formatTimestamp(resolved.asOf) }}.</template>
          <template v-else-if="resolved">Estimate from the online rate. Set the rate you actually get when you exchange money.</template>
          <template v-else>Go online to load an estimate, or enter the rate you were quoted.</template>
        </p>
      </div>
      <button v-if="!editing" type="button" class="btn btn-sm" :class="isOwnRate ? 'btn-secondary' : 'btn-primary'" @click="startEdit">
        <AppIcon :name="isOwnRate ? 'edit' : 'plus'" :size="14" />
        {{ isOwnRate ? 'Update rate' : 'Set my rate' }}
      </button>
    </div>

    <form v-if="editing" class="mt-4 border-t border-line pt-4" @submit.prevent="save">
      <label for="trip-rate" class="label">Rate you got</label>
      <div class="flex items-center gap-2">
        <span class="num shrink-0 text-sm text-muted">1 {{ target }} =</span>
        <input id="trip-rate" v-model="text" class="input num h-10 min-w-0 flex-1" inputmode="decimal" autofocus />
        <span class="num shrink-0 text-sm text-muted">{{ home }}</span>
      </div>
      <p v-if="error" class="field-error">{{ error }}</p>
      <p class="mt-2 text-xs text-muted">
        Updates the dashboard and is used for new expenses. Expenses already recorded keep the rate they were saved with.
      </p>
      <div class="mt-3 flex justify-end gap-2">
        <button type="button" class="btn btn-ghost btn-sm" @click="editing = false">Cancel</button>
        <button type="submit" class="btn btn-primary btn-sm">Save rate</button>
      </div>
    </form>
  </section>
</template>
