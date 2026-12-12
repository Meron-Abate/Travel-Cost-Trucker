<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { Trip, TripInput, TripStatusSetting } from '@/types'
import { addDays, daysInclusive, deriveTripStatus, isValidDateKey, toDateKey } from '@/services/dates'
import { parseAmount } from '@/services/money'
import CurrencySelect from '@/components/ui/CurrencySelect.vue'

const props = defineProps<{
  initial?: Trip | null
  submitLabel: string
  currencyLocked?: boolean
  busy?: boolean
  cancellable?: boolean
}>()
const emit = defineEmits<{ submit: [input: TripInput]; cancel: [] }>()

const today = toDateKey()
const form = reactive({
  name: props.initial?.name ?? '',
  destination: props.initial?.destination ?? '',
  startDate: props.initial?.startDate ?? today,
  endDate: props.initial?.endDate ?? addDays(today, 6),
  budget: props.initial ? String(props.initial.budget) : '',
  currency: props.initial?.currency ?? 'ETB',
  localCurrency: props.initial?.localCurrency ?? 'AED',
  status: (props.initial?.status ?? 'auto') as TripStatusSetting,
})
const submitted = ref(false)
/** Show a date problem as soon as the dates are changed, not only on save. */
const datesTouched = ref(false)

// Moving the start past the end moves the end too, keeping the trip's length.
watch(
  () => form.startDate,
  (start, before) => {
    if (!isValidDateKey(start) || !isValidDateKey(form.endDate) || form.endDate >= start) return
    const length = before && isValidDateKey(before) && form.endDate >= before ? daysInclusive(before, form.endDate) : 1
    form.endDate = addDays(start, length - 1)
  },
)

const derived = computed(() =>
  isValidDateKey(form.startDate) && isValidDateKey(form.endDate) ? deriveTripStatus(form.startDate, form.endDate) : null,
)

const errors = computed(() => {
  const e: Partial<Record<'name' | 'dates' | 'budget', string>> = {}
  if (!form.name.trim()) e.name = 'Give the trip a name.'
  if (!isValidDateKey(form.startDate) || !isValidDateKey(form.endDate)) e.dates = 'Choose start and end dates.'
  else if (form.endDate < form.startDate) e.dates = 'The start date cannot be after the end date.'
  const budget = parseAmount(form.budget)
  if (budget === null || budget <= 0) e.budget = 'Enter a budget greater than zero.'
  return e
})

function submit() {
  submitted.value = true
  if (Object.keys(errors.value).length) return
  emit('submit', {
    name: form.name,
    destination: form.destination,
    startDate: form.startDate,
    endDate: form.endDate,
    budget: parseAmount(form.budget)!,
    currency: form.currency,
    localCurrency: form.localCurrency,
    status: form.status,
    isSample: props.initial?.isSample ?? false,
  })
}
</script>

<template>
  <form class="space-y-4" novalidate @submit.prevent="submit">
    <div>
      <label for="trip-name" class="label">Trip name</label>
      <input id="trip-name" v-model="form.name" class="input" placeholder="Dubai, December" autocomplete="off" />
      <p v-if="submitted && errors.name" class="field-error">{{ errors.name }}</p>
    </div>
    <div>
      <label for="trip-dest" class="label">Destination</label>
      <input id="trip-dest" v-model="form.destination" class="input" placeholder="Dubai, UAE" autocomplete="off" />
    </div>
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label for="trip-start" class="label">Start date</label>
        <input id="trip-start" v-model="form.startDate" type="date" class="input" :aria-invalid="!!errors.dates && (submitted || datesTouched)" @change="datesTouched = true" />
      </div>
      <div>
        <label for="trip-end" class="label">End date</label>
        <input
          id="trip-end"
          v-model="form.endDate"
          type="date"
          class="input"
          :min="form.startDate"
          :aria-invalid="!!errors.dates && (submitted || datesTouched)"
          @change="datesTouched = true"
        />
      </div>
      <p v-if="(submitted || datesTouched) && errors.dates" class="field-error col-span-2 -mt-2" role="alert">{{ errors.dates }}</p>
    </div>
    <div class="grid grid-cols-[1fr_8.5rem] gap-3">
      <div>
        <label for="trip-budget" class="label">Total budget</label>
        <input
          id="trip-budget"
          v-model="form.budget"
          class="input num"
          inputmode="decimal"
          placeholder="2,500"
          autocomplete="off"
        />
      </div>
      <div>
        <label for="trip-currency" class="label">Budget currency</label>
        <CurrencySelect id="trip-currency" v-model="form.currency" compact :disabled="currencyLocked" label="Budget currency" />
      </div>
      <p v-if="submitted && errors.budget" class="field-error col-span-2 -mt-2">{{ errors.budget }}</p>
      <p class="col-span-2 -mt-1 text-xs text-muted">
        <template v-if="currencyLocked">The budget currency is locked because expenses are already converted into it.</template>
        <template v-else>Use the currency you have now, e.g. Birr. Every expense is converted into it for exact totals.</template>
      </p>
    </div>
    <div>
      <label for="trip-local" class="label">Local currency at destination</label>
      <CurrencySelect id="trip-local" v-model="form.localCurrency" label="Local currency at destination" />
      <p class="mt-1 text-xs text-muted">
        <template v-if="form.localCurrency !== form.currency">
          The dashboard can show your budget in {{ form.localCurrency }}. Set the exchange rate you actually get once you know it.
        </template>
        <template v-else>Same as the budget currency, so no conversion is needed.</template>
      </p>
    </div>
    <div>
      <label for="trip-status" class="label">Status</label>
      <select id="trip-status" v-model="form.status" class="input">
        <option value="auto">Automatic from dates{{ derived ? ` (${derived})` : '' }}</option>
        <option value="upcoming">Upcoming</option>
        <option value="active">Active</option>
        <option value="completed">Completed</option>
      </select>
    </div>
    <div class="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
      <button v-if="cancellable" type="button" class="btn btn-secondary" @click="emit('cancel')">Cancel</button>
      <button type="submit" class="btn btn-primary" :disabled="busy">{{ submitLabel }}</button>
    </div>
  </form>
</template>
